// ==========================================
// CONFIGURACIÓN Y ESTADO GLOBAL
// ==========================================
const GOOGLE_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxac4OddtGzzsqdGpdkkAgJ4JMnnd4cN1vTwMGO489JgK16JrEKBkXY8_ft-tZwRmJf/exec";
const LIMITE_OPTIMIZACION_BYTES = 5 * 1024 * 1024; // 5 MB

let SESSION = { usuario: "", rol: "", permisos: [] };
let INFO_PARQUE_ACTUAL = null;
let BANCO_PARQUE_ACTUAL = "";
let activeDocumentId = null;

let DATA_SOLICITUDES = [];
let DATOS_FILTRADOS = [];
let DATA_INVENTARIO = [];
let DATA_METRICAS = [];
let DATA_USUARIOS_ADMIN = [];
let DATA_LOGS = [];
let DATA_EJECUTIVOS = [];
let TIPOS_VENTA_ACTIVOS = ["PROCESO REGULAR", "PROCESO ESPECIAL", "PROMOCION", "ASIGNACION"];
let ARCHIVOS_FALTANTES_TEMP = [];
let REGISTRO_DOCS_ACTUAL = null;
let PAGINA_ACTUAL = 1;
const ITEMS_POR_PAGINA = 50;

const SOLICITUDES_POR_PROCESADORA = {
    CREDICARD: [
        { val: "RECONEXIÓN", soloEntrada: true },
        { val: "DESINSTALACIÓN", requiereEntrada: false },
        { val: "TRASPASO O CAMBIO DE RAZÓN SOCIAL", requiereEntrada: true },
        { val: "CORRECTIVO", requiereEntrada: true },
        { val: "RECONEXIÓN TCRS", soloEntrada: true },
        { val: "RECONEXIÓN ASIGNACIÓN", soloEntrada: true },
        { val: "DESINSTALACIÓN ASIGNACIÓN", requiereEntrada: false }
    ],
    PLATCO: [
        { val: "ASIGNACIÓN DESINSTALACIÓN", requiereEntrada: false },
        { val: "CAMBIO DE AFILIACIÓN", requiereEntrada: true },
        { val: "CAMBIO DE RAZÓN SOCIAL", requiereEntrada: true },
        { val: "DESINSTALACIÓN", requiereEntrada: false },
        { val: "PRESTAMO ST", requiereEntrada: true },
        { val: "RECONEXIÓN", soloEntrada: true },
        { val: "REEMPLAZO ST", requiereEntrada: true },
        { val: "REQUERIMIENTO", requiereEntrada: false },
        { val: "SUSTITUCIÓN COSTO CERO", requiereEntrada: true },
        { val: "CAMBIO DE BANCO", requiereEntrada: true },
        { val: "SUSTITUCIÓN NEWLAND", requiereEntrada: true }
    ]
};

const BANCOS_COBRO = {
    "Bolívares": [
        "Activo 0171...1276", "Bancamiga 0172...8159", "Bancaribe 0114...4365",
        "Bancrecer 0168...2931", "Banesco 0134...0665", "Banplus 0174...3920",
        "BNC 0191...0302", "Caroní 0128...3440", "Del Sur 0157...3520",
        "Exterior 0115...7056", "Mercantil 0105...5501", "Plaza 0138...1210",
        "Provincial 0108...4066", "R4 0169...0271", "Venezuela 0102...7962"
    ],
    "Dólares": [
        "Activo 0171...4892", "Bancamiga 0172...9437", "Bancaribe 0114...3918",
        "Bancrecer 0168...3576", "Banesco 0134...1241", "Banplus 0174...2759",
        "BNC 0191...1031", "Caroní 0128...0124", "Del Sur 0157...2752",
        "Exterior 0115...6660", "Mercantil 0105...2164", "Provincial 0108...5380",
        "R4 0169...3152", "Venezuela 0102...9633", "Banesco Panamá",
        "Mercantil Panamá", "Zelle"
    ]
};

