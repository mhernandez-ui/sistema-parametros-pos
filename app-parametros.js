// ==========================================
// MÓDULO DE PARÁMETROS (PLATCO / CREDICARD)
// ==========================================
let DATA_PARAM_COLA = [];
let DATA_PARAM_TRANSITO = [];
let PARAM_COLA_FILTRADA = [];
let PARAM_TRANSITO_FILTRADO = [];

async function cargarParametros() {
    const tbodyCola = document.getElementById('tbody-param-cola');
    const tbodyTrans = document.getElementById('tbody-param-transito');
    if (tbodyCola) tbodyCola.innerHTML = '<tr><td colspan="10" style="text-align:center;">Cargando cola de auditoría... ⏳</td></tr>';
    if (tbodyTrans) tbodyTrans.innerHTML = '<tr><td colspan="10" style="text-align:center;">Cargando registros en tránsito... ⏳</td></tr>';

    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ accion: "leer_parametros", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol })
        });
        const data = await res.json();
        if (data.status === "exito") {
            DATA_PARAM_COLA = data.cola || [];
            DATA_PARAM_TRANSITO = data.transito || [];

            poblarFiltroBancosParametros();
            poblarFiltroBancosTransito();
            aplicarFiltrosParametros();
            aplicarFiltrosTransito();

            const badgeCola = document.getElementById('badge-param-cola');
            const badgeTrans = document.getElementById('badge-param-transito');
            if (badgeCola) badgeCola.innerText = DATA_PARAM_COLA.length;
            if (badgeTrans) badgeTrans.innerText = DATA_PARAM_TRANSITO.length;
        } else {
            if (tbodyCola) tbodyCola.innerHTML = `<tr><td colspan="10" style="text-align:center; color:#dc2626;">${data.mensaje}</td></tr>`;
            if (tbodyTrans) tbodyTrans.innerHTML = `<tr><td colspan="10" style="text-align:center; color:#dc2626;">${data.mensaje}</td></tr>`;
        }
    } catch (e) {
        if (tbodyCola) tbodyCola.innerHTML = '<tr><td colspan="10" style="text-align:center; color:#dc2626;">Error de conexión al cargar Parámetros.</td></tr>';
        if (tbodyTrans) tbodyTrans.innerHTML = '<tr><td colspan="10" style="text-align:center; color:#dc2626;">Error de conexión al cargar Tránsito.</td></tr>';
    }
}

function cambiarTabParametros(tab) {
    const esTransito = (tab === 'transito');
    document.getElementById('panel-param-cola').style.display = esTransito ? 'none' : 'block';
    document.getElementById('panel-param-transito').style.display = esTransito ? 'block' : 'none';
    document.getElementById('tab-param-cola').className = esTransito ? 'btn-secundario' : 'btn-principal';
    document.getElementById('tab-param-transito').className = esTransito ? 'btn-principal' : 'btn-secundario';
    if (esTransito) aplicarFiltrosTransito();
}

// ==========================================
// FASE 1: COLA DE AUDITORÍA Y EXPORTACIÓN
// ==========================================
function poblarFiltroBancosParametros() {
    const sel = document.getElementById('param-filtro-banco');
    if (!sel) return;
    const prev = sel.value;
    const bancos = [...new Set(DATA_PARAM_COLA.map(i => i.banco).filter(Boolean))].sort();
    sel.innerHTML = '<option value="">Todos los Bancos</option>';
    bancos.forEach(b => { sel.innerHTML += `<option value="${b}">${b}</option>`; });
    if (bancos.includes(prev)) sel.value = prev;
}

