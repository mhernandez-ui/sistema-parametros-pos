// ==========================================
// DESINSTALACIONES Y TCRS
// ==========================================
function extraerRifPlatco(codPlatco) {
    const limpio = String(codPlatco || "").trim().toUpperCase();
    if (limpio.length <= 3) return limpio;
    return limpio.slice(0, -3).replace(/^([A-Z])0/, '$1');
}

function cargarTiposTCRS(procesadora) {
    const sel = document.getElementById('tcrs-gestion');
    sel.innerHTML = '<option value="">Seleccione tipo de solicitud...</option>';
    const lista = SOLICITUDES_POR_PROCESADORA[procesadora] || [];
    lista.forEach(item => {
        const opt = document.createElement('option');
        opt.value = item.val;
        if (item.soloEntrada) { opt.textContent = item.val + " (Solo Entrada)"; opt.dataset.soloEntrada = "1"; }
        else if (item.requiereEntrada) { opt.textContent = item.val + " (Salida + Entrada)"; opt.dataset.entrada = "1"; }
        else { opt.textContent = item.val; }
        sel.appendChild(opt);
    });
    const esCredicard = (procesadora === "CREDICARD");
    document.getElementById('lbl-tcrs-tel').innerText = esCredicard ? "Teléfono de Contacto (Obligatorio Credicard)" : "Teléfono de Contacto (Opcional)";
    document.getElementById('lbl-tcrs-correo').innerText = esCredicard ? "Correo de Contacto (Obligatorio Credicard)" : "Correo de Contacto (Opcional)";
    actualizarBotonTCRS();
}

function actualizarBotonTCRS() {
    const sel = document.getElementById('tcrs-gestion'), opt = sel.options[sel.selectedIndex], btn = document.getElementById('btn-enviar-tcrs');
    const esSoloEntrada = opt && opt.dataset.soloEntrada === "1", esCredicard = (BANCO_PARQUE_ACTUAL === "CREDICARD");
    document.getElementById('grupo-tcrs-motivo').style.display = esSoloEntrada ? "none" : "block";
    document.getElementById('grupo-tcrs-obs').style.display = esSoloEntrada ? "none" : "block";
    document.getElementById('grupo-tcrs-contacto').style.display = esSoloEntrada ? "none" : "flex";
    document.getElementById('tcrs-motivo').required = !esSoloEntrada;
    document.getElementById('tcrs-telefono').required = !esSoloEntrada && esCredicard;
    document.getElementById('tcrs-correo').required = !esSoloEntrada && esCredicard;

    if (esSoloEntrada) { btn.innerText = "➡️ Pasar directo a Instalación (Solo Entrada)"; btn.style.background = "#0dcaf0"; btn.style.color = "#000"; }
    else if (opt && opt.dataset.entrada === "1") { btn.innerText = "💾 Guardar Salida y Pasar a Instalación (Entrada)"; btn.style.background = "#005eb8"; btn.style.color = "#fff"; }
    else { btn.innerText = "💾 Guardar Desinstalación / Gestión"; btn.style.background = "#00bb31"; btn.style.color = "#fff"; }
}

document.getElementById('form-consulta-parque').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-consultar-parque'), resBox = document.getElementById('tcrs-resultado-box');
    btn.innerText = "⏳ Consultando..."; btn.disabled = true; resBox.style.display = 'none';
    const procesadora = document.getElementById('tcrs-banco-buscar').value;
    const payload = { accion: "consultar_parque", serial: document.getElementById('tcrs-serial-buscar').value.trim().toUpperCase(), banco: procesadora };
    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await response.json();
        if (data.status === "exito") {
            INFO_PARQUE_ACTUAL = data.datos; BANCO_PARQUE_ACTUAL = procesadora;
            cargarTiposTCRS(procesadora);
            document.getElementById('tcrs-archivo-nombre').innerText = data.archivo;
            let htmlTabla = `<table style="width:100%; border-collapse: collapse; font-size:0.85rem;">`;
            for (const [key, value] of Object.entries(data.datos)) htmlTabla += `<tr><td style="padding:5px; border-bottom:1px solid #eee; font-weight:bold; width:40%;">${key}</td><td style="padding:5px; border-bottom:1px solid #eee;">${value}</td></tr>`;
            document.getElementById('tcrs-tabla-datos').innerHTML = htmlTabla + `</table>`;
            resBox.style.display = 'block';
        } else { alert("❌ " + data.mensaje); }
    } catch (e) { alert("Fallo de conexión."); } finally { btn.innerText = "🔍 Consultar Equipo en Parque"; btn.disabled = false; }
});

function pasarANuevaInstalacion(tipoGestion, serialSalida, modeloSalida, operadoraSalida, idTramite) {
    limpiarFormularioCarga();
    document.getElementById('id_tramite_vinculado').value = idTramite || "";

    const tipoNorm = String(tipoGestion || "").toUpperCase();
    const llevaNuevoSerial = /REEMPLAZO|SUSTITUCI|PR[EÉ]STAMO|CORRECTIVO/.test(tipoNorm);

    const banner = document.getElementById('banner-tramite-vinculado');
    if (idTramite) {
        banner.innerHTML = llevaNuevoSerial
            ? `🔗 Trámite Vinculado: <b>${idTramite}</b> (${tipoGestion} - ${BANCO_PARQUE_ACTUAL}) | Serial Salida: <b>${serialSalida}</b> → <i>Ingresa el nuevo serial</i>`
            : `🔗 Trámite Vinculado: <b>${idTramite}</b> (${tipoGestion} - ${BANCO_PARQUE_ACTUAL}) | Serial: <b>${serialSalida}</b>`;
    } else {
        banner.innerHTML = `⚡ Reconexión (Solo Entrada): <b>${tipoGestion}</b> (${BANCO_PARQUE_ACTUAL}) | Serial: <b>${serialSalida}</b>`;
    }
    banner.style.display = 'block';

    const selTipoSol = document.getElementById('tipo_solicitud');
    if (!Array.from(selTipoSol.options).some(o => o.value === tipoGestion)) {
        const opt = document.createElement('option'); opt.value = tipoGestion; opt.textContent = tipoGestion;
        selTipoSol.appendChild(opt);
    }
    selTipoSol.value = tipoGestion;

    const serialInput = document.getElementById('serial_base');
    if (llevaNuevoSerial) {
        serialInput.value = "";
        serialInput.placeholder = "Ingresa el NUEVO Serial POS";
    } else {
        serialInput.value = serialSalida;
        const selMod = document.getElementById('modelo');
        if (modeloSalida) {
            const matchMod = Array.from(selMod.options).find(o => o.value && modeloSalida.toUpperCase().includes(o.value));
            if (matchMod) selMod.value = matchMod.value;
        }
        if (operadoraSalida) document.getElementById('operadora').value = operadoraSalida;
    }

    cambiarVista('carga');
}

