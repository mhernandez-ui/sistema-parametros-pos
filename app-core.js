// ==========================================
// CONFIGURACIÓN Y ESTADO GLOBAL
// ==========================================
const GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxac4OddtGzzsqdGpdkkAgJ4JMnnd4cN1vTwMGO489JgK16JrEKBkXY8_ft-tZwRmJf/exec";

const ZONAS_VENEZUELA = [
    "AMAZONAS", "ANZOÁTEGUI", "APURE", "ARAGUA", "BARINAS", "BOLÍVAR",
    "CARABOBO", "COJEDES", "DELTA AMACURO", "DISTRITO CAPITAL", "FALCÓN",
    "GUÁRICO", "LA GUAIRA", "LARA", "MÉRIDA", "MIRANDA", "MONAGAS",
    "NUEVA ESPARTA", "PORTUGUESA", "SUCRE", "TÁCHIRA", "TRUJILLO",
    "YARACUY", "ZULIA"
];

const BANCOS_COBRO = {
    "Bolívares": [
        "BANESCO - 0134", "MERCANTIL - 0105", "PROVINCIAL - 0108",
        "BANCARIBE - 0114", "BANCO DE VENEZUELA - 0102", "BNC - 0191",
        "BANCAMIGA - 0172", "EXTERIOR - 0115", "PLAZA - 0138",
        "BFC - 0151", "DEL SUR - 0157", "TESORO - 0163", "ACTIVO - 0171"
    ],
    "Dólares": [
        "ZELLE", "EFECTIVO USD", "BANESCO PANAMÁ", "MERCANTIL PANAMÁ",
        "BANCAMIGA USD", "BNC USD", "PROVINCIAL USD", "BANCARIBE USD"
    ]
};

let SESSION = {
    usuario: "",
    rol: "operador",
    entidad: "",
    permisos: [],
    tipos_venta: [],
    cooperadores: [],
    ejecutivos: []
};

let DATA_SOLICITUDES = [];
let DATOS_FILTRADOS = [];
let PAGINA_ACTUAL = 1;
const ITEMS_POR_PAGINA = 25;

let REGISTRO_DOCS_ACTUAL = null;
let ARCHIVOS_FALTANTES_TEMP = [];
const LIMITE_OPTIMIZACION_BYTES = 1.5 * 1024 * 1024; // 1.5 MB
let activeDocumentId = null;

// ==========================================
// NOTIFICACIONES TOAST
// ==========================================
function mostrarToast(mensaje, tipo = 'info') {
    let cont = document.getElementById('toast-container');
    if (!cont) {
        cont = document.createElement('div');
        cont.id = 'toast-container';
        cont.style.cssText = 'position:fixed; bottom:20px; right:20px; z-index:99999; display:flex; flex-direction:column; gap:8px; max-width:360px;';
        document.body.appendChild(cont);
    }
    const toast = document.createElement('div');
    const bg = tipo === 'success' ? '#00bb31' : (tipo === 'error' ? '#dc2626' : '#00205b');
    toast.style.cssText = `background:${bg}; color:#fff; padding:12px 16px; border-radius:8px; box-shadow:0 4px 12px rgba(0,0,0,0.2); font-size:0.86rem; font-weight:600; line-height:1.35; animation:fadeIn 0.25s ease;`;
    toast.innerText = mensaje;
    cont.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.4s ease';
        setTimeout(() => toast.remove(), 400);
    }, 5500);
}

// ==========================================
// AUTENTICACIÓN Y NAVEGACIÓN
// ==========================================
document.getElementById('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const usuario = document.getElementById('login-user').value.trim();
    const clave = document.getElementById('login-pass').value.trim();
    const btn = document.getElementById('btn-login');
    const errDiv = document.getElementById('login-error');

    errDiv.style.display = 'none';
    btn.innerText = "Verificando..."; btn.disabled = true;

    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ accion: "login", usuario, clave })
        });
        const data = await res.json();
        if (data.status === "exito") {
            SESSION = {
                usuario: data.usuario,
                rol: data.rol || "operador",
                entidad: data.entidad || "",
                permisos: data.permisos || [],
                tipos_venta: data.tipos_venta || [],
                cooperadores: data.cooperadores || [],
                ejecutivos: data.ejecutivos || []
            };
            localStorage.setItem('vatc_session', JSON.stringify(SESSION));
            iniciarApp();
        } else {
            errDiv.innerText = data.mensaje || "Credenciales inválidas.";
            errDiv.style.display = 'block';
        }
    } catch (err) {
        errDiv.innerText = "Error de conexión con el servidor.";
        errDiv.style.display = 'block';
    } finally {
        btn.innerText = "Ingresar"; btn.disabled = false;
    }
});