function aplicarFiltrosParametros() {
    const proc = document.getElementById('param-filtro-proc')?.value || '';
    const banco = document.getElementById('param-filtro-banco')?.value || '';
    const cat = document.getElementById('param-filtro-cat')?.value || '';
    const aud = document.getElementById('param-filtro-auditoria')?.value || '';
    const txt = (document.getElementById('param-filtro-buscar')?.value || '').toLowerCase().trim();

    PARAM_COLA_FILTRADA = DATA_PARAM_COLA.filter(item => {
        if (proc && item.procesadora !== proc) return false;
        if (banco && item.banco !== banco) return false;
        if (cat && item.categoria_lote !== cat) return false;
        if (aud === 'VALIDOS' && !item.control.valido) return false;
        if (aud === 'ERRORES' && item.control.valido) return false;
        if (txt) {
            const hay = [
                item.numero_solicitud, item.banco, item.tipo_solicitud,
                item.datos_comercio.nombre, item.datos_comercio.rif, item.datos_comercio.afiliacion,
                item.datos_equipo.serial_principal, item.datos_equipo.serial_secundario, item.datos_equipo.terminal
            ].join(' ').toLowerCase();
            if (!hay.includes(txt)) return false;
        }
        return true;
    });

    const total = PARAM_COLA_FILTRADA.length;
    const validos = PARAM_COLA_FILTRADA.filter(i => i.control.valido).length;
    const errores = total - validos;

    document.getElementById('kpi-param-total').innerText = total;
    document.getElementById('kpi-param-ok').innerText = validos;
    document.getElementById('kpi-param-err').innerText = errores;

    renderizarColaParametros();
}

function renderizarColaParametros() {
    const tbody = document.getElementById('tbody-param-cola');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (PARAM_COLA_FILTRADA.length === 0) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;">No hay solicitudes validadas pendientes en esta vista.</td></tr>';
        return;
    }

    PARAM_COLA_FILTRADA.forEach(item => {
        const tr = document.createElement('tr');
        if (!item.control.valido) tr.style.backgroundColor = '#fef2f2';

        const esCorrectivo = (item.categoria_lote === 'CORRECTIVO');
        const serialHtml = esCorrectivo
            ? `<div><b>Ent:</b> ${item.datos_equipo.serial_principal || '—'}</div>
               <div style="font-size:0.76rem; color:#475569;"><b>Sal:</b> ${item.datos_equipo.serial_secundario || '<span style="color:#dc2626;">Falta</span>'}
               <button type="button" onclick="editarSerialCorrectivo('${item.hoja_origen}','${item.id_registro}','${item.datos_equipo.serial_secundario || ''}')" style="border:none; background:#eff6ff; color:#005eb8; cursor:pointer; padding:1px 5px; border-radius:4px; font-size:0.72rem; margin-left:4px;" title="Ajustar Serial Saliente">✏️</button></div>`
            : `<b>${item.datos_equipo.serial_principal || '—'}</b>`;

        const audHtml = item.control.valido
            ? '<span class="badge-exp-ok">✓ Válido</span>'
            : `<span class="badge-exp-warn" title="${item.control.errores.join(' | ')}">✕ ${item.control.errores.length} error(es)</span>
               <div style="font-size:0.72rem; color:#991b1b; margin-top:3px; max-width:220px;">${item.control.errores.join('<br>')}</div>`;

        const procColor = item.procesadora === 'PLATCO' ? '#005eb8' : '#00205b';
        const keyVal = `${item.hoja_origen}||${item.id_registro}||${item.categoria_lote}`;

        tr.innerHTML = `
            <td><input type="checkbox" class="chk-param-cola" value="${keyVal}" ${item.control.valido ? '' : 'disabled'}></td>
            <td style="font-size:0.78rem;"><b>${item.numero_solicitud || item.id_registro}</b><br><span style="color:#64748b;">${item.tabla_origen}</span></td>
            <td><span style="color:${procColor}; font-weight:700;">${item.procesadora}</span><br><span style="font-size:0.78rem;">${item.banco}</span></td>
            <td style="font-size:0.76rem; font-weight:600; color:#fe5000;">${item.categoria_lote}</td>
            <td style="font-size:0.78rem;">${item.tipo_solicitud}</td>
            <td><b>${item.datos_comercio.nombre}</b><br><span style="font-size:0.76rem; color:#475569;">${item.datos_comercio.rif}</span></td>
            <td style="font-size:0.78rem;"><b>Af:</b> ${item.datos_comercio.afiliacion || '—'}<br><b>Term:</b> ${item.datos_equipo.terminal || '—'}</td>
            <td>${serialHtml}</td>
            <td>${audHtml}</td>
            <td class="acciones-col" style="font-size:0.76rem; color:#64748b;">${item.hoja_origen}</td>
        `;
        tbody.appendChild(tr);
    });
}

function toggleAllParamCola(source) {
    document.querySelectorAll('.chk-param-cola:not(:disabled)').forEach(c => { c.checked = source.checked; });
}