document.getElementById('form-guardar-tcrs').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!INFO_PARQUE_ACTUAL) return alert("Debes consultar un equipo primero.");
    const selGestion = document.getElementById('tcrs-gestion'), optSel = selGestion.options[selGestion.selectedIndex];
    const soloEntrada = optSel?.dataset?.soloEntrada === "1", requiereEntrada = optSel?.dataset?.entrada === "1";

    const valObj = (k) => { const fk = Object.keys(INFO_PARQUE_ACTUAL).find(x => x.trim().toLowerCase() === k.toLowerCase()); return fk ? INFO_PARQUE_ACTUAL[fk] : ""; };
    const isPlatco = (BANCO_PARQUE_ACTUAL === "PLATCO");

    const serialSalida = String(isPlatco ? valObj("SERIAL FISICO") : valObj("SERIAL")).trim().toUpperCase();
    const modeloSalida = String(isPlatco ? valObj("MODELO SIP") : valObj("MODELO")).trim();
    const operadoraSalida = document.getElementById('tcrs-operadora').value;
    const tipoGestion = selGestion.value;

    if (soloEntrada) {
        document.getElementById('form-guardar-tcrs').reset(); document.getElementById('tcrs-resultado-box').style.display = 'none'; document.getElementById('tcrs-serial-buscar').value = "";
        pasarANuevaInstalacion(tipoGestion, serialSalida, modeloSalida, operadoraSalida, "");
        return;
    }

    const btn = document.getElementById('btn-enviar-tcrs'); btn.innerText = "💾 Guardando..."; btn.disabled = true;
    const codPlatco = valObj("COD_PLATCO");
    const payload = {
        accion: "guardar_tcrs", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol, procesadora: BANCO_PARQUE_ACTUAL,
        banco: isPlatco ? valObj("ADQUIRIENTE PLATCO") : valObj("NOMBRE_BANCO"),
        modelo: modeloSalida, operadora: operadoraSalida, serialSalida: serialSalida,
        razonSocial: isPlatco ? valObj("NOMBRE COMERCIO") : valObj("NOMBRE_AFILIADO"),
        afiliacion: isPlatco ? codPlatco : valObj("CODIGO_AFILIADO"),
        terminal: isPlatco ? "" : valObj("NUMPOS"),
        rif: isPlatco ? extraerRifPlatco(codPlatco) : valObj("RIF_AFILIADO"),
        tipoGestion: tipoGestion, motivo: document.getElementById('tcrs-motivo').value,
        observaciones: document.getElementById('tcrs-observaciones').value.trim(),
        telefono: document.getElementById('tcrs-telefono').value.replace(/\D/g, ''),
        correo: document.getElementById('tcrs-correo').value.trim()
    };

    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await response.json();
        if (data.status === "exito") {
            const idTramite = data.id_tramite || "";
            document.getElementById('form-guardar-tcrs').reset(); document.getElementById('tcrs-resultado-box').style.display = 'none'; document.getElementById('tcrs-serial-buscar').value = "";
            if (requiereEntrada) {
                alert(`✅ Salida registrada (${idTramite}).\n\nAhora carga los datos y recaudos del cliente entrante en Nueva Instalación.`);
                pasarANuevaInstalacion(tipoGestion, serialSalida, modeloSalida, operadoraSalida, idTramite);
            } else alert(`✅ Gestión guardada con éxito (${idTramite}).`);
        } else alert(data.mensaje);
    } catch (e) { alert("Fallo de conexión."); } finally { actualizarBotonTCRS(); btn.disabled = false; }
});

// ==========================================
// ADMINISTRACIÓN, EJECUTIVOS Y LOGS DE AUDITORÍA
// ==========================================
async function cargarAdmin() {
    const tbody = document.getElementById('tbody-admin-usuarios');
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;">Cargando... ⏳</td></tr>';
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: "leer_admin" }) });
        const data = await res.json();
        if (data.status === "exito") {
            DATA_USUARIOS_ADMIN = data.usuarios || [];
            DATA_EJECUTIVOS = data.ejecutivos || [];
            poblarSelectorTiposVenta(data.tipos_venta);
            renderizarAdminUsuarios();
            renderizarAdminTipos();
            renderizarAdminEjecutivos();
            poblarSelectoresEjecutivos();
        }
    } catch (e) { tbody.innerHTML = '<tr><td colspan="4" style="color:red; text-align:center;">Error al cargar.</td></tr>'; }
    cargarLogs();
}

function renderizarAdminEjecutivos() {
    const tbody = document.getElementById('tbody-admin-ejecutivos');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (DATA_EJECUTIVOS.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">No hay ejecutivos registrados.</td></tr>';
        return;
    }
    DATA_EJECUTIVOS.forEach(e => {
        const color = e.estatus === 'ACTIVO' ? '#00bb31' : '#dc2626';
        const tr = document.createElement('tr');
        tr.innerHTML = `<td><b>${e.nombre}</b></td><td>${e.tipo}</td><td>${e.ubicacion}</td><td><span style="color:${color}; font-weight:bold;">${e.estatus}</span></td><td class="acciones-col"><button class="btn-tabla btn-editar" onclick="abrirModalEjecutivo('${e.id}')">✏️ Editar</button></td>`;
        tbody.appendChild(tr);
    });
}

