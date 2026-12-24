// ==========================================
// MÓDULO DE PARÁMETROS (PLATCO / CREDICARD)
// ==========================================
let DATA_PARAM_COLA = [];
let DATA_PARAM_TRANSITO = [];
let PARAM_COLA_FILTRADA = [];

async function cargarParametros() {
    const tbody = document.getElementById('tbody-param-cola');
    if (tbody) tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;">Cargando cola de auditoría... ⏳</td></tr>';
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
            aplicarFiltrosParametros();
            const badgeCola = document.getElementById('badge-param-cola');
            const badgeTrans = document.getElementById('badge-param-transito');
            if (badgeCola) badgeCola.innerText = DATA_PARAM_COLA.length;
            if (badgeTrans) badgeTrans.innerText = DATA_PARAM_TRANSITO.length;
        } else {
            if (tbody) tbody.innerHTML = `<tr><td colspan="10" style="text-align:center; color:#dc2626;">${data.mensaje}</td></tr>`;
        }
    } catch (e) {
        if (tbody) tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; color:#dc2626;">Error de conexión al cargar Parámetros.</td></tr>';
    }
}

function cambiarTabParametros(tab) {
    const esTransito = (tab === 'transito');
    document.getElementById('panel-param-cola').style.display = esTransito ? 'none' : 'block';
    document.getElementById('panel-param-transito').style.display = esTransito ? 'block' : 'none';
    document.getElementById('tab-param-cola').className = esTransito ? 'btn-secundario' : 'btn-principal';
    document.getElementById('tab-param-transito').className = esTransito ? 'btn-principal' : 'btn-secundario';
}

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
    const proc = document.getElementById('param-filtro-proc').value;
    const banco = document.getElementById('param-filtro-banco')?.value || '';
    const cat = document.getElementById('param-filtro-cat').value;
    const aud = document.getElementById('param-filtro-auditoria').value;
    const txt = (document.getElementById('param-filtro-buscar').value || '').toLowerCase().trim();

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