async function editarSerialCorrectivo(hojaOrigen, idRegistro, serialActual) {
    const nuevo = prompt("Ingresa o corrige el Serial Saliente (12 caracteres) para este CORRECTIVO:", serialActual || "");
    if (nuevo === null) return;
    const limpio = nuevo.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({
                accion: "actualizar_correctivo_parametros",
                hoja_origen: hojaOrigen,
                id_registro: idRegistro,
                serial_saliente_ref: limpio,
                usuario_actual: SESSION.usuario,
                rol_actual: SESSION.rol
            })
        });
        const data = await res.json();
        if (data.status === "exito") {
            alert("✅ Serial saliente actualizado. Re-auditando cola...");
            cargarParametros();
        } else alert("Error: " + data.mensaje);
    } catch (e) { alert("Error de conexión."); }
}

async function exportarLoteParametros() {
    const checks = Array.from(document.querySelectorAll('.chk-param-cola:checked:not(:disabled)'));
    if (checks.length === 0) return alert("Selecciona al menos una solicitud válida para exportar.");

    const seleccionados = checks.map(c => {
        const [hoja_origen, id_registro, categoria_lote] = c.value.split('||');
        return { hoja_origen, id_registro, categoria_lote };
    });

    const categorias = [...new Set(seleccionados.map(s => s.categoria_lote))];
    const esCredicard = categorias.every(c => ['INST_REC', 'DESINST', 'CORRECTIVO'].includes(c));
    if (!esCredicard && categorias.length > 1) {
        return alert(`⚠️ Seleccionaste categorías de plantillas distintas (${categorias.join(', ')}).\n\nFiltra o selecciona una sola categoría de PLATCO por lote, o solo registros de CREDICARD.`);
    }

    if (esCredicard) {
        const bancosSel = [...new Set(seleccionados.map(s => {
            const reg = DATA_PARAM_COLA.find(r => r.hoja_origen === s.hoja_origen && r.id_registro === s.id_registro);
            return reg ? reg.banco : '';
        }).filter(Boolean))];
        if (bancosSel.length > 1) {
            return alert(`⚠️ Para CREDICARD debes exportar un solo banco por lote.\n\nTienes seleccionados: ${bancosSel.join(', ')}.\nUsa el filtro de Banco arriba y selecciona nuevamente.`);
        }
    }

    if (!confirm(`¿Generar archivo Excel en Google Drive con ${seleccionados.length} solicitud(es) y pasarlas a Tránsito?`)) return;

    const btn = document.getElementById('btn-exportar-param');
    btn.innerText = "⏳ Generando Excel en Drive..."; btn.disabled = true;

    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({
                accion: "exportar_lote_parametros",
                items: seleccionados,
                usuario_actual: SESSION.usuario,
                rol_actual: SESSION.rol
            })
        });
        const data = await res.json();
        if (data.status === "exito") {
            alert(`✅ Lote generado con éxito (${data.cantidad} registros).\nArchivo: ${data.nombre}\n\nSe abrirá en una nueva pestaña.`);
            if (data.url) window.open(data.url, '_blank');
            cargarParametros();
        } else {
            alert("❌ Error al exportar: " + data.mensaje);
        }
    } catch (e) {
        alert("Error de conexión al generar el lote.");
    } finally {
        btn.innerText = "📤 Exportar Lote a Plantilla Excel"; btn.disabled = false;
    }
}

// ==========================================
// FASE 2 Y 3: EN TRÁNSITO (TERMINAL / OS / TXT / CIERRE CON MOTIVO)
// ==========================================
function poblarFiltroBancosTransito() {
    const sel = document.getElementById('trans-filtro-banco');
    if (!sel) return;
    const prev = sel.value;
    const bancos = [...new Set(DATA_PARAM_TRANSITO.map(i => i.banco).filter(Boolean))].sort();
    sel.innerHTML = '<option value="">Todos los Bancos</option>';
    bancos.forEach(b => { sel.innerHTML += `<option value="${b}">${b}</option>`; });
    if (bancos.includes(prev)) sel.value = prev;
}