function iniciarApp() {
    document.getElementById('login-screen').style.display = 'none';
    document.getElementById('navbar').style.display = 'flex';
    document.getElementById('app-container').style.display = 'block';

    const etiquetaRol = SESSION.rol === 'externo' && SESSION.entidad
        ? `${SESSION.usuario} (${SESSION.entidad})`
        : `${SESSION.usuario} (${SESSION.rol})`;
    document.getElementById('user-display').innerText = etiquetaRol;

    const modulos = ["dashboard", "carga", "consulta", "tcrs", "inventario", "parametros", "reportes", "admin"];
    let primeraVista = null;
    modulos.forEach(m => {
        const btn = document.getElementById('nav-' + m);
        if (!btn) return;
        const permitido = SESSION.permisos.includes(m);
        btn.style.display = permitido ? 'inline-flex' : 'none';
        if (permitido && !primeraVista) primeraVista = m;
    });

    poblarTiposVenta(SESSION.tipos_venta);
    poblarDatosComercialesCarga();
    actualizarBancosCobro();

    if (primeraVista) {
        cambiarVista(primeraVista);
        if (primeraVista === 'dashboard' && typeof cargarMetricas === 'function') cargarMetricas(true);
        else if (primeraVista === 'consulta' && typeof cargarSolicitudes === 'function') cargarSolicitudes();
        else if (primeraVista === 'inventario' && typeof cargarInventario === 'function') cargarInventario();
        else if (primeraVista === 'parametros' && typeof cargarParametros === 'function') cargarParametros();
    }
}

function cerrarSesion() {
    localStorage.removeItem('vatc_session');
    location.reload();
}

function cambiarVista(vista) {
    document.querySelectorAll('.vista').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-menu button').forEach(b => b.classList.remove('active'));

    const target = document.getElementById('vista-' + vista);
    const navBtn = document.getElementById('nav-' + vista);
    if (target) target.classList.add('active');
    if (navBtn) navBtn.classList.add('active');
}

function toggleMenuModulos() {
    const menu = document.querySelector('.nav-menu');
    const btn = document.getElementById('btn-toggle-menu');
    if (!menu || !btn) return;
    const oculto = menu.classList.toggle('oculto');
    btn.innerText = oculto ? '🔽 Mostrar Menú' : '🔼 Ocultar Menú';
}

window.addEventListener('DOMContentLoaded', () => {
    const saved = localStorage.getItem('vatc_session');
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            if (parsed && parsed.usuario) {
                SESSION = parsed;
                iniciarApp();
            }
        } catch (e) { localStorage.removeItem('vatc_session'); }
    }
});

// ==========================================
// UTILIDADES COMERCIALES (ZONAS, COOPERADORES, EJECUTIVOS)
// ==========================================
function poblarDatosComercialesCarga() {
    const llenarZonas = (idSel) => {
        const sel = document.getElementById(idSel);
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = '<option value="">Seleccione Zona...</option>';
        ZONAS_VENEZUELA.forEach(z => { sel.innerHTML += `<option value="${z}">${z}</option>`; });
        if (prev) sel.value = prev;
    };
    llenarZonas('zona_venta');
    llenarZonas('edit_zona');

    const coopsActivos = (SESSION.cooperadores || []).filter(c => c.estatus === 'ACTIVO');
    const llenarCoops = (idSel) => {
        const sel = document.getElementById(idSel);
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = '<option value="">Ninguno / Directo Banco</option>';
        coopsActivos.forEach(c => { sel.innerHTML += `<option value="${c.cooperador}">${c.cooperador}</option>`; });
        if (prev) sel.value = prev;
    };
    llenarCoops('cooperador_venta');
    llenarCoops('edit_cooperador');

    const ejsActivos = (SESSION.ejecutivos || []).filter(e => e.estatus === 'ACTIVO');
    const dlVend = document.getElementById('lista-vendedores-externos');
    const dlBanco = document.getElementById('lista-ejecutivos-banco');
    if (dlVend) {
        dlVend.innerHTML = '';
        ejsActivos.forEach(e => {
            dlVend.innerHTML += `<option value="${e.nombre}">${e.nombre} (${e.tipo} - ${e.ubicacion})</option>`;
        });
    }
    if (dlBanco) {
        dlBanco.innerHTML = '';
        ejsActivos.filter(e => e.tipo === 'AGENCIA').forEach(e => {
            dlBanco.innerHTML += `<option value="${e.nombre}">${e.nombre} (${e.ubicacion})</option>`;
        });
    }
}