function abrirModalEjecutivo(idEj) {
    document.getElementById('form-ejecutivo').reset();
    if (idEj) {
        const e = DATA_EJECUTIVOS.find(x => x.id === idEj);
        if (!e) return;
        document.getElementById('titulo-modal-ejecutivo').innerText = "✏️ Editar Ejecutivo";
        document.getElementById('ej_id').value = e.id;
        document.getElementById('ej_nombre').value = e.nombre;
        document.getElementById('ej_tipo').value = e.tipo;
        document.getElementById('ej_ubicacion').value = e.ubicacion;
        document.getElementById('ej_estatus').value = e.estatus;
    } else {
        document.getElementById('titulo-modal-ejecutivo').innerText = "➕ Nuevo Ejecutivo / Vendedor";
        document.getElementById('ej_id').value = "";
    }
    document.getElementById('modal-ejecutivo').style.display = 'flex';
}

document.getElementById('form-ejecutivo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-guardar-ejecutivo'); btn.innerText = "Guardando..."; btn.disabled = true;
    const payload = {
        accion: "guardar_ejecutivo", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol,
        id: document.getElementById('ej_id').value,
        nombre: document.getElementById('ej_nombre').value.trim(),
        tipo: document.getElementById('ej_tipo').value,
        ubicacion: document.getElementById('ej_ubicacion').value.trim(),
        estatus: document.getElementById('ej_estatus').value
    };
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") {
            DATA_EJECUTIVOS = data.ejecutivos || [];
            renderizarAdminEjecutivos();
            poblarSelectoresEjecutivos();
            document.getElementById('modal-ejecutivo').style.display = 'none';
            alert("✅ Ejecutivo guardado correctamente.");
        } else alert("Error: " + data.mensaje);
    } catch (err) { alert("Error de conexión."); }
    btn.innerText = "💾 Guardar"; btn.disabled = false;
});

async function cargarLogs() {
    const tbody = document.getElementById('tbody-admin-logs');
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Cargando auditoría... ⏳</td></tr>';
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: "leer_logs" }) });
        const data = await res.json();
        if (data.status === "exito") { DATA_LOGS = data.datos || []; renderizarLogs(); }
        else tbody.innerHTML = `<tr><td colspan="7" style="color:red; text-align:center;">${data.mensaje}</td></tr>`;
    } catch (e) { tbody.innerHTML = '<tr><td colspan="7" style="color:red; text-align:center;">Error al cargar logs.</td></tr>'; }
}