function aplicarFiltrosTransito() {
    const proc = document.getElementById('trans-filtro-proc')?.value || '';
    const banco = document.getElementById('trans-filtro-banco')?.value || '';
    const tabla = document.getElementById('trans-filtro-tabla')?.value || '';
    const txt = (document.getElementById('trans-filtro-buscar')?.value || '').toLowerCase().trim();

    PARAM_TRANSITO_FILTRADO = DATA_PARAM_TRANSITO.filter(item => {
        if (proc && item.procesadora !== proc) return false;
        if (banco && item.banco !== banco) return false;
        if (tabla && item.tabla_origen !== tabla) return false;
        if (txt) {
            const hay = [
                item.numero_solicitud, item.banco, item.tipo_solicitud,
                item.datos_comercio.nombre, item.datos_comercio.rif, item.datos_comercio.afiliacion,
                item.datos_equipo.serial_principal, item.datos_equipo.terminal, item.datos_equipo.orden_servicio
            ].join(' ').toLowerCase();
            if (!hay.includes(txt)) return false;
        }
        return true;
    });

    const elTotal = document.getElementById('kpi-trans-total');
    const elPlatco = document.getElementById('kpi-trans-platco');
    const elCcr = document.getElementById('kpi-trans-ccr');
    if (elTotal) elTotal.innerText = PARAM_TRANSITO_FILTRADO.length;
    if (elPlatco) elPlatco.innerText = PARAM_TRANSITO_FILTRADO.filter(i => i.procesadora === 'PLATCO').length;
    if (elCcr) elCcr.innerText = PARAM_TRANSITO_FILTRADO.filter(i => i.procesadora === 'CREDICARD').length;

    renderizarTransitoParametros();
}

function renderizarTransitoParametros() {
    const tbody = document.getElementById('tbody-param-transito');
    if (!tbody) return;
    tbody.innerHTML = '';

    if (PARAM_TRANSITO_FILTRADO.length === 0) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;">No hay registros en tránsito con los filtros actuales.</td></tr>';
        return;
    }

    PARAM_TRANSITO_FILTRADO.forEach((item, idx) => {
        const tr = document.createElement('tr');
        const esPlatco = (item.procesadora === 'PLATCO');
        const procColor = esPlatco ? '#005eb8' : '#00205b';
        const keyVal = `${item.hoja_origen}||${item.id_registro}||${item.procesadora}`;

        const inputCampo = esPlatco
            ? `<input type="text" id="trans_os_${idx}" value="${item.datos_equipo.orden_servicio || ''}" placeholder="Orden Servicio" style="width:125px; padding:5px 7px; border:1px solid #cbd5e1; border-radius:4px; font-size:0.8rem;">`
            : `<input type="text" id="trans_term_${idx}" value="${item.datos_equipo.terminal || ''}" placeholder="Terminal" style="width:125px; padding:5px 7px; border:1px solid #cbd5e1; border-radius:4px; font-size:0.8rem;">`;

        tr.innerHTML = `
            <td><input type="checkbox" class="chk-param-transito" value="${keyVal}"></td>
            <td style="font-size:0.78rem;"><b>${item.numero_solicitud || item.id_registro}</b><br><span style="color:#64748b;">${item.tabla_origen}</span></td>
            <td style="font-size:0.78rem;">${item.control.fecha_envio || '—'}</td>
            <td><span style="color:${procColor}; font-weight:700;">${item.procesadora}</span><br><span style="font-size:0.78rem;">${item.banco}</span></td>
            <td style="font-size:0.78rem;">${item.tipo_solicitud}</td>
            <td><b>${item.datos_comercio.nombre}</b><br><span style="font-size:0.76rem; color:#475569;">${item.datos_comercio.rif}</span></td>
            <td style="font-size:0.78rem;">${item.datos_comercio.afiliacion || '—'}</td>
            <td style="font-weight:700;">${item.datos_equipo.serial_principal || '—'}</td>
            <td>
                <div style="display:flex; gap:5px; align-items:center;">
                    ${inputCampo}
                    <button type="button" onclick="guardarDatoTransito('${item.hoja_origen}','${item.id_registro}',${idx},'${item.procesadora}', this)" class="btn-tabla btn-editar" title="Guardar">💾</button>
                </div>
            </td>
            <td style="font-size:0.74rem; font-weight:700; color:#d97706;">${item.control.estatus}</td>
        `;
        tbody.appendChild(tr);
    });
}

function toggleAllParamTransito(source) {
    document.querySelectorAll('.chk-param-transito').forEach(c => { c.checked = source.checked; });
}