function actualizarCooperadorPorZona(idZona, idCoop, idHint) {
    const zonaSel = (document.getElementById(idZona)?.value || '').trim().toUpperCase();
    const selCoop = document.getElementById(idCoop);
    const hint = idHint ? document.getElementById(idHint) : null;
    if (!selCoop) return;

    const coopsZona = (SESSION.cooperadores || [])
        .filter(c => c.estatus === 'ACTIVO' && Array.isArray(c.zonas) && c.zonas.includes(zonaSel));

    if (coopsZona.length === 1) {
        selCoop.value = coopsZona[0].cooperador;
        if (hint) { hint.innerText = `Zona cubierta por ${coopsZona[0].cooperador}`; hint.style.color = '#00bb31'; }
    } else if (coopsZona.length > 1) {
        if (!coopsZona.some(c => c.cooperador === selCoop.value)) selCoop.value = '';
        const nombres = coopsZona.map(c => c.cooperador).join(' / ');
        if (hint) { hint.innerText = `⚠️ Zona compartida (${nombres}) — selecciona el cooperador`; hint.style.color = '#d97706'; }
    } else {
        if (hint) { hint.innerText = zonaSel ? 'Sin cooperador asignado a esta zona' : ''; hint.style.color = '#64748b'; }
    }
}

// ==========================================
// UTILIDADES COMPARTIDAS
// ==========================================
function poblarTiposVenta(tipos) {
    const sel = document.getElementById('tipo_venta');
    if (!sel || !Array.isArray(tipos) || tipos.length === 0) return;
    const actual = sel.value;
    sel.innerHTML = '';
    tipos.forEach(t => { sel.innerHTML += `<option value="${t}">${t}</option>`; });
    if (tipos.includes(actual)) sel.value = actual;
}

function actualizarBancosCobro() {
    const moneda = document.getElementById('cobro_moneda')?.value || 'Bolívares';
    const dl = document.getElementById('lista-bancos-cobro');
    if (!dl) return;
    dl.innerHTML = '';
    (BANCOS_COBRO[moneda] || []).forEach(b => { dl.innerHTML += `<option value="${b}">`; });
}

function actualizarBancosCobroEdit(soloPoblar = false) {
    const moneda = document.getElementById('edit_cobro_moneda')?.value || 'Bolívares';
    const dl = document.getElementById('lista-bancos-cobro-edit');
    if (!dl) return;
    dl.innerHTML = '';
    (BANCOS_COBRO[moneda] || []).forEach(b => { dl.innerHTML += `<option value="${b}">`; });
    if (!soloPoblar) {
        const inp = document.getElementById('edit_cobro_banco');
        if (inp) inp.value = '';
    }
}

function formatearMontoVE(val) {
    if (val === null || val === undefined || val === '') return '0,00';
    const num = parseFloat(String(val).replace(/[^\d.,-]/g, '').replace(',', '.'));
    if (isNaN(num)) return String(val);
    return num.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function copiarCampoTexto(idInput, btn) {
    const el = document.getElementById(idInput);
    if (!el) return;
    navigator.clipboard.writeText(el.value).then(() => {
        const orig = btn.innerText;
        btn.innerText = "✅ ¡Copiado!";
        setTimeout(() => { btn.innerText = orig; }, 1800);
    });
}

function parsearRangoPaginas(rangoStr, totalPages) {
    const partes = String(rangoStr || '').split(',').map(p => p.trim()).filter(Boolean);
    const indices = new Set();
    for (const p of partes) {
        if (/^\d+$/.test(p)) {
            const n = parseInt(p, 10);
            if (n < 1 || n > totalPages) return null;
            indices.add(n - 1);
        } else if (/^\d+\s*-\s*\d+$/.test(p)) {
            const [a, b] = p.split('-').map(x => parseInt(x.trim(), 10));
            if (a < 1 || b > totalPages || a > b) return null;
            for (let i = a; i <= b; i++) indices.add(i - 1);
        } else {
            return null;
        }
    }
    return indices.size > 0 ? Array.from(indices).sort((x, y) => x - y) : null;
}

async function optimizarArchivoSiPesado(file) {
    if (!file || !file.type.startsWith('image/') || file.size <= LIMITE_OPTIMIZACION_BYTES) return file;
    return new Promise((resolve) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
            URL.revokeObjectURL(url);
            const maxDim = 1600;
            let w = img.width, h = img.height;
            if (w > maxDim || h > maxDim) {
                if (w > h) { h = Math.round(h * (maxDim / w)); w = maxDim; }
                else { w = Math.round(w * (maxDim / h)); h = maxDim; }
            }
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            c.toBlob((blob) => {
                if (!blob) return resolve(file);
                resolve(new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }));
            }, 'image/jpeg', 0.78);
        };
        img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
        img.src = url;
    });
}