function renderizarLogs() {
    const txt = (document.getElementById('log-filtro-buscar').value || '').toLowerCase();
    const mod = document.getElementById('log-filtro-modulo').value;
    const filtrados = DATA_LOGS.filter(l => {
        const mTxt = !txt || l.usuario.toLowerCase().includes(txt) || l.accion.toLowerCase().includes(txt) || l.referencia.toLowerCase().includes(txt) || l.detalle.toLowerCase().includes(txt);
        const mMod = !mod || l.modulo.toUpperCase() === mod;
        return mTxt && mMod;
    });

    const tbody = document.getElementById('tbody-admin-logs'); tbody.innerHTML = '';
    if (filtrados.length === 0) { tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;">Sin registros de actividad.</td></tr>'; return; }
    filtrados.slice(0, 200).forEach(l => {
        const colorAccion = l.accion.includes('FALLIDO') || l.accion.includes('ELIMINAR') ? '#dc2626' : '#005eb8';
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${l.fecha}</td><td><b>${l.usuario}</b></td><td>${l.rol}</td><td>${l.modulo}</td><td style="color:${colorAccion}; font-weight:bold;">${l.accion}</td><td>${l.referencia}</td><td style="font-size:0.8rem;">${l.detalle}</td>`;
        tbody.appendChild(tr);
    });
}

function renderizarAdminUsuarios() {
    const tbody = document.getElementById('tbody-admin-usuarios'); tbody.innerHTML = '';
    DATA_USUARIOS_ADMIN.forEach(u => {
        const esMismo = (u.usuario.toLowerCase() === SESSION.usuario.toLowerCase());
        const tr = document.createElement('tr');
        tr.innerHTML = `<td><b>${u.usuario}</b></td><td>${u.rol}</td><td style="font-size:0.78rem;">${u.permisos.join(', ')}</td><td class="acciones-col"><button class="btn-tabla btn-editar" onclick="abrirModalUsuario('${u.usuario}')">✏️ Editar</button>${esMismo ? '' : `<button class="btn-tabla btn-eliminar-registro" onclick="eliminarUsuarioAdmin('${u.usuario}')">🗑️</button>`}</td>`;
        tbody.appendChild(tr);
    });
}

function abrirModalUsuario(username) {
    document.getElementById('form-usuario').reset();
    const inputUser = document.getElementById('adm_user'), hint = document.getElementById('adm-pass-hint');
    if (username) {
        const u = DATA_USUARIOS_ADMIN.find(x => x.usuario === username); if (!u) return;
        document.getElementById('titulo-modal-usuario').innerText = `✏️ Editar Usuario: ${u.usuario}`;
        inputUser.value = u.usuario; inputUser.readOnly = true; document.getElementById('adm_rol').value = u.rol;
        hint.innerText = "(déjalo vacío para mantener la actual)";
        document.querySelectorAll('.chk-perm').forEach(chk => { chk.checked = u.permisos.includes(chk.value); });
    } else {
        document.getElementById('titulo-modal-usuario').innerText = "➕ Nuevo Usuario";
        inputUser.readOnly = false; hint.innerText = "(obligatoria)";
        document.querySelectorAll('.chk-perm').forEach(chk => { chk.checked = ["dashboard", "carga", "consulta", "tcrs", "inventario"].includes(chk.value); });
    }
    document.getElementById('modal-usuario').style.display = 'flex';
}

document.getElementById('form-usuario').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-guardar-usuario'); btn.innerText = "Guardando..."; btn.disabled = true;
    const payload = {
        accion: "guardar_usuario", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol,
        usuario: document.getElementById('adm_user').value.trim(), clave: document.getElementById('adm_pass').value.trim(),
        rol: document.getElementById('adm_rol').value, permisos: Array.from(document.querySelectorAll('.chk-perm:checked')).map(c => c.value)
    };
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") { alert(`✅ Usuario ${data.modo} con éxito.`); document.getElementById('modal-usuario').style.display = 'none'; cargarAdmin(); } else alert("Error: " + data.mensaje);
    } catch (err) { alert("Error de conexión."); }
    btn.innerText = "💾 Guardar Usuario"; btn.disabled = false;
});

async function eliminarUsuarioAdmin(username) {
    if (!confirm(`¿Eliminar al usuario "${username}"?`)) return;
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: "eliminar_usuario", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol, usuario: username }) });
        const data = await res.json();
        if (data.status === "exito") { alert("Usuario eliminado."); cargarAdmin(); } else alert("Error: " + data.mensaje);
    } catch (err) { alert("Error de conexión."); }
}

function renderizarAdminTipos() {
    const cont = document.getElementById('admin-lista-tipos'); cont.innerHTML = '';
    TIPOS_VENTA_ACTIVOS.forEach((tipo, idx) => { const span = document.createElement('span'); span.className = 'chip-tipo'; span.innerHTML = `${tipo} <button type="button" onclick="quitarTipoVentaLocal(${idx})">×</button>`; cont.appendChild(span); });
}
function agregarTipoVentaLocal() {
    const input = document.getElementById('admin-nuevo-tipo'), val = input.value.trim().toUpperCase();
    if (val && !TIPOS_VENTA_ACTIVOS.includes(val)) TIPOS_VENTA_ACTIVOS.push(val);
    input.value = ''; renderizarAdminTipos();
}
function quitarTipoVentaLocal(idx) { TIPOS_VENTA_ACTIVOS.splice(idx, 1); renderizarAdminTipos(); }
async function guardarTiposVentaBackend() {
    const btn = document.getElementById('btn-guardar-tipos'); btn.innerText = "Guardando..."; btn.disabled = true;
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: "guardar_tipos_venta", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol, tipos_venta: TIPOS_VENTA_ACTIVOS }) });
        const data = await res.json();
        if (data.status === "exito") { poblarSelectorTiposVenta(data.tipos_venta); alert("✅ Tipos de Venta actualizados."); cargarLogs(); } else alert("Error: " + data.mensaje);
    } catch (e) { alert("Error de conexión."); }
    btn.innerText = "💾 Guardar Tipos de Venta"; btn.disabled = false;
}

// ==========================================
// DASHBOARD Y REPORTERÍA
// ==========================================
let REPORTE_DETALLE_ACTUAL = [];
let REPORTE_RESUMEN_ACTUAL = [];

function obtenerProcesadora(banco) { const b = String(banco || '').toUpperCase(); return (b.includes('MERCANTIL') || b.includes('PROVINCIAL')) ? 'PLATCO' : 'CREDICARD'; }
function normalizarNombreBanco(banco) {
    const b = String(banco || '').toUpperCase().trim();
    if (b.includes('MI BANCO') || b === 'R4') return 'R4';
    if (b.includes('VENEZUELA')) return 'Venezuela';
    if (b.includes('BANCARIBE')) return 'Bancaribe';
    if (b.includes('EXTERIOR')) return 'Exterior';
    if (b.includes('DEL SUR') || b.includes('DELSUR')) return 'Del Sur';
    if (b.includes('ACTIVO')) return 'Activo';
    if (b.includes('CARONI') || b.includes('CARONÍ')) return 'Caroní';
    if (b.includes('BANCRECER')) return 'Bancrecer';
    if (b.includes('BANPLUS')) return 'Banplus';
    if (b.includes('PLAZA')) return 'Plaza';
    if (b.includes('MERCANTIL')) return 'Mercantil';
    if (b.includes('PROVINCIAL')) return 'Provincial';
    if (b.includes('BANESCO')) return 'Banesco';
    if (b.includes('BNC')) return 'BNC';
    return banco || 'Sin Banco';
}
function parsearFechaDMY(fechaStr) { const m = String(fechaStr || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10)) : null; }

async function cargarMetricas(paraDashboard) {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: "leer_metricas" }) });
        const data = await res.json();
        if (data.status === "exito") {
            DATA_METRICAS = data.datos || [];
            poblarFiltroTiposReporte();
            if (paraDashboard) renderizarDashboard();
            actualizarReportes();
        }
    } catch (e) { console.error(e); }
}

function renderizarTablaDash(containerId, conteoObj, total) {
    const cont = document.getElementById(containerId), entries = Object.entries(conteoObj).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) { cont.innerHTML = '<p style="color:#64748b; font-size:0.85rem;">Sin datos en este mes.</p>'; return; }
    let html = '<table style="margin:0;"><tbody>';
    entries.forEach(([clave, cant]) => {
        const pct = total > 0 ? Math.round((cant / total) * 100) : 0;
        html += `<tr><td style="border:none; padding:5px 0;"><div style="display:flex; justify-content:space-between; font-size:0.85rem;"><b>${clave || 'Sin asignar'}</b><span>${cant} (${pct}%)</span></div><div class="bar-bg"><div class="bar-fill" style="width:${pct}%;"></div></div></td></tr>`;
    });
    cont.innerHTML = html + '</tbody></table>';
}

function renderizarDashboard() {
    const mesVal = document.getElementById('dash-mes').value; if (!mesVal) return;
    const [anioSel, mesSel] = mesVal.split('-').map(Number);
    const delMes = DATA_METRICAS.filter(r => {
        if (r.fuente === 'DESINSTALACIONES') return false;
        const d = parsearFechaDMY(r.fecha);
        return d && d.getFullYear() === anioSel && (d.getMonth() + 1) === mesSel;
    });
    const total = delMes.length, proc = delMes.filter(r => r.estatus === 'VALIDADO').length;
    document.getElementById('dash-kpi-total').innerText = total; document.getElementById('dash-kpi-proc').innerText = proc; document.getElementById('dash-kpi-pend').innerText = total - proc;
    const porUsu = {}, porBanco = {}, porProc = { CREDICARD: 0, PLATCO: 0 }, porMod = {};
    delMes.forEach(r => {
        porUsu[r.usuario || 'SIN USUARIO'] = (porUsu[r.usuario || 'SIN USUARIO'] || 0) + 1;
        const b = normalizarNombreBanco(r.banco); porBanco[b] = (porBanco[b] || 0) + 1;
        const p = obtenerProcesadora(r.banco); porProc[p] = (porProc[p] || 0) + 1;
        const m = r.modelo || 'SIN MODELO'; porMod[m] = (porMod[m] || 0) + 1;
    });
    renderizarTablaDash('dash-por-usuario', porUsu, total); renderizarTablaDash('dash-por-banco', porBanco, total);
    renderizarTablaDash('dash-por-procesadora', porProc, total); renderizarTablaDash('dash-por-modelo', porMod, total);
}

function cambiarTabReporte(tab) {
    const esDetalle = (tab === 'detalle');
    document.getElementById('panel-rep-whatsapp').style.display = esDetalle ? 'none' : 'block';
    document.getElementById('panel-rep-detalle').style.display = esDetalle ? 'block' : 'none';
    document.getElementById('tab-rep-whatsapp').className = esDetalle ? 'btn-secundario' : 'btn-principal';
    document.getElementById('tab-rep-detalle').className = esDetalle ? 'btn-principal' : 'btn-secundario';
    if (esDetalle) generarReporteDetalle();
}

function actualizarReportes() {
    generarReporteWhatsApp();
    generarReporteDetalle();
}

function poblarFiltroTiposReporte() {
    const sel = document.getElementById('rep-tipo-solicitud');
    if (!sel) return;
    const prev = sel.value;
    const tipos = [...new Set(DATA_METRICAS.map(r => r.tipo_solicitud).filter(Boolean))].sort();
    sel.innerHTML = '<option value="">Todos los Tipos</option>';
    tipos.forEach(t => { sel.innerHTML += `<option value="${t}">${t}</option>`; });
    if (tipos.includes(prev)) sel.value = prev;
}

function generarReporteWhatsApp() {
    const desdeStr = document.getElementById('rep-desde').value, hastaStr = document.getElementById('rep-hasta').value;
    const procSel = document.getElementById('rep-procesadora').value, bancoSel = document.getElementById('rep-banco').value;
    if (!desdeStr || !hastaStr) return;
    const [y1, m1, d1] = desdeStr.split('-').map(Number), [y2, m2, d2] = hastaStr.split('-').map(Number);
    const fDesde = new Date(y1, m1 - 1, d1), fHasta = new Date(y2, m2 - 1, d2);
    const filtrarBase = (r) => {
        if (r.fuente === 'DESINSTALACIONES') return false;
        if (procSel !== 'TODAS' && obtenerProcesadora(r.banco) !== procSel) return false;
        if (bancoSel && !r.banco.includes(bancoSel) && normalizarNombreBanco(r.banco).toUpperCase() !== bancoSel) return false;
        return true;
    };
    const enRango = DATA_METRICAS.filter(r => { const d = parsearFechaDMY(r.fecha); return d && d >= fDesde && d <= fHasta && filtrarBase(r); });
    const enMes = DATA_METRICAS.filter(r => { const d = parsearFechaDMY(r.fecha); return d && d.getFullYear() === y2 && (d.getMonth() + 1) === m2 && filtrarBase(r); });
    const bancosReg = procSel === 'PLATCO' ? ['Mercantil', 'Provincial'] : ['Bancaribe', 'Exterior', 'Del Sur', 'Activo', 'Caroní', 'Bancrecer', 'Banplus', 'R4', 'Venezuela', 'Plaza'];
    const cooperadoresBase = ['Megapos', 'Megapos Llanos', 'Servinet', 'Punto Pago', 'Punt Pago', 'Punto Pos', 'Tu punto +', 'Mbpos'];
    const regConteo = {}, espConteo = {}, asigConteo = {}, coopConteo = {};
    bancosReg.forEach(b => { regConteo[b] = 0; espConteo[b] = 0; asigConteo[b] = 0; });
    cooperadoresBase.forEach(c => { coopConteo[c] = { total: 0, bancos: {} }; });
    let totalReg = 0, totalCoop = 0, totalEsp = 0, totalAsig = 0;
    enRango.forEach(r => {
        const bancoNorm = normalizarNombreBanco(r.banco), tipoV = (r.tipo_venta || 'PROCESO REGULAR').toUpperCase(), orig = (r.origen || '').toUpperCase();
        if (tipoV.includes('ASIGNACION') || tipoV.includes('ASIGNACIÓN')) { asigConteo[bancoNorm] = (asigConteo[bancoNorm] || 0) + 1; totalAsig++; }
        else if (orig.includes('COOPERADOR')) {
            const nombreCoopRaw = orig.replace(/COOPERADOR\s*[-:]?\s*/i, '').trim() || 'Otros Cooperadores';
            const coopMatch = cooperadoresBase.find(c => c.toUpperCase() === nombreCoopRaw.toUpperCase()) || nombreCoopRaw;
            if (!coopConteo[coopMatch]) coopConteo[coopMatch] = { total: 0, bancos: {} };
            coopConteo[coopMatch].total++; coopConteo[coopMatch].bancos[bancoNorm] = (coopConteo[coopMatch].bancos[bancoNorm] || 0) + 1; totalCoop++;
        } else if (tipoV.includes('ESPECIAL')) { espConteo[bancoNorm] = (espConteo[bancoNorm] || 0) + 1; totalEsp++; }
        else { regConteo[bancoNorm] = (regConteo[bancoNorm] || 0) + 1; totalReg++; }
    });
    const totalVentasDia = totalReg + totalCoop + totalEsp;
    const totalVentasMes = enMes.filter(r => !(r.tipo_venta || '').includes('ASIGNAC')).length;
    const fechaLabel = (desdeStr === hastaStr) ? `${String(d2).padStart(2,'0')}/${String(m2).padStart(2,'0')}/${y2}` : `${String(d1).padStart(2,'0')}/${String(m1).padStart(2,'0')}/${y1} al ${String(d2).padStart(2,'0')}/${String(m2).padStart(2,'0')}/${y2}`;
    let txt = `RESUMEN BANCOS ${procSel}\n${fechaLabel}\nTOTAL VENTAS DEL DÍA: ${totalVentasDia}\nTOTAL VENTAS DEL MES: ${totalVentasMes}\nTOTAL ASIGNACIONES: ${totalAsig}\n_____________________________\n\nProceso Regular\n`;
    Object.entries(regConteo).forEach(([b, c]) => { txt += `${b}: ${c}\n`; });
    txt += `Total ventas proceso regular: ${totalReg}\n______________________________\nCooperadores\n`;
    Object.entries(coopConteo).forEach(([coop, info]) => { txt += info.total > 0 ? `${coop}: ${info.total} (${Object.entries(info.bancos).map(([b, c]) => `${c} ${b}`).join(' y ')})\n` : `${coop}: 0\n`; });
    txt += `Total ventas Cooperadores: ${totalCoop}\n________________________________\n\nProceso Especial\n`;
    Object.entries(espConteo).forEach(([b, c]) => { txt += `${b}: ${c}\n`; });
    txt += `Total ventas proceso especial: ${totalEsp}\n________________________________\n\nAsignaciones\n`;
    Object.entries(asigConteo).forEach(([b, c]) => { txt += `${b}: ${c}\n`; });
    txt += `Total asignaciones: ${totalAsig}`;
    document.getElementById('reporte-preview').textContent = txt;
}

function copiarReporteWhatsApp() {
    navigator.clipboard.writeText(document.getElementById('reporte-preview').textContent).then(() => {
        const btn = document.getElementById('btn-copiar-reporte'), orig = btn.innerHTML;
        btn.innerHTML = "✅ ¡Reporte Copiado!"; setTimeout(() => { btn.innerHTML = orig; }, 2000);
    });
}

function generarReporteDetalle() {
    const desdeStr = document.getElementById('rep-desde').value;
    const hastaStr = document.getElementById('rep-hasta').value;
    const procSel = document.getElementById('rep-procesadora').value;
    const bancoSel = document.getElementById('rep-banco').value;
    const tipoSel = document.getElementById('rep-tipo-solicitud')?.value || '';
    const agruparBanco = document.getElementById('rep-agrupar-banco')?.checked || false;
    if (!desdeStr || !hastaStr) return;

    const [y1, m1, d1] = desdeStr.split('-').map(Number);
    const [y2, m2, d2] = hastaStr.split('-').map(Number);
    const fDesde = new Date(y1, m1 - 1, d1), fHasta = new Date(y2, m2 - 1, d2);

    REPORTE_DETALLE_ACTUAL = DATA_METRICAS.filter(r => {
        const d = parsearFechaDMY(r.fecha);
        if (!d || d < fDesde || d > fHasta) return false;
        if (procSel !== 'TODAS' && obtenerProcesadora(r.banco) !== procSel) return false;
        if (bancoSel && !r.banco.includes(bancoSel) && normalizarNombreBanco(r.banco).toUpperCase() !== bancoSel) return false;
        if (tipoSel && r.tipo_solicitud !== tipoSel) return false;
        return true;
    });

    // 1. Resumen Agrupado
    const mapa = new Map();
    REPORTE_DETALLE_ACTUAL.forEach(r => {
        const bancoNorm = normalizarNombreBanco(r.banco);
        const esInstalacion = (r.fuente !== 'DESINSTALACIONES');
        const tipoVenta = esInstalacion ? (r.tipo_venta || 'PROCESO REGULAR') : 'N/A';
        const clave = agruparBanco ? `${bancoNorm}||${r.tipo_solicitud}||${tipoVenta}` : `${r.tipo_solicitud}||${tipoVenta}`;
        if (!mapa.has(clave)) {
            mapa.set(clave, { banco: bancoNorm, tipo_solicitud: r.tipo_solicitud, tipo_venta: tipoVenta, cantidad: 0 });
        }
        mapa.get(clave).cantidad++;
    });

    REPORTE_RESUMEN_ACTUAL = Array.from(mapa.values()).sort((a, b) =>
        agruparBanco
            ? (a.banco.localeCompare(b.banco) || a.tipo_solicitud.localeCompare(b.tipo_solicitud) || a.tipo_venta.localeCompare(b.tipo_venta))
            : (a.tipo_solicitud.localeCompare(b.tipo_solicitud) || a.tipo_venta.localeCompare(b.tipo_venta))
    );

    const theadRes = document.getElementById('thead-rep-resumen');
    const tbodyRes = document.getElementById('tbody-rep-resumen');
    if (theadRes && tbodyRes) {
        theadRes.innerHTML = agruparBanco
            ? '<tr><th>Banco</th><th>Tipo de Solicitud</th><th>Tipo de Venta</th><th style="text-align:right;">Cantidad</th></tr>'
            : '<tr><th>Tipo de Solicitud</th><th>Tipo de Venta</th><th style="text-align:right;">Cantidad</th></tr>';

        if (REPORTE_RESUMEN_ACTUAL.length === 0) {
            tbodyRes.innerHTML = `<tr><td colspan="${agruparBanco ? 4 : 3}" style="text-align:center;">Sin registros en este rango.</td></tr>`;
        } else {
            let htmlRes = '';
            REPORTE_RESUMEN_ACTUAL.forEach(row => {
                htmlRes += agruparBanco
                    ? `<tr><td><b>${row.banco}</b></td><td>${row.tipo_solicitud}</td><td>${row.tipo_venta}</td><td style="text-align:right; font-weight:700;">${row.cantidad}</td></tr>`
                    : `<tr><td><b>${row.tipo_solicitud}</b></td><td>${row.tipo_venta}</td><td style="text-align:right; font-weight:700;">${row.cantidad}</td></tr>`;
            });
            htmlRes += `<tr style="background:#f1f5f9; font-weight:700;"><td colspan="${agruparBanco ? 3 : 2}">TOTAL GENERAL</td><td style="text-align:right;">${REPORTE_DETALLE_ACTUAL.length}</td></tr>`;
            tbodyRes.innerHTML = htmlRes;
        }
    }

    // 2. Tabla de Detalle
    const contEl = document.getElementById('rep-detalle-contador');
    const tbodyDet = document.getElementById('tbody-rep-detalle');
    if (contEl) contEl.innerText = `${REPORTE_DETALLE_ACTUAL.length} registro(s)`;
    if (!tbodyDet) return;

    if (REPORTE_DETALLE_ACTUAL.length === 0) {
        tbodyDet.innerHTML = '<tr><td colspan="12" style="text-align:center;">No hay solicitudes que coincidan con los filtros.</td></tr>';
        return;
    }

    tbodyDet.innerHTML = REPORTE_DETALLE_ACTUAL.map(r => {
        const tipoVenta = (r.fuente !== 'DESINSTALACIONES') ? (r.tipo_venta || 'PROCESO REGULAR') : 'N/A';
        return `<tr><td>${r.fecha}</td><td>${r.fuente}</td><td><b>${r.tipo_solicitud}</b></td><td>${tipoVenta}</td><td>${normalizarNombreBanco(r.banco)}</td><td>${r.comercio}</td><td>${r.rif}</td><td>${r.afiliado}</td><td>${r.terminal || ''}</td><td>${r.serial}</td><td>${r.usuario}</td><td>${r.estatus}${r.estatus_cpos ? ' / CPOS' : ''}</td></tr>`;
    }).join('');
}

function descargarReporteExcel(modo) {
    if (typeof XLSX === 'undefined') {
        return alert("No se pudo cargar la librería de Excel. Recarga la página con Ctrl + F5.");
    }
    const desdeStr = document.getElementById('rep-desde').value || 'inicio';
    const hastaStr = document.getElementById('rep-hasta').value || 'fin';
    const agruparBanco = document.getElementById('rep-agrupar-banco')?.checked || false;

    const filas = [];
    if (modo === 'resumen') {
        if (REPORTE_RESUMEN_ACTUAL.length === 0) return alert("No hay datos para descargar.");
        filas.push(agruparBanco ? ["Banco", "Tipo de Solicitud", "Tipo de Venta", "Cantidad"] : ["Tipo de Solicitud", "Tipo de Venta", "Cantidad"]);
        REPORTE_RESUMEN_ACTUAL.forEach(r => {
            filas.push(agruparBanco ? [String(r.banco), String(r.tipo_solicitud), String(r.tipo_venta), r.cantidad] : [String(r.tipo_solicitud), String(r.tipo_venta), r.cantidad]);
        });
    } else {
        if (REPORTE_DETALLE_ACTUAL.length === 0) return alert("No hay datos para descargar.");
        filas.push(["Fecha", "Hoja", "Tipo de Solicitud", "Tipo de Venta", "Banco", "Procesadora", "Comercio", "RIF", "Afiliado", "Terminal", "Serial", "Modelo", "Usuario", "Estatus", "Estatus CPOS"]);
        REPORTE_DETALLE_ACTUAL.forEach(r => {
            const tipoVenta = (r.fuente !== 'DESINSTALACIONES') ? (r.tipo_venta || 'PROCESO REGULAR') : 'N/A';
            filas.push([
                String(r.fecha || ''), String(r.fuente || ''), String(r.tipo_solicitud || ''), String(tipoVenta),
                String(normalizarNombreBanco(r.banco)), String(obtenerProcesadora(r.banco)),
                String(r.comercio || ''), String(r.rif || ''), String(r.afiliado || ''),
                String(r.terminal || ''), String(r.serial || ''), String(r.modelo || ''),
                String(r.usuario || ''), String(r.estatus || ''), String(r.estatus_cpos || '')
            ]);
        });
    }

    const ws = XLSX.utils.aoa_to_sheet(filas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, modo === 'resumen' ? "Resumen" : "Detalle");
    XLSX.writeFile(wb, `reporte_${modo}_${desdeStr}_a_${hastaStr}.xlsx`);
}

// ==========================================
// INVENTARIO
// ==========================================
async function verificarSerialEnInventario(serialVal) {
    const serial = String(serialVal || '').replace(/\s/g, '').toUpperCase();
    const alerta = document.getElementById('alerta-inventario-serial');
    if (serial.length < 6) { alerta.style.display = 'none'; return; }
    alerta.className = 'inv-info'; alerta.innerText = '🔍 Verificando disponibilidad en inventario...'; alerta.style.display = 'block';
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: "consultar_serial_inventario", serial, incluir_historial: false }) });
        const data = await res.json();
        if (data.status === "exito") {
            const eq = data.equipo;
            document.getElementById('origen_venta').value = `${eq.tipo_ubicacion} - ${eq.ubicacion}`;
            if (eq.estatus === "DISPONIBLE") {
                alerta.className = 'inv-ok';
                alerta.innerText = `✅ DISPONIBLE en ${eq.tipo_ubicacion}: ${eq.ubicacion} | Ejecutivo: ${eq.ejecutivo || 'Sin asignar'} | Modelo: ${eq.modelo} | SIM: ${eq.operadora}`;
                const selMod = document.getElementById('modelo'); if (eq.modelo && Array.from(selMod.options).some(o => o.value === eq.modelo)) selMod.value = eq.modelo;
                const selOp = document.getElementById('operadora'); if (eq.operadora && Array.from(selOp.options).some(o => o.value === eq.operadora)) selOp.value = eq.operadora;
            } else {
                alerta.className = 'inv-warn';
                alerta.innerText = `⚠️ ATENCIÓN: Este serial figura como ${eq.estatus} (${eq.tipo_ubicacion}: ${eq.ubicacion}${eq.ejecutivo ? ' | Ej: ' + eq.ejecutivo : ''}) — ${eq.observaciones}`;
            }
        } else { alerta.className = 'inv-info'; alerta.innerText = 'ℹ️ Serial no registrado en inventario interno (ingresa el Origen manualmente si aplica).'; }
    } catch (e) { alerta.style.display = 'none'; }
}

async function cargarInventario() {
    const tbody = document.getElementById('tbody-inventario');
    tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;">Cargando inventario... ⏳</td></tr>';
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: "leer_inventario" }) });
        const data = await res.json();
        if (data.status === "exito") {
            DATA_INVENTARIO = data.datos.reverse();
            DATA_EJECUTIVOS = data.ejecutivos || [];
            poblarSelectoresEjecutivos();
            aplicarFiltrosInventario();
        } else tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; color:red;">${data.mensaje}</td></tr>`;
    } catch (e) { tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; color:red;">Error de conexión.</td></tr>'; }
}

function aplicarFiltrosInventario() {
    const txt = document.getElementById('inv-filtro-buscar').value.toLowerCase();
    const est = document.getElementById('inv-filtro-estatus').value;
    const tipo = document.getElementById('inv-filtro-tipo').value;
    const op = document.getElementById('inv-filtro-operadora').value;
    const ej = document.getElementById('inv-filtro-ejecutivo').value;

    const filtrados = DATA_INVENTARIO.filter(item =>
        (!txt || item.serial.toLowerCase().includes(txt) || item.ubicacion.toLowerCase().includes(txt) || item.banco.toLowerCase().includes(txt) || item.modelo.toLowerCase().includes(txt) || (item.ejecutivo || '').toLowerCase().includes(txt)) &&
        (!est || item.estatus === est) &&
        (!tipo || item.tipo_ubicacion === tipo) &&
        (!op || item.operadora === op) &&
        (!ej || (ej === '__SIN__' ? !item.ejecutivo : item.ejecutivo === ej))
    );

    document.getElementById('kpi-inv-total').innerText = filtrados.length;
    document.getElementById('kpi-inv-disp').innerText = filtrados.filter(i => i.estatus === 'DISPONIBLE').length;
    document.getElementById('kpi-inv-asig').innerText = filtrados.filter(i => i.estatus !== 'DISPONIBLE').length;

    const tbody = document.getElementById('tbody-inventario'); tbody.innerHTML = '';
    if (filtrados.length === 0) { tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;">No hay equipos que coincidan.</td></tr>'; return; }

    filtrados.slice(0, 150).forEach(eq => {
        const colorEst = eq.estatus === 'DISPONIBLE' ? '#00bb31' : (eq.estatus === 'ASIGNADO' ? '#005eb8' : '#dc2626');
        const tr = document.createElement('tr');
        tr.innerHTML = `<td style="font-weight:bold;">${eq.serial}</td><td>${eq.modelo}</td><td>${eq.operadora}</td><td>${eq.banco}</td><td>${eq.tipo_ubicacion}</td><td>${eq.ubicacion}</td><td>${eq.ejecutivo || '<span style="color:#94a3b8;">—</span>'}</td><td><span style="color:${colorEst}; font-weight:bold;">${eq.estatus}</span></td><td>${eq.fecha}</td><td class="acciones-col"><button class="btn-tabla btn-editar" onclick="verHistorialSerial('${eq.serial}')">📜</button><button class="btn-tabla" style="background:#fe5000; color:white;" onclick="abrirModalTransferencia('${eq.serial}')">🔄</button></td>`;
        tbody.appendChild(tr);
    });
}

function abrirModalTransferencia(serialPrellenado) {
    document.getElementById('form-transferencia').reset();
    if (serialPrellenado) document.getElementById('trans_seriales').value = serialPrellenado;
    document.getElementById('modal-transferencia').style.display = 'flex';
}

async function verHistorialSerial(serial) {
    document.getElementById('titulo-historial-inv').innerText = `📜 Historial del Serial: ${serial}`;
    document.getElementById('contenido-historial-inv').innerHTML = '<p style="text-align:center;">Cargando... ⏳</p>';
    document.getElementById('modal-historial-inv').style.display = 'flex';
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: "consultar_serial_inventario", serial, incluir_historial: true }) });
        const data = await res.json();
        if (data.status === "exito" && data.historial.length > 0) {
            let html = '<table><thead><tr><th>Fecha</th><th>Tipo</th><th>Origen</th><th>Destino</th><th>Obs.</th></tr></thead><tbody>';
            data.historial.forEach(m => { html += `<tr><td>${m.fecha}</td><td><b>${m.tipo}</b></td><td>${m.origen}</td><td>${m.destino}</td><td>${m.observaciones}</td></tr>`; });
            document.getElementById('contenido-historial-inv').innerHTML = html + '</tbody></table>';
        } else document.getElementById('contenido-historial-inv').innerHTML = '<p style="text-align:center;">Sin movimientos.</p>';
    } catch (e) { document.getElementById('contenido-historial-inv').innerHTML = '<p style="color:red; text-align:center;">Error al consultar.</p>'; }
}