async function guardarDatoTransito(hojaOrigen, idRegistro, idx, procesadora, btn) {
    const esPlatco = (procesadora === 'PLATCO');
    const payload = {
        accion: "actualizar_transito_parametros",
        hoja_origen: hojaOrigen,
        id_registro: idRegistro,
        usuario_actual: SESSION.usuario,
        rol_actual: SESSION.rol
    };

    if (esPlatco) {
        payload.orden_servicio = document.getElementById(`trans_os_${idx}`).value.trim().toUpperCase();
    } else {
        payload.terminal = document.getElementById(`trans_term_${idx}`).value.trim().toUpperCase();
    }

    const orig = btn.innerText;
    btn.innerText = "⏳"; btn.disabled = true;

    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") {
            const reg = DATA_PARAM_TRANSITO.find(r => r.hoja_origen === hojaOrigen && r.id_registro === idRegistro);
            if (reg) {
                if (esPlatco) reg.datos_equipo.orden_servicio = payload.orden_servicio;
                else reg.datos_equipo.terminal = payload.terminal;
            }
            btn.innerText = "✅";
            setTimeout(() => { btn.innerText = orig; btn.disabled = false; }, 1200);
        } else {
            alert("Error: " + data.mensaje);
            btn.innerText = orig; btn.disabled = false;
        }
    } catch (e) {
        alert("Error de conexión al guardar.");
        btn.innerText = orig; btn.disabled = false;
    }
}

async function cerrarTransitoParametros(modo) {
    const checks = Array.from(document.querySelectorAll('.chk-param-transito:checked'));
    if (checks.length === 0) return alert("Selecciona al menos un registro en tránsito.");

    const items = checks.map(c => {
        const [hoja_origen, id_registro, procesadora] = c.value.split('||');
        return { hoja_origen, id_registro, procesadora };
    });

    let observacion = "";
    if (modo === 'RECHAZADO') {
        const motivo = prompt(`Indica el motivo del rechazo para los ${items.length} registro(s) seleccionados:\n(Este mensaje será visible para el operador y supervisor en Mis Solicitudes)`);
        if (motivo === null) return;
        observacion = motivo.trim();
        if (!observacion) return alert("⚠️ Debes indicar un motivo breve para rechazar la solicitud.");
    } else {
        if (!confirm(`¿Marcar ${items.length} registro(s) como PROCESADO?\n\nEn PLATCO se registrará automáticamente la vinculación ('R') o desvinculación ('SI').`)) return;
    }

    const btnId = (modo === 'PROCESADO') ? 'btn-cerrar-procesado' : 'btn-cerrar-rechazado';
    const btn = document.getElementById(btnId);
    const origTxt = btn.innerText;
    btn.innerText = "⏳ Procesando..."; btn.disabled = true;

    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({
                accion: "cerrar_transito_parametros",
                modo: modo,
                observacion: observacion,
                items: items,
                usuario_actual: SESSION.usuario,
                rol_actual: SESSION.rol
            })
        });
        const data = await res.json();
        if (data.status === "exito") {
            alert(`✅ ${data.actualizados} registro(s) actualizados a ${modo}.`);
            cargarParametros();
        } else {
            alert("❌ Error: " + data.mensaje);
        }
    } catch (e) {
        alert("Error de conexión al cerrar registros.");
    } finally {
        btn.innerText = origTxt; btn.disabled = false;
    }
}

function generarTxtSerialesSalida() {
    const salidas = PARAM_TRANSITO_FILTRADO.filter(i => i.tabla_origen === 'SALIDA' && i.datos_equipo.serial_principal);
    if (salidas.length === 0) {
        return alert("⚠️ No hay seriales de salida (Desinstalaciones / CRS) en tránsito con los filtros actuales.");
    }

    const unicos = [...new Set(salidas.map(i => i.datos_equipo.serial_principal))];
    const contenido = unicos.join(', ');

    const blob = new Blob([contenido], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const hoy = new Date();
    const stamp = `${hoy.getFullYear()}${String(hoy.getMonth()+1).padStart(2,'0')}${String(hoy.getDate()).padStart(2,'0')}`;
    a.href = url;
    a.download = `seriales_salida_transito_${stamp}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    alert(`✅ TXT generado con ${unicos.length} serial(es) único(s) de salida.`);
}