(function initFechas() {
    const hoy = new Date();
    const yyyy = hoy.getFullYear(), mm = String(hoy.getMonth() + 1).padStart(2, '0'), dd = String(hoy.getDate()).padStart(2, '0');
    document.getElementById('dash-mes').value = `${yyyy}-${mm}`;
    document.getElementById('rep-desde').value = `${yyyy}-${mm}-${dd}`;
    document.getElementById('rep-hasta').value = `${yyyy}-${mm}-${dd}`;
})();

// ==========================================
// UTILIDADES DE COBRO, EJECUTIVOS Y ARCHIVOS
// ==========================================
function actualizarBancosCobro() {
    const moneda = document.getElementById('cobro_moneda').value;
    const dl = document.getElementById('lista-bancos-cobro');
    dl.innerHTML = '';
    (BANCOS_COBRO[moneda] || []).forEach(b => {
        const opt = document.createElement('option');
        opt.value = b;
        dl.appendChild(opt);
    });
    document.getElementById('cobro_banco').value = '';
}
actualizarBancosCobro();

function actualizarBancosCobroEdit(mantenerValor = false) {
    const moneda = document.getElementById('edit_cobro_moneda').value;
    const dl = document.getElementById('lista-bancos-cobro-edit');
    dl.innerHTML = '';
    (BANCOS_COBRO[moneda] || []).forEach(b => {
        const opt = document.createElement('option');
        opt.value = b;
        dl.appendChild(opt);
    });
    if (!mantenerValor) document.getElementById('edit_cobro_banco').value = '';
}

function poblarSelectoresEjecutivos() {
    const activos = DATA_EJECUTIVOS.filter(e => e.estatus === 'ACTIVO');

    const selDesp = document.getElementById('desp_ejecutivo');
    if (selDesp) {
        selDesp.innerHTML = '<option value="">Sin asignar</option>';
        activos.forEach(e => selDesp.innerHTML += `<option value="${e.nombre}">${e.nombre} (${e.ubicacion})</option>`);
    }

    const selTrans = document.getElementById('trans_ejecutivo');
    if (selTrans) {
        selTrans.innerHTML = '<option value="">Mantener ejecutivo actual</option><option value="__SIN_ASIGNAR__">Sin asignar (Dejar libre)</option>';
        activos.forEach(e => selTrans.innerHTML += `<option value="${e.nombre}">${e.nombre} (${e.ubicacion})</option>`);
    }

    const selFiltro = document.getElementById('inv-filtro-ejecutivo');
    if (selFiltro) {
        const valPrev = selFiltro.value;
        selFiltro.innerHTML = '<option value="">Todos los Ejecutivos</option><option value="__SIN__">Sin asignar</option>';
        DATA_EJECUTIVOS.forEach(e => selFiltro.innerHTML += `<option value="${e.nombre}">${e.nombre}${e.estatus === 'INACTIVO' ? ' (Inactivo)' : ''}</option>`);
        selFiltro.value = valPrev;
    }
}