document.getElementById('form-despacho').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-guardar-despacho'); btn.innerText = "Guardando..."; btn.disabled = true;
    const seriales = document.getElementById('desp_seriales').value.split(/[\n,;]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
    const payload = {
        accion: "despachar_inventario",
        usuario_actual: SESSION.usuario,
        rol_actual: SESSION.rol,
        seriales,
        modelo: document.getElementById('desp_modelo').value,
        operadora: document.getElementById('desp_operadora').value,
        tipo_ubicacion: document.getElementById('desp_tipo').value,
        banco: document.getElementById('desp_banco').value,
        ubicacion: document.getElementById('desp_ubicacion').value.trim().toUpperCase(),
        ejecutivo: document.getElementById('desp_ejecutivo').value,
        observaciones: document.getElementById('desp_obs').value.trim()
    };
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") { alert(`✅ Despachados: ${data.agregados}` + (data.duplicados.length ? `\n⚠️ Duplicados: ${data.duplicados.join(', ')}` : '')); document.getElementById('form-despacho').reset(); document.getElementById('modal-despacho').style.display = 'none'; cargarInventario(); } else alert("Error: " + data.mensaje);
    } catch (err) { alert("Error de conexión."); }
    btn.innerText = "💾 Registrar Despacho"; btn.disabled = false;
});

document.getElementById('form-transferencia').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-guardar-transferencia'); btn.innerText = "Procesando..."; btn.disabled = true;
    const seriales = document.getElementById('trans_seriales').value.split(/[\n,;]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
    const payload = {
        accion: "transferir_inventario",
        usuario_actual: SESSION.usuario,
        rol_actual: SESSION.rol,
        seriales,
        banco: document.getElementById('trans_banco').value,
        tipo_ubicacion: document.getElementById('trans_tipo').value,
        estatus: document.getElementById('trans_estatus').value,
        ubicacion: document.getElementById('trans_ubicacion').value.trim().toUpperCase(),
        ejecutivo: document.getElementById('trans_ejecutivo').value,
        observaciones: document.getElementById('trans_obs').value.trim()
    };
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") { alert(`✅ Actualizados: ${data.actualizados}` + (data.no_encontrados.length ? `\n⚠️ No encontrados: ${data.no_encontrados.join(', ')}` : '')); document.getElementById('modal-transferencia').style.display = 'none'; cargarInventario(); } else alert("Error: " + data.mensaje);
    } catch (err) { alert("Error de conexión."); }
    btn.innerText = "🔄 Aplicar Transferencia"; btn.disabled = false;
});