function formatearMontoVE(valor) {
    if (!valor) return 'No especificado';
    let s = String(valor).trim().replace(/[^\d.,-]/g, '');
    if (!s) return String(valor);
    if (s.includes('.') && s.includes(',')) {
        s = (s.lastIndexOf(',') > s.lastIndexOf('.'))
            ? s.replace(/\./g, '').replace(',', '.')
            : s.replace(/,/g, '');
    } else if (s.includes(',')) {
        const partes = s.split(',');
        s = (partes[partes.length - 1].length <= 2) ? s.replace(',', '.') : s.replace(/,/g, '');
    }
    const num = parseFloat(s);
    return isNaN(num) ? String(valor) : num.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function copiarCampoTexto(idInput, btn) {
    const val = document.getElementById(idInput).value;
    navigator.clipboard.writeText(val).then(() => {
        const orig = btn.innerHTML;
        btn.innerHTML = "✅ ¡Copiado!";
        setTimeout(() => { btn.innerHTML = orig; }, 1800);
    });
}

async function optimizarArchivoSiPesado(file) {
    if (!file || file.size <= LIMITE_OPTIMIZACION_BYTES) return file;
    try {
        if (file.type.startsWith('image/')) {
            const imgUrl = URL.createObjectURL(file);
            const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = imgUrl; });
            URL.revokeObjectURL(imgUrl);

            const maxDim = 1800;
            let w = img.width, h = img.height;
            if (w > maxDim || h > maxDim) {
                const ratio = Math.min(maxDim / w, maxDim / h);
                w = Math.round(w * ratio); h = Math.round(h * ratio);
            }
            const c = document.createElement('canvas'); c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
            if (blob && blob.size < file.size) {
                const nuevoNombre = file.name.replace(/\.[^.]+$/, '') + '.jpg';
                return new File([blob], nuevoNombre, { type: 'image/jpeg' });
            }
        } else if (file.type === 'application/pdf' && window.PDFLib) {
            const arrBuf = await file.arrayBuffer();
            const pdfSrc = await pdfjsLib.getDocument({ data: new Uint8Array(arrBuf) }).promise;
            const newPdf = await PDFLib.PDFDocument.create();

            for (let p = 1; p <= pdfSrc.numPages; p++) {
                const page = await pdfSrc.getPage(p);
                const vp = page.getViewport({ scale: 1.5 });
                const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
                await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
                const jpgDataUrl = c.toDataURL('image/jpeg', 0.75);
                const jpgImage = await newPdf.embedJpg(jpgDataUrl);
                const newPage = newPdf.addPage([vp.width, vp.height]);
                newPage.drawImage(jpgImage, { x: 0, y: 0, width: vp.width, height: vp.height });
            }

            const pdfBytes = await newPdf.save();
            if (pdfBytes.byteLength < file.size) {
                return new File([pdfBytes], file.name, { type: 'application/pdf' });
            }
        }
    } catch (err) {
        console.warn("No se pudo optimizar el archivo, se enviará el original:", err);
    }
    return file;
}

function parsearRangoPaginas(rangoStr, maxPaginas) {
    const indices = new Set();
    const partes = String(rangoStr || '').split(',');
    for (let parte of partes) {
        parte = parte.trim();
        if (!parte) continue;
        if (parte.includes('-')) {
            const [ini, fin] = parte.split('-').map(n => parseInt(n.trim(), 10));
            if (isNaN(ini) || isNaN(fin) || ini < 1 || fin > maxPaginas || ini > fin) return null;
            for (let i = ini; i <= fin; i++) indices.add(i - 1);
        } else {
            const num = parseInt(parte, 10);
            if (isNaN(num) || num < 1 || num > maxPaginas) return null;
            indices.add(num - 1);
        }
    }
    return indices.size > 0 ? Array.from(indices).sort((a, b) => a - b) : null;
}

// ==========================================
// LOGIN, PERMISOS Y NAVEGACIÓN
// ==========================================
function poblarSelectorTiposVenta(lista) {
    TIPOS_VENTA_ACTIVOS = (lista && lista.length) ? lista : ["PROCESO REGULAR", "PROCESO ESPECIAL", "PROMOCION", "ASIGNACION"];
    const sel = document.getElementById('tipo_venta'), valPrevio = sel.value;
    sel.innerHTML = '';
    TIPOS_VENTA_ACTIVOS.forEach(t => { const opt = document.createElement('option'); opt.value = t; opt.textContent = t; sel.appendChild(opt); });
    if (TIPOS_VENTA_ACTIVOS.includes(valPrevio)) sel.value = valPrevio;
}

function aplicarPermisosMenu() {
    const modulos = ["dashboard", "carga", "consulta", "tcrs", "inventario", "parametros", "reportes", "admin"];
    let primerModulo = null;
    modulos.forEach(m => {
        const btn = document.getElementById(`nav-${m}`), permitido = SESSION.permisos.includes(m);
        if (btn) btn.style.display = permitido ? "inline-block" : "none";
        if (permitido && !primerModulo) primerModulo = m;
    });
    if (primerModulo) {
        cambiarVista(primerModulo);
        if (primerModulo === "dashboard") cargarMetricas(true);
        if (primerModulo === "consulta") cargarSolicitudes();
        if (primerModulo === "inventario") cargarInventario();
        if (primerModulo === "parametros") cargarParametros();
        if (primerModulo === "reportes") cargarMetricas(false);
        if (primerModulo === "admin") cargarAdmin();
    }
    evaluarChecklistCarga();
}

document.getElementById('form-login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-login'), errorDiv = document.getElementById('login-error');
    btn.innerText = "Verificando..."; btn.disabled = true;
    const payload = { accion: "login", usuario: document.getElementById('login-user').value.trim(), clave: document.getElementById('login-pass').value.trim() };
    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await response.json();
        if (data.status === "exito") {
            SESSION.usuario = data.usuario;
            SESSION.rol = String(data.rol || "operador").trim().toLowerCase();
            const esAdmin = ["maestro", "admin", "administrador", "supervisor"].includes(SESSION.rol);
            const defaultPermisos = esAdmin ? ["dashboard", "carga", "consulta", "tcrs", "inventario", "parametros", "reportes", "admin"] : ["dashboard", "carga", "consulta", "tcrs", "inventario"];
            SESSION.permisos = (Array.isArray(data.permisos) && data.permisos.length > 0) ? data.permisos : defaultPermisos;
            poblarSelectorTiposVenta(data.tipos_venta);
            document.getElementById('user-display').innerText = `👤 ${data.usuario} (${data.rol})`;
            document.getElementById('login-screen').style.display = "none";
            document.getElementById('navbar').style.display = "flex";
            document.getElementById('app-container').style.display = "flex";
            aplicarPermisosMenu();
        } else { errorDiv.innerText = "Usuario o contraseña incorrectos."; errorDiv.style.display = "block"; }
    } catch (e) { errorDiv.innerText = "Error de conexión. Verifica que tienes solo una cuenta Google iniciada."; errorDiv.style.display = "block"; }
    btn.innerText = "Ingresar"; btn.disabled = false;
});

function cerrarSesion() { location.reload(); }

function cambiarVista(vista) {
    document.querySelectorAll('.vista').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-menu button').forEach(b => b.classList.remove('active'));
    document.getElementById(`vista-${vista}`).classList.add('active');
    document.getElementById(`nav-${vista}`).classList.add('active');
}

function toggleMenuModulos() {
    const menu = document.querySelector('.nav-menu');
    const btn = document.getElementById('btn-toggle-menu');
    if (!menu || !btn) return;
    const oculto = menu.classList.toggle('oculto');
    btn.innerText = oculto ? '🔽 Mostrar Menú' : '🔼 Ocultar Menú';
}

// ==========================================
// SISTEMA GLOBAL DE TOAST NOTIFICATIONS
// ==========================================
function mostrarToast(mensaje, tipo = "") {
    let container = document.getElementById('toast-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        document.body.appendChild(container);
    }

    const txt = String(mensaje || "");
    if (!tipo) {
        const lower = txt.toLowerCase();
        if (txt.includes('✅') || lower.includes('éxito') || lower.includes('actualizado') || lower.includes('validadas') || lower.includes('eliminado')) {
            tipo = 'success';
        } else if (txt.includes('❌') || lower.includes('error') || lower.includes('fallo') || lower.includes('inválid')) {
            tipo = 'error';
        } else if (txt.includes('⚠️') || lower.includes('advertencia') || lower.includes('debes') || lower.includes('selecciona')) {
            tipo = 'warning';
        } else {
            tipo = 'info';
        }
    }

    const toast = document.createElement('div');
    toast.className = `toast-item toast-${tipo}`;

    const span = document.createElement('span');
    span.textContent = txt;

    const btnClose = document.createElement('button');
    btnClose.className = 'toast-close';
    btnClose.innerHTML = '&times;';
    btnClose.title = 'Cerrar notificación';
    btnClose.onclick = () => toast.remove();

    toast.appendChild(span);
    toast.appendChild(btnClose);
    container.appendChild(toast);
}

window.alert = function(msg) {
    mostrarToast(msg);
};
