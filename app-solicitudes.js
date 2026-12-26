// ==========================================
// EXTRACTOR PDF Y CHECKLIST DE EXPEDIENTES
// ==========================================
function abrirModalExtraerPdf() {
    const archivo = archivosMemoria.find(a => a.id === activeDocumentId);
    if (!archivo || !archivo.isPdf) return alert("Selecciona un archivo PDF en la galería primero.");
    document.getElementById('info-extraer-pdf').innerHTML = `Archivo activo: <b>${archivo.file.name}</b> (${archivo.totalPages} páginas).`;
    document.getElementById('extraer_rango').value = String(archivo.currentPage);
    document.getElementById('extraer_tipo').value = "";
    document.getElementById('modal-extraer-pdf').style.display = 'flex';
}

async function ejecutarExtraccionPdf() {
    const archivo = archivosMemoria.find(a => a.id === activeDocumentId);
    if (!archivo || !archivo.isPdf) return;
    const rangoStr = document.getElementById('extraer_rango').value.trim();
    const tipoDoc = document.getElementById('extraer_tipo').value;
    const indices = parsearRangoPaginas(rangoStr, archivo.totalPages);

    if (!indices) return alert(`Rango inválido. Usa números entre 1 y ${archivo.totalPages} (Ej: 1, 2-4).`);

    const btn = document.getElementById('btn-confirmar-extraer');
    btn.innerText = "⏳ Extrayendo..."; btn.disabled = true;

    try {
        const origBytes = await archivo.file.arrayBuffer();
        const srcDoc = await PDFLib.PDFDocument.load(origBytes);
        const newDoc = await PDFLib.PDFDocument.create();
        const copiedPages = await newDoc.copyPages(srcDoc, indices);
        copiedPages.forEach(p => newDoc.addPage(p));
        const pdfBytes = await newDoc.save();

        const prefijo = tipoDoc ? `${tipoDoc}_` : 'Extracto_';
        const nombreNuevo = `${prefijo}p${rangoStr.replace(/\s+/g, '')}_${Date.now().toString().slice(-4)}.pdf`;
        const nuevoFile = new File([pdfBytes], nombreNuevo, { type: 'application/pdf' });

        document.getElementById('modal-extraer-pdf').style.display = 'none';
        agregarArchivo(nuevoFile, tipoDoc);
    } catch (err) {
        alert("Error al extraer páginas del PDF: " + err.message);
    }
    btn.innerText = "✂️ Extraer a Galería"; btn.disabled = false;
}

function obtenerDocsRequeridos(rifVal, esFirmaPersonal) {
    const rif = String(rifVal || "").trim().toUpperCase();
    const base = ["RIF", "CEDULA", "BANCO", "CONTRATO", "PLANILLA"];
    if (rif.startsWith("J") || rif.startsWith("G") || esFirmaPersonal) base.push("CONSTITUTIVO");
    return base;
}

function evaluarChecklistCarga() {
    const rifVal = document.getElementById('rif').value;
    const esFP = document.getElementById('chk-firma-personal').checked;
    const requeridos = obtenerDocsRequeridos(rifVal, esFP);
    const cargadosSet = new Set(Array.from(document.querySelectorAll('.galeria-item .doc-tipo')).map(s => s.value).filter(Boolean));
    const faltantes = requeridos.filter(r => !cargadosSet.has(r));

    const box = document.getElementById('checklist-expediente');
    let pills = requeridos.map(r => `<span class="chk-pill ${cargadosSet.has(r) ? 'chk-pill-ok' : 'chk-pill-miss'}">${cargadosSet.has(r) ? '✓' : '✕'} ${r}</span>`).join('');

    if (faltantes.length === 0) {
        box.className = 'checklist-box checklist-ok';
        box.innerHTML = `<b>✅ Expediente Completo:</b> ${pills}`;
    } else {
        box.className = 'checklist-box checklist-warn';
        box.innerHTML = `<b>⚠️ Recaudos del Expediente:</b> ${pills}`;
    }

    return {
        estatus: faltantes.length === 0 ? "COMPLETO" : `INCOMPLETO (Falta: ${faltantes.join(', ')})`,
        cargados: Array.from(cargadosSet).join(',')
    };
}

// ==========================================
// COMPLETAR EXPEDIENTE (SUBIR FALTANTES)
// ==========================================
function abrirModalCompletarDocs(idUnico) {
    const reg = DATA_SOLICITUDES.find(r => r.id === idUnico);
    if (!reg) return;
    REGISTRO_DOCS_ACTUAL = reg;
    ARCHIVOS_FALTANTES_TEMP = [];
    document.getElementById('docs_id_registro').value = reg.id;
    document.getElementById('docs_file_input').value = '';
    document.getElementById('lista-archivos-faltantes').innerHTML = '';
    document.getElementById('titulo-modal-docs').innerText = `📎 Expediente: ${reg.comercio} (${reg.rif})`;

    const req = obtenerDocsRequeridos(reg.rif, Boolean(reg.const_tomo || reg.const_numero));
    const yaCargados = new Set(String(reg.docs_cargados || "").split(',').map(s => s.trim().toUpperCase()).filter(Boolean));
    const pills = req.map(r => `<span class="chk-pill ${yaCargados.has(r) ? 'chk-pill-ok' : 'chk-pill-miss'}">${yaCargados.has(r) ? '✓' : '✕'} ${r}</span>`).join('');
    const infoBox = document.getElementById('info-estado-docs');
    infoBox.className = reg.estatus_expediente === 'COMPLETO' ? 'checklist-box checklist-ok' : 'checklist-box checklist-warn';
    infoBox.innerHTML = `<b>Estado Actual:</b> ${reg.estatus_expediente}<br><div style="margin-top:5px;">${pills}</div>`;

    document.getElementById('modal-completar-expediente').style.display = 'flex';
}

function prepararArchivosFaltantes(fileList) {
    Array.from(fileList).forEach(f => ARCHIVOS_FALTANTES_TEMP.push({ file: f, tipo: "" }));
    renderizarListaFaltantes();
}

function renderizarListaFaltantes() {
    const cont = document.getElementById('lista-archivos-faltantes');
    cont.innerHTML = '';
    ARCHIVOS_FALTANTES_TEMP.forEach((item, idx) => {
        const mb = (item.file.size / (1024 * 1024)).toFixed(1);
        const avisoOpt = item.file.size > LIMITE_OPTIMIZACION_BYTES ? ` <span style="color:#fd7e14; font-weight:bold;">(${mb} MB - se optimizará)</span>` : ` (${mb} MB)`;
        const div = document.createElement('div');
        div.style.cssText = 'display:flex; gap:8px; align-items:center; margin-bottom:6px; background:#f8f9fa; padding:6px 10px; border-radius:5px; border:1px solid #dee2e6;';
        div.innerHTML = `
            <span style="flex:2; font-size:0.82rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">📄 ${item.file.name}${avisoOpt}</span>
            <select onchange="ARCHIVOS_FALTANTES_TEMP[${idx}].tipo = this.value" style="flex:1; padding:5px; border-radius:4px; border:1px solid #0d6efd;">
                <option value="">¿Tipo?</option>
                <option value="RIF">RIF</option>
                <option value="CEDULA">Cédula Identidad</option>
                <option value="BANCO">Cert. Bancaria</option>
                <option value="CONTRATO">Contrato Físico</option>
                <option value="PLANILLA">Planilla</option>
                <option value="CONSTITUTIVO">Doc. Constitutivo</option>
                <option value="CORREO">Correo</option>
                <option value="OTRO">Otro</option>
            </select>
            <button type="button" onclick="ARCHIVOS_FALTANTES_TEMP.splice(${idx},1); renderizarListaFaltantes();" style="background:#dc3545; color:#fff; border:none; border-radius:4px; padding:4px 8px; cursor:pointer;">✕</button>
        `;
        cont.appendChild(div);
    });
}

async function subirArchivosFaltantes() {
    if (ARCHIVOS_FALTANTES_TEMP.length === 0) return alert("Selecciona al menos un archivo para subir.");
    if (ARCHIVOS_FALTANTES_TEMP.some(i => !i.tipo)) return alert("Selecciona el tipo de documento para cada archivo.");

    const btn = document.getElementById('btn-subir-faltantes');
    btn.innerText = "⏳ Optimizando y subiendo..."; btn.disabled = true;

    try {
        const archivosBase64 = [];
        for (const item of ARCHIVOS_FALTANTES_TEMP) {
            const archivoFinal = await optimizarArchivoSiPesado(item.file);
            const b64 = await new Promise((res, rej) => {
                const r = new FileReader();
                r.onload = () => res(r.result.split(',')[1]);
                r.onerror = rej;
                r.readAsDataURL(archivoFinal);
            });
            archivosBase64.push({ nombre: archivoFinal.name, mimeType: archivoFinal.type, tipo: item.tipo, base64: b64 });
        }

        const yaCargados = new Set(String(REGISTRO_DOCS_ACTUAL.docs_cargados || "").split(',').map(s => s.trim().toUpperCase()).filter(Boolean));
        ARCHIVOS_FALTANTES_TEMP.forEach(item => yaCargados.add(item.tipo));

        const req = obtenerDocsRequeridos(REGISTRO_DOCS_ACTUAL.rif, Boolean(REGISTRO_DOCS_ACTUAL.const_tomo || REGISTRO_DOCS_ACTUAL.const_numero));
        const faltantes = req.filter(r => !yaCargados.has(r));
        const nuevoEstatus = faltantes.length === 0 ? "COMPLETO" : `INCOMPLETO (Falta: ${faltantes.join(', ')})`;

        const payload = {
            accion: "subir_faltantes",
            usuario_actual: SESSION.usuario,
            rol_actual: SESSION.rol,
            origen: document.getElementById('filtro-origen').value,
            id_registro: document.getElementById('docs_id_registro').value,
            archivos: archivosBase64,
            estatus_expediente: nuevoEstatus,
            docs_cargados: Array.from(yaCargados).join(',')
        };

        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") {
            alert(`✅ Documentos subidos con éxito.\nEstado del expediente: ${nuevoEstatus}`);
            document.getElementById('modal-completar-expediente').style.display = 'none';
            cargarSolicitudes();
        } else { alert("Error: " + data.mensaje); }
    } catch (e) { alert("Error de conexión al subir archivos."); }
    btn.innerText = "⬆️ Subir a Drive y Actualizar"; btn.disabled = false;
}

// ==========================================
// CORREO TESORERÍA Y MARCAR CPOS
// ==========================================
function abrirModalCorreoPago(idUnico) {
    const reg = DATA_SOLICITUDES.find(r => r.id === idUnico);
    if (!reg) return;
    document.getElementById('cpos_id_registro').value = reg.id;

    const origen = (reg.origen_venta || 'DIRECTO').toUpperCase();
    const tipoVenta = (reg.tipo_venta || 'PROCESO REGULAR').toUpperCase();
    const bancoSol = (reg.banco || '').toUpperCase();
    const hoy = new Date();
    const fechaRep = `${String(hoy.getDate()).padStart(2,'0')}/${String(hoy.getMonth()+1).padStart(2,'0')}/${hoy.getFullYear()}`;

    const asunto = `PAGO ${origen} - ${tipoVenta} / BANCO ${bancoSol} / ${reg.rif} ${reg.comercio}`;
    let cuerpo = `Estimados,\n\nSe reporta carga en CPOS y pago correspondiente a la siguiente solicitud:\n\n`;
    cuerpo += `--- DATOS DE LA SOLICITUD ---\n`;
    cuerpo += `Fecha de Reporte: ${fechaRep}\n`;
    cuerpo += `Enviado por: ${SESSION.usuario.toUpperCase()}\n`;
    cuerpo += `Comercio / Razón Social: ${reg.comercio}\n`;
    cuerpo += `RIF: ${reg.rif}\n`;
    cuerpo += `Banco de la Solicitud: ${reg.banco}\n`;
    cuerpo += `Serial Asignado: ${reg.serial}\n`;
    cuerpo += `Tipo de Venta: ${tipoVenta}\n\n`;
    cuerpo += `--- DATOS DEL PAGO ---\n`;
    cuerpo += `Moneda: ${reg.cobro_moneda || 'No especificado'}\n`;
    cuerpo += `Fecha Valor: ${reg.cobro_fecha || 'No especificada'}\n`;
    cuerpo += `Monto: ${formatearMontoVE(reg.cobro_monto)}\n`;
    cuerpo += `Banco Receptor: ${reg.cobro_banco || 'No especificado'}\n`;
    cuerpo += `Tipo de Cobro: ${reg.cobro_tipo || 'No especificado'}\n`;
    cuerpo += `Referencia / Ordenante: ${reg.cobro_referencia || 'No especificada'}\n\n`;
    cuerpo += `Saludos,\n${SESSION.usuario.toUpperCase()}`;

    document.getElementById('correo_asunto').value = asunto;
    document.getElementById('correo_cuerpo').value = cuerpo;
    document.getElementById('modal-correo-pago').style.display = 'flex';
}

async function marcarCposYCopiarCorreo() {
    const idReg = document.getElementById('cpos_id_registro').value;
    const reg = DATA_SOLICITUDES.find(r => r.id === idReg);
    const btn = document.getElementById('btn-marcar-cpos-copiar');
    btn.innerText = "⏳ Actualizando..."; btn.disabled = true;

    try {
        await navigator.clipboard.writeText(document.getElementById('correo_cuerpo').value);
        const payload = {
            accion: "marcar_cpos",
            origen: document.getElementById('filtro-origen').value,
            id_registro: idReg,
            serial: reg ? reg.serial : "",
            comercio: reg ? reg.comercio : "",
            usuario_actual: SESSION.usuario,
            rol_actual: SESSION.rol
        };
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") {
            alert('✅ Estatus CPOS marcado como "CARGADO EN CPOS" y cuerpo del correo copiado al portapapeles.');
            document.getElementById('modal-correo-pago').style.display = 'none';
            cargarSolicitudes();
        } else { alert("Error: " + data.mensaje); }
    } catch (e) { alert("Error de conexión."); }
    btn.innerText = '✔️ Marcar "CARGADO EN CPOS" y Copiar Correo'; btn.disabled = false;
}

// ==========================================
// MIS SOLICITUDES (CONSULTA, FILTROS Y EDICIÓN)
// ==========================================
function armarTextoCPOS(d) {
    const rifLimpio = (d.rif || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    const tipoPersona = (rifLimpio.startsWith('V') || rifLimpio.startsWith('E')) ? 'NATURAL' : 'JURÍDICA';
    const prefijoRif = rifLimpio.charAt(0), numeroRif = rifLimpio.substring(1);
    let txtConst = "";
    if (d.const_circ || d.const_fecha || d.const_tomo || d.const_numero || d.const_expediente) {
        txtConst = `Documento Constitutivo: ${d.const_circ || ''} | Fecha: ${d.const_fecha || ''} | Tomo: ${d.const_tomo || ''} | Nro: ${d.const_numero || ''} | Exp: ${d.const_expediente || ''}\n`;
    }
    let textoCrm = `--- INFORMACIÓN DE COMERCIO (${tipoPersona}) ---\nTipo Persona: ${tipoPersona === 'NATURAL' ? 'Natural' : 'Jurídica'}\nTipo: ${prefijoRif} | Nro. Documento RIF: ${numeroRif}\n`;
    if (tipoPersona === 'NATURAL') textoCrm += `Cédula de Contacto: ${d.contacto_cedula}\nNombres y Apellidos / Firma: ${d.comercio}\nContacto: ${d.contacto_nombre}\n`;
    else textoCrm += `Razón Social: ${d.comercio}\nRazón Comercial: ${d.comercio}\nRepresentante / Contacto: ${d.contacto_nombre} (C.I: ${d.contacto_cedula})\n`;
    textoCrm += `Correo: ${d.correo}\nTeléfono: ${d.telefono}\nContribuyente Especial: ${d.contribuyente}\nActividad Comercial: ${d.actividad}\nDirección: ${d.direccion}\n` + txtConst + `------------------------------------------\nAfiliado: ${d.afiliado} | Banco: ${d.banco} | Cuenta: ${d.cuenta} | POS: ${d.modelo}\nSerial: ${d.serial}`;
    if (d.cobro_monto || d.cobro_referencia || d.cobro_banco) {
        textoCrm += `\n--- DATOS DEL COBRO ---\nMoneda: ${d.cobro_moneda || ''} | Tipo: ${d.cobro_tipo || ''} | Fecha Valor: ${d.cobro_fecha || ''}\nBanco: ${d.cobro_banco || ''} | Monto: ${formatearMontoVE(d.cobro_monto)} | Ref/Ordenante: ${d.cobro_referencia || ''}`;
    }
    return textoCrm;
}

function copiarDatosCPOSDesdeCarga() {
    const afiliados = [...new Set(Array.from(document.querySelectorAll('.afiliado-input')).map(i => i.value.trim()).filter(Boolean))].join(', ');
    const seriales = Array.from(document.querySelectorAll('.serial-input')).map(i => i.value.trim()).filter(Boolean).join(', ');
    const textoCrm = armarTextoCPOS({
        rif: document.getElementById('rif').value, comercio: document.getElementById('comercio').value,
        contacto_cedula: document.getElementById('contacto_cedula').value, contacto_nombre: document.getElementById('contacto_nombre').value,
        correo: document.getElementById('correo').value, telefono: document.getElementById('telefono').value,
        contribuyente: document.getElementById('contribuyente').value, actividad: document.getElementById('actividad').value,
        direccion: document.getElementById('direccion').value, afiliado: afiliados,
        banco: document.getElementById('banco').value, cuenta: document.getElementById('cuenta').value,
        modelo: document.getElementById('modelo').value, serial: seriales,
        const_circ: document.getElementById('const_circ').value, const_fecha: document.getElementById('const_fecha').value,
        const_tomo: document.getElementById('const_tomo').value, const_numero: document.getElementById('const_numero').value,
        const_expediente: document.getElementById('const_expediente').value,
        cobro_moneda: document.getElementById('cobro_moneda').value, cobro_tipo: document.getElementById('cobro_tipo').value,
        cobro_fecha: document.getElementById('cobro_fecha').value, cobro_banco: document.getElementById('cobro_banco').value,
        cobro_monto: document.getElementById('cobro_monto').value, cobro_referencia: document.getElementById('cobro_referencia').value
    });
    navigator.clipboard.writeText(textoCrm).then(() => {
        const btn = document.getElementById('btn-copiar-cpos-carga'), orig = btn.innerHTML;
        btn.innerHTML = "✅ ¡Copiado!"; setTimeout(() => { btn.innerHTML = orig; }, 2000);
    });
}

async function cargarSolicitudes() {
    const tbody = document.getElementById('tbody-solicitudes'), origen = document.getElementById('filtro-origen').value;
    tbody.innerHTML = `<tr><td colspan="14" style="text-align:center;">Cargando ${origen}... ⏳</td></tr>`;
    const isMaestro = ["maestro", "admin", "administrador", "supervisor"].includes(SESSION.rol);
    document.getElementById('th-checkbox').style.display = isMaestro ? 'table-cell' : 'none';
    document.getElementById('btn-validar-masivo').style.display = isMaestro ? 'inline-block' : 'none';
    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({
                accion: "leer",
                origen,
                usuario_actual: SESSION.usuario,
                rol: SESSION.rol,
                entidad: SESSION.entidad
            })
        });
        const data = await response.json();
        if (data.status === "exito") {
            DATA_SOLICITUDES = data.datos.reverse();
            const usuariosSet = [...new Set(DATA_SOLICITUDES.map(item => item.usuario))];
            const selUsu = document.getElementById('filtro-usuario');
            selUsu.style.display = (SESSION.rol === 'externo') ? 'none' : 'inline-block';
            selUsu.innerHTML = '<option value="">Todos los Usuarios</option>';
            usuariosSet.forEach(u => selUsu.innerHTML += `<option value="${u}">${u}</option>`);
            aplicarFiltros();
        } else tbody.innerHTML = `<tr><td colspan="14" style="text-align:center; color:red;">${data.mensaje}</td></tr>`;
    } catch (e) { tbody.innerHTML = '<tr><td colspan="14" style="text-align:center; color:red;">Error de conexión.</td></tr>'; }
}

function aplicarFiltros() {
    const txt = document.getElementById('filtro-buscar').value.toLowerCase(), est = document.getElementById('filtro-estatus').value;
    const expF = document.getElementById('filtro-expediente').value;
    const bnc = document.getElementById('filtro-banco').value, usu = document.getElementById('filtro-usuario').value, fch = document.getElementById('filtro-fecha').value;
    DATOS_FILTRADOS = DATA_SOLICITUDES.filter(reg => {
        let matchTxt = !txt || String(reg.comercio).toLowerCase().includes(txt) || String(reg.rif).toLowerCase().includes(txt) || String(reg.serial).toLowerCase().includes(txt) || String(reg.afiliado).toLowerCase().includes(txt) || String(reg.terminal || '').toLowerCase().includes(txt) || String(reg.tipo_solicitud).toLowerCase().includes(txt) || String(reg.zona || '').toLowerCase().includes(txt);
        let matchFch = true;
        if (fch) { const [y, m, d] = fch.split('-'); matchFch = reg.fecha.split(' ')[0] === `${d}/${m}/${y}`; }
        let matchExp = true;
        if (expF === "COMPLETO") matchExp = String(reg.estatus_expediente).toUpperCase() === "COMPLETO";
        if (expF === "INCOMPLETO") matchExp = String(reg.estatus_expediente).toUpperCase().startsWith("INCOMPLETO");

        let matchEst = true;
        const estP = String(reg.estatus_param || "").toUpperCase();
        if (est === "CARGADO") matchEst = reg.estatus === "CARGADO";
        else if (est === "VALIDADO") matchEst = (reg.estatus === "VALIDADO" && !estP);
        else if (est === "EN_TRANSITO") matchEst = (estP === "ENVIADO A PLATCO" || estP === "ENVIADO A CCR");
        else if (est === "PROCESADO") matchEst = (estP === "PROCESADO");
        else if (est === "RECHAZADO") matchEst = estP.includes("RECHAZADO");
        else if (est === "CARGADO EN CPOS") matchEst = reg.estatus_cpos === "CARGADO EN CPOS";
        else if (est === "SIN_CPOS") matchEst = reg.estatus_cpos !== "CARGADO EN CPOS";

        return matchTxt && matchEst && matchExp && (!bnc || String(reg.banco).toUpperCase().includes(bnc)) && (!usu || reg.usuario === usu) && matchFch;
    });
    PAGINA_ACTUAL = 1; renderizarTabla();
}

function toggleMenuAcciones(btn, event) {
    event.stopPropagation();
    const menu = btn.nextElementSibling;
    const estabaAbierto = menu.classList.contains('open');
    document.querySelectorAll('.acciones-menu.open').forEach(m => m.classList.remove('open'));
    if (!estabaAbierto) menu.classList.add('open');
}

document.addEventListener('click', () => {
    document.querySelectorAll('.acciones-menu.open').forEach(m => m.classList.remove('open'));
});

function renderizarTabla() {
    const tbody = document.getElementById('tbody-solicitudes');
    tbody.innerHTML = '';
    const esDesinst = (document.getElementById('filtro-origen').value === "DESINSTALACIONES");

    if (DATOS_FILTRADOS.length === 0) {
        tbody.innerHTML = '<tr><td colspan="14" style="text-align:center;">No se encontraron resultados.</td></tr>';
        document.getElementById('paginacion-info').innerText = `Página 1 de 1`;
        document.getElementById('btn-prev-page').disabled = true;
        document.getElementById('btn-next-page').disabled = true;
        return;
    }

    const totalPaginas = Math.ceil(DATOS_FILTRADOS.length / ITEMS_POR_PAGINA);
    document.getElementById('paginacion-info').innerText = `Página ${PAGINA_ACTUAL} de ${totalPaginas} (${DATOS_FILTRADOS.length} registros)`;
    const paginaDatos = DATOS_FILTRADOS.slice((PAGINA_ACTUAL - 1) * ITEMS_POR_PAGINA, PAGINA_ACTUAL * ITEMS_POR_PAGINA);
    const isMaestro = ["maestro", "admin", "administrador", "supervisor"].includes(SESSION.rol);

    paginaDatos.forEach(reg => {
        const esValidado = (reg.estatus === "VALIDADO");
        const esCpos = (reg.estatus_cpos === "CARGADO EN CPOS");
        const esPropia = String(reg.usuario || '').trim().toLowerCase() === SESSION.usuario.toLowerCase();
        const puedeGestionar = isMaestro || esPropia;

        const tr = document.createElement('tr');
        if (String(reg.afiliado).toUpperCase() === "PENDIENTE") tr.className = "fila-pendiente";

        let checkTd = isMaestro ? `<td><input type="checkbox" class="chk-solicitud" value="${reg.id}" ${esValidado ? 'disabled' : ''}></td>` : '';

        const estP = String(reg.estatus_param || "").toUpperCase();
        const errsParam = Array.isArray(reg.errores_param) ? reg.errores_param : [];
        const obsParam = String(reg.observacion_param || "").trim();

        let estatusBadge = '';
        if (estP === "PROCESADO") {
            estatusBadge = '<span style="color:#00bb31; font-weight:700;">✅ PROCESADO</span>';
        } else if (estP === "ENVIADO A PLATCO" || estP === "ENVIADO A CCR") {
            const labelTrans = estP === "ENVIADO A PLATCO" ? "EN TRÁNSITO (PLATCO)" : "EN TRÁNSITO (CCR)";
            estatusBadge = `<span style="color:#005eb8; font-weight:700; font-size:0.76rem;">🚚 ${labelTrans}</span>`;
        } else if (estP.includes("RECHAZADO")) {
            estatusBadge = `<span style="color:#dc2626; font-weight:700; font-size:0.76rem;">❌ ${estP}</span>`;
            if (obsParam) {
                estatusBadge += `<div style="font-size:0.7rem; color:#991b1b; background:#fef2f2; border:1px solid #fecaca; border-radius:4px; padding:2px 5px; margin-top:3px; max-width:190px; line-height:1.25;"><b>Motivo:</b> ${obsParam}</div>`;
            }
        } else if (esValidado) {
            estatusBadge = '<span style="color:#00bb31; font-weight:700;">VALIDADO</span>';
            if (errsParam.length > 0) {
                estatusBadge += `<div style="font-size:0.7rem; color:#991b1b; background:#fef2f2; border:1px solid #fecaca; border-radius:4px; padding:2px 5px; margin-top:3px; max-width:190px; line-height:1.25;" title="${errsParam.join(' | ')}"><b>⚠️ Error Parámetros:</b><br>${errsParam.join('<br>')}</div>`;
            }
        } else {
            estatusBadge = `<span style="color:#d97706; font-weight:700;">${reg.estatus}</span>`;
        }

        if (!esDesinst && esCpos) {
            estatusBadge += `<br><span style="display:inline-block; margin-top:2px; background:#e0f2fe; color:#0369a1; padding:1px 6px; border-radius:10px; font-size:0.7rem; font-weight:700;">CPOS ✓</span>`;
        }

        let expHtml = '<span style="color:#6c757d; font-size:0.75rem;">N/A</span>';
        if (!esDesinst) {
            const estExp = String(reg.estatus_expediente || "");
            if (estExp === "COMPLETO") expHtml = `<span class="badge-exp-ok">✅ Completo</span>`;
            else if (estExp.startsWith("INCOMPLETO")) expHtml = `<span class="badge-exp-warn" title="${estExp}">⚠️ Incompleto</span>`;
            else expHtml = `<span style="color:#6c757d; font-size:0.75rem;">${estExp || 'Sin verif.'}</span>`;
        }

        let opcionesMenu = '';
        if (!esDesinst && puedeGestionar) {
            opcionesMenu += `<button type="button" onclick="abrirModalCorreoPago('${reg.id}')">📧 Reportar CPOS / Pago</button>`;
            opcionesMenu += `<button type="button" onclick="abrirModalCompletarDocs('${reg.id}')">📎 Documentos / Faltantes</button>`;
        }
        if (esValidado || !puedeGestionar) {
            opcionesMenu += `<button type="button" onclick="verDetalleYEditar('${reg.id}')">👁️ Ver Detalle</button>`;
        } else {
            opcionesMenu += `<button type="button" onclick="verDetalleYEditar('${reg.id}')">✏️ Editar Solicitud</button>`;
        }
        if (isMaestro && esValidado) {
            opcionesMenu += `<button type="button" onclick="quitarValidacion('${reg.id}')" style="color:#fe5000; font-weight:600;">🔓 Quitar Validación</button>`;
        }
        if (puedeGestionar && !esValidado) {
            opcionesMenu += `<button type="button" class="accion-eliminar" onclick="eliminarRegistro('${reg.id}')">🗑️ Eliminar</button>`;
        }

        const menuAcciones = `
            <div class="acciones-dropdown">
                <button type="button" class="btn-acciones-toggle" onclick="toggleMenuAcciones(this, event)">Acciones ▾</button>
                <div class="acciones-menu">${opcionesMenu}</div>
            </div>`;

        const ultModHtml = reg.ultima_actualizacion
            ? `<span style="color:#005eb8; font-weight:500;">${reg.ultima_actualizacion}</span>`
            : '<span style="color:#94a3b8;">—</span>';

        tr.innerHTML = `${checkTd}<td>${reg.fecha}</td><td style="font-size:0.78rem;">${ultModHtml}</td><td>${reg.usuario}</td><td style="font-size:0.76rem; font-weight:bold; color:#005eb8;">${reg.tipo_solicitud}</td><td>${reg.comercio}</td><td>${reg.rif}</td><td style="font-weight:bold;">${reg.afiliado}</td><td>${reg.terminal || '<span style="color:#94a3b8;">—</span>'}</td><td>${reg.serial}</td><td>${reg.banco}</td><td>${expHtml}</td><td>${estatusBadge}</td><td class="acciones-col">${menuAcciones}</td>`;
        tbody.appendChild(tr);
    });

    document.getElementById('btn-prev-page').disabled = (PAGINA_ACTUAL === 1);
    document.getElementById('btn-next-page').disabled = (PAGINA_ACTUAL === totalPaginas);
}

function cambiarPagina(delta) { PAGINA_ACTUAL += delta; renderizarTabla(); }
function toggleAll(source) { document.querySelectorAll('.chk-solicitud:not(:disabled)').forEach(c => c.checked = source.checked); }

async function validarSeleccionadas() {
    const ids = Array.from(document.querySelectorAll('.chk-solicitud:checked:not(:disabled)')).map(chk => chk.value);
    if (ids.length === 0) return alert("Selecciona al menos una solicitud.");

    const incompletas = ids.map(id => DATA_SOLICITUDES.find(r => r.id === id)).filter(r => r && String(r.estatus_expediente || "").toUpperCase().startsWith("INCOMPLETO"));
    if (incompletas.length > 0) {
        const detalle = incompletas.map(r => `- ${r.comercio} (${r.estatus_expediente})`).slice(0, 5).join('\n');
        if (!confirm(`⚠️ ADVERTENCIA: Hay ${incompletas.length} solicitud(es) con EXPEDIENTE INCOMPLETO:\n\n${detalle}\n\n¿Deseas validarlas de todas formas?`)) return;
    } else {
        if (!confirm(`¿Validar ${ids.length} solicitud(es)?`)) return;
    }

    const origen = document.getElementById('filtro-origen').value, btn = document.getElementById('btn-validar-masivo');
    btn.innerText = "⏳ Validando..."; btn.disabled = true;
    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: "validar", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol, origen, ids }) });
        const data = await response.json();
        if (data.status === "exito") { alert("✅ Solicitudes validadas."); cargarSolicitudes(); } else alert("Error: " + data.mensaje);
    } catch (e) { alert("Fallo de conexión."); } finally { btn.innerText = "✔️ Validar Seleccionadas"; btn.disabled = false; }
}

async function quitarValidacion(idUnico) {
    if (!confirm("¿Quitar la validación de esta solicitud?\n\nEsto permitirá que el operador pueda modificarla nuevamente.")) return;
    const origen = document.getElementById('filtro-origen').value;
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ accion: "quitar_validacion", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol, origen, id_registro: idUnico })
        });
        const data = await res.json();
        if (data.status === "exito") {
            alert("🔓 Validación removida. La solicitud vuelve a estar editable.");
            cargarSolicitudes();
        } else alert("Error: " + data.mensaje);
    } catch (e) { alert("Fallo de conexión."); }
}

function verDetalleYEditar(idUnico) {
    const reg = DATA_SOLICITUDES.find(r => r.id === idUnico); if (!reg) return;
    const origen = document.getElementById('filtro-origen').value, esDesinst = (origen === "DESINSTALACIONES"), esValidado = (reg.estatus === 'VALIDADO');
    const isMaestro = ["maestro", "admin", "administrador", "supervisor"].includes(SESSION.rol);
    const esPropia = String(reg.usuario || '').trim().toLowerCase() === SESSION.usuario.toLowerCase();
    const soloLectura = esValidado || (!isMaestro && !esPropia);

    poblarDatosComercialesCarga();

    document.getElementById('modal-titulo').innerText = soloLectura ? "👁️ Detalle de Solicitud (Solo Lectura)" : "📝 Editar Solicitud";
    ['id','comercio','rif','afiliado','terminal','banco','cuenta','modelo','comunicacion','operadora','contacto_nombre','contacto_cedula','telefono','correo','actividad','contribuyente','direccion'].forEach(k => { document.getElementById('edit_' + k).value = reg[k] || ''; });
    document.getElementById('edit_serial').value = reg.serial !== 'undefined' ? reg.serial : '';
    document.getElementById('edit_const_tomo').value = reg.const_tomo || '';
    document.getElementById('edit_const_numero').value = reg.const_numero || '';
    document.getElementById('edit_const_expediente').value = reg.const_expediente || '';

    // Datos comerciales (Fase 3)
    const elEditZona = document.getElementById('edit_zona');
    if (elEditZona) elEditZona.value = reg.zona || '';
    const elEditCanal = document.getElementById('edit_canal_comercial');
    if (elEditCanal) elEditCanal.value = reg.canal_comercial || '';
    const elEditCoop = document.getElementById('edit_cooperador');
    if (elEditCoop) elEditCoop.value = reg.cooperador || '';
    const elEditVend = document.getElementById('edit_vendedor_externo');
    if (elEditVend) elEditVend.value = reg.vendedor_externo || '';
    const elEditEj = document.getElementById('edit_ejecutivo_banco');
    if (elEditEj) elEditEj.value = reg.ejecutivo_banco || '';

    document.getElementById('edit_cobro_moneda').value = reg.cobro_moneda || 'Bolívares';
    actualizarBancosCobroEdit(true);
    document.getElementById('edit_cobro_tipo').value = reg.cobro_tipo || '';
    let fCobro = String(reg.cobro_fecha || '').trim();
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(fCobro)) { const [dd, mm, yy] = fCobro.split('/'); fCobro = `${yy}-${mm}-${dd}`; }
    document.getElementById('edit_cobro_fecha').value = fCobro;
    document.getElementById('edit_cobro_banco').value = reg.cobro_banco || '';
    document.getElementById('edit_cobro_monto').value = reg.cobro_monto || '';
    document.getElementById('edit_cobro_referencia').value = reg.cobro_referencia || '';

    const boxTL = document.getElementById('box-timeline-solicitud');
    if (boxTL) {
        const estP = String(reg.estatus_param || "").toUpperCase();
        const estadoFinal = estP || reg.estatus || 'CARGADO';
        const cposTxt = esDesinst ? '' : ` &nbsp;|&nbsp; CPOS: <b>${reg.fecha_cpos || 'Pendiente'}</b>`;
        const osTxt = reg.orden_servicio ? ` &nbsp;|&nbsp; OS: <b>${reg.orden_servicio}</b>` : '';
        let alertaParamHtml = '';
        if (estP.includes("RECHAZADO") && reg.observacion_param) {
            alertaParamHtml = `<div style="margin-top:6px; padding:6px 10px; background:#fef2f2; border:1px solid #fecaca; border-radius:4px; color:#991b1b;"><b>❌ Motivo de Rechazo:</b> ${reg.observacion_param}</div>`;
        } else if (esValidado && !estP && Array.isArray(reg.errores_param) && reg.errores_param.length > 0) {
            alertaParamHtml = `<div style="margin-top:6px; padding:6px 10px; background:#fef2f2; border:1px solid #fecaca; border-radius:4px; color:#991b1b;"><b>⚠️ Bloqueado en Parámetros (requiere corrección):</b> ${reg.errores_param.join(' | ')}</div>`;
        }
        boxTL.innerHTML = `<b>⏱️ Línea de Tiempo (${estadoFinal}):</b> &nbsp; Creación: <b>${reg.fecha || '—'}</b> &nbsp;|&nbsp; Validado: <b>${reg.fecha_validado || 'Pendiente'}</b>${cposTxt} &nbsp;|&nbsp; Envío Parámetros: <b>${reg.fecha_envio_param || 'Pendiente'}</b> &nbsp;|&nbsp; Procesado: <b>${reg.fecha_procesado_param || 'Pendiente'}</b>${osTxt} &nbsp;|&nbsp; Últ. Act.: <b>${reg.ultima_actualizacion || reg.fecha || '—'}</b>${alertaParamHtml}`;
        boxTL.style.display = 'block';
    }

    const boxDes = document.getElementById('box-info-desinstalacion');
    if (esDesinst) {
        boxDes.innerHTML = `<b>ID Trámite:</b> ${reg.id} &nbsp;|&nbsp; <b>Procesadora:</b> ${reg.procesadora || 'N/A'} &nbsp;|&nbsp; <b>Terminal:</b> ${reg.terminal || 'N/A'}<br><b>Motivo:</b> ${reg.motivo || 'N/A'}<br><b>Observaciones:</b> ${reg.observaciones || 'Ninguna'}`;
        boxDes.style.display = 'block';
        document.getElementById('edit_cuenta').required = false; document.getElementById('edit_rif').required = false;
    } else {
        boxDes.style.display = 'none';
        document.getElementById('edit_cuenta').required = true; document.getElementById('edit_rif').required = true;
    }

    const btnDrive = document.getElementById('btn-abrir-drive-edit');
    if (reg.folderUrl && reg.folderUrl.startsWith("http")) { btnDrive.href = reg.folderUrl; btnDrive.style.display = 'block'; } else btnDrive.style.display = 'none';
    document.querySelectorAll('#form-edicion input, #form-edicion select, #form-edicion textarea').forEach(input => input.disabled = soloLectura);
    document.getElementById('btn-guardar-edicion').style.display = soloLectura ? 'none' : 'inline-block';
    document.getElementById('modal-edicion').style.display = 'flex';
}

function copiarDatosCPOS() {
    const reg = DATA_SOLICITUDES.find(r => r.id === document.getElementById('edit_id').value);
    const textoCrm = armarTextoCPOS({
        rif: document.getElementById('edit_rif').value, comercio: document.getElementById('edit_comercio').value,
        contacto_cedula: document.getElementById('edit_contacto_cedula').value, contacto_nombre: document.getElementById('edit_contacto_nombre').value,
        correo: document.getElementById('edit_correo').value, telefono: document.getElementById('edit_telefono').value,
        contribuyente: document.getElementById('edit_contribuyente').value, actividad: document.getElementById('edit_actividad').value,
        direccion: document.getElementById('edit_direccion').value, afiliado: document.getElementById('edit_afiliado').value,
        banco: document.getElementById('edit_banco').value, cuenta: document.getElementById('edit_cuenta').value,
        modelo: document.getElementById('edit_modelo').value, serial: document.getElementById('edit_serial').value,
        const_circ: reg ? (reg.const_circ || '') : '', const_fecha: reg ? (reg.const_fecha || '') : '',
        const_tomo: document.getElementById('edit_const_tomo').value.trim(), const_numero: document.getElementById('edit_const_numero').value.trim(),
        const_expediente: document.getElementById('edit_const_expediente').value.trim(),
        cobro_moneda: document.getElementById('edit_cobro_moneda').value,
        cobro_tipo: document.getElementById('edit_cobro_tipo').value,
        cobro_fecha: document.getElementById('edit_cobro_fecha').value,
        cobro_banco: document.getElementById('edit_cobro_banco').value,
        cobro_monto: document.getElementById('edit_cobro_monto').value,
        cobro_referencia: document.getElementById('edit_cobro_referencia').value
    });
    navigator.clipboard.writeText(textoCrm).then(() => { const btn = document.getElementById('btn-copiar-cpos'), orig = btn.innerHTML; btn.innerHTML = "✅ ¡Copiado!"; setTimeout(() => { btn.innerHTML = orig; }, 2000); });
}

async function eliminarRegistro(idUnico) {
    if (!confirm("¿ELIMINAR esta solicitud?")) return;
    const origen = document.getElementById('filtro-origen').value;
    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: "eliminar", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol, origen, id_registro: idUnico }) });
        const data = await response.json();
        if (data.status === "exito") { alert("Eliminado."); cargarSolicitudes(); } else alert("Error: " + data.mensaje);
    } catch (e) { alert("Fallo de conexión."); }
}

document.getElementById('form-edicion').addEventListener('submit', async (e) => {
    e.preventDefault();
    const origen = document.getElementById('filtro-origen').value, btn = document.getElementById('btn-guardar-edicion');
    btn.innerText = "Guardando..."; btn.disabled = true;
    const payload = {
        accion: "actualizar", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol, origen, id_registro: document.getElementById('edit_id').value,
        comercio: document.getElementById('edit_comercio').value, rif: document.getElementById('edit_rif').value,
        afiliado: document.getElementById('edit_afiliado').value, terminal: document.getElementById('edit_terminal').value.trim(),
        serial: document.getElementById('edit_serial').value,
        banco: document.getElementById('edit_banco').value, cuenta: document.getElementById('edit_cuenta').value,
        modelo: document.getElementById('edit_modelo').value, comunicacion: document.getElementById('edit_comunicacion').value,
        operadora: document.getElementById('edit_operadora').value, contacto_nombre: document.getElementById('edit_contacto_nombre').value,
        contacto_cedula: document.getElementById('edit_contacto_cedula').value, telefono: document.getElementById('edit_telefono').value,
        correo: document.getElementById('edit_correo').value, actividad: document.getElementById('edit_actividad').value,
        contribuyente: document.getElementById('edit_contribuyente').value, direccion: document.getElementById('edit_direccion').value,
        const_tomo: document.getElementById('edit_const_tomo').value, const_numero: document.getElementById('edit_const_numero').value,
        const_expediente: document.getElementById('edit_const_expediente').value,
        zona: document.getElementById('edit_zona')?.value || '',
        canal_comercial: document.getElementById('edit_canal_comercial')?.value || '',
        cooperador: document.getElementById('edit_cooperador')?.value || '',
        vendedor_externo: document.getElementById('edit_vendedor_externo')?.value.trim().toUpperCase() || '',
        ejecutivo_banco: document.getElementById('edit_ejecutivo_banco')?.value.trim().toUpperCase() || '',
        cobro_moneda: document.getElementById('edit_cobro_moneda').value,
        cobro_tipo: document.getElementById('edit_cobro_tipo').value,
        cobro_fecha: document.getElementById('edit_cobro_fecha').value,
        cobro_banco: document.getElementById('edit_cobro_banco').value.trim(),
        cobro_monto: document.getElementById('edit_cobro_monto').value.trim(),
        cobro_referencia: document.getElementById('edit_cobro_referencia').value.trim()
    };
    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await response.json();
        if (data.status === "exito") { document.getElementById('modal-edicion').style.display = 'none'; cargarSolicitudes(); } else alert("Error: " + data.mensaje);
    } catch (err) { alert("Error de conexión."); }
    btn.innerText = "💾 Guardar Cambios"; btn.disabled = false;
});

// ==========================================
// VISTA DE CARGA (OCR, VISOR CANVAS Y GUARDADO)
// ==========================================
const zonaArrastre = document.getElementById('zona-arrastre'), overlay = document.getElementById('drop-zone-overlay'), fileInput = document.getElementById('file-input');
const previewContainer = document.getElementById('preview-container'), previewWrapper = document.getElementById('preview-wrapper'), canvasContainer = document.getElementById('canvas-container');
const canvas = document.getElementById('preview-canvas'), ctx = canvas.getContext('2d'), selectionBox = document.getElementById('selection-box'), zoomControls = document.getElementById('zoom-controls');
const galeria = document.getElementById('galeria'), form = document.getElementById('param-form'), btnProcesar = document.getElementById('btn-procesar'), ocrLoading = document.getElementById('ocr-loading');
const indicadorRecorte = document.getElementById('indicador-recorte'), campoObjetivo = document.getElementById('campo-objetivo');
let archivosMemoria = [], baseCanvasWidth = 0, baseCanvasHeight = 0, zoomActual = 1, isDrawing = false, startX, startY, activeInputId = null;

function actualizarVisibilidadConstitutivo() {
    const val = document.getElementById('rif').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const boxFP = document.getElementById('box-firma-personal'), chkFP = document.getElementById('chk-firma-personal'), secConst = document.getElementById('seccion-constitutivo');
    if (val.startsWith('J') || val.startsWith('G')) { boxFP.style.display = 'none'; chkFP.checked = false; secConst.style.display = 'block'; }
    else if (val.startsWith('V') || val.startsWith('E')) { boxFP.style.display = 'block'; secConst.style.display = chkFP.checked ? 'block' : 'none'; }
    else { boxFP.style.display = 'none'; chkFP.checked = false; secConst.style.display = 'none'; }
    evaluarChecklistCarga();
}
document.getElementById('rif').addEventListener('input', actualizarVisibilidadConstitutivo);
document.getElementById('chk-firma-personal').addEventListener('change', actualizarVisibilidadConstitutivo);
document.getElementById('comercio').addEventListener('input', (e) => {
    const valRif = document.getElementById('rif').value.toUpperCase();
    if ((valRif.startsWith('V') || valRif.startsWith('E')) && !document.getElementById('chk-firma-personal').checked) document.getElementById('contacto_nombre').value = e.target.value;
});

function agregarEquipo() {
    const container = document.getElementById('equipos-container');
    const afiliadoBase = document.getElementById('afiliado').value.trim(), ts = Date.now();
    const div = document.createElement('div'); div.className = 'form-row equipo-row'; div.style.marginBottom = '6px';
    div.innerHTML = `<input type="text" class="afiliado-input" id="afiliado_${ts}" value="${afiliadoBase}" placeholder="Nº Afiliado" required style="flex:1;"><input type="text" class="serial-input" id="serial_${ts}" placeholder="Serial POS" required style="flex:1.3;" onblur="verificarSerialEnInventario(this.value)"><button type="button" class="btn-secundario" onclick="this.parentElement.remove()" style="flex:none; width:45px; padding:8px;" title="Quitar fila">❌</button>`;
    container.appendChild(div); div.querySelectorAll('input').forEach(bindFocusEvent);
}

function bindFocusEvent(input) {
    input.addEventListener('focus', (e) => {
        activeInputId = e.target.id; let labelText = "";
        if (e.target.classList.contains('afiliado-input')) labelText = "Nº Afiliado";
        else if (e.target.classList.contains('serial-input')) labelText = "Serial POS";
        else if (e.target.parentElement.parentElement && e.target.parentElement.parentElement.previousElementSibling && e.target.parentElement.parentElement.previousElementSibling.tagName === 'LABEL') labelText = e.target.parentElement.parentElement.previousElementSibling.innerText;
        else if (e.target.parentElement.previousElementSibling && e.target.parentElement.previousElementSibling.tagName === 'LABEL') labelText = e.target.parentElement.previousElementSibling.innerText;
        else if (e.target.previousElementSibling) labelText = e.target.previousElementSibling.innerText;
        campoObjetivo.innerText = labelText; indicadorRecorte.style.display = 'block'; input.classList.remove('input-error');
    });
}
document.querySelectorAll('.form-group input, .form-group textarea').forEach(bindFocusEvent);

function limpiarFormularioCarga() {
    const tipoVentaActual = document.getElementById('tipo_venta').value;
    form.reset();
    document.getElementById('id_tramite_vinculado').value = "";
    document.getElementById('banner-tramite-vinculado').style.display = "none";
    document.getElementById('tipo_venta').value = tipoVentaActual;
    const hintZona = document.getElementById('zona-coop-hint');
    if (hintZona) hintZona.innerText = '';
    actualizarBancosCobro();
    document.getElementById('alerta-inventario-serial').style.display = 'none';
    document.getElementById('btn-extraer-pdf').style.display = 'none';
    const btnRotar = document.getElementById('btn-rotar-doc');
    if (btnRotar) btnRotar.style.display = 'none';
    document.querySelectorAll('.input-error').forEach(el => el.classList.remove('input-error'));
    archivosMemoria.forEach(a => URL.revokeObjectURL(a.url)); archivosMemoria = []; galeria.innerHTML = '';
    previewContainer.style.display = 'none'; overlay.style.display = 'flex'; canvasContainer.style.display = 'none'; zoomControls.style.display = 'none'; ctx.clearRect(0, 0, canvas.width, canvas.height);
    indicadorRecorte.style.display = 'none'; activeInputId = null; activeDocumentId = null;
    document.getElementById('box-firma-personal').style.display = 'none'; document.getElementById('chk-firma-personal').checked = false;
    document.getElementById('seccion-constitutivo').style.display = 'none'; document.getElementById('pdf-controls').style.display = 'none';
    const equiposCont = document.getElementById('equipos-container'); while (equiposCont.children.length > 1) equiposCont.removeChild(equiposCont.lastChild);
    evaluarChecklistCarga();
}
document.getElementById('btn-limpiar').addEventListener('click', () => { if (confirm("¿Borrar todo?")) limpiarFormularioCarga(); });

function aplicarZoom() { if (baseCanvasWidth === 0) return; canvasContainer.style.width = (baseCanvasWidth * zoomActual) + 'px'; canvasContainer.style.height = (baseCanvasHeight * zoomActual) + 'px'; }
function cambiarZoom(inc) { zoomActual = Math.min(5, Math.max(0.2, zoomActual + inc)); aplicarZoom(); }
function resetZoom() { const fitZoom = (previewWrapper.clientWidth - 40) / baseCanvasWidth; zoomActual = fitZoom < 1 ? fitZoom : 1; aplicarZoom(); }

function rotarDocumentoActivo() {
    const a = archivosMemoria.find(x => x.id === activeDocumentId);
    if (!a || canvas.width === 0 || canvas.height === 0) return;

    const tc = document.createElement('canvas');
    tc.width = canvas.height;
    tc.height = canvas.width;
    const tctx = tc.getContext('2d');
    tctx.translate(tc.width / 2, tc.height / 2);
    tctx.rotate(Math.PI / 2);
    tctx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);

    canvas.width = tc.width;
    canvas.height = tc.height;
    baseCanvasWidth = tc.width;
    baseCanvasHeight = tc.height;
    ctx.drawImage(tc, 0, 0);

    a.renderedUrl = canvas.toDataURL('image/png');
    resetZoom();
}

canvasContainer.addEventListener('mousedown', (e) => {
    if (!activeInputId) { alert("Haz clic primero en la casilla del formulario."); return; }
    isDrawing = true; startX = e.offsetX; startY = e.offsetY; selectionBox.style.left = startX + 'px'; selectionBox.style.top = startY + 'px'; selectionBox.style.width = '0px'; selectionBox.style.height = '0px'; selectionBox.style.display = 'block';
});
window.addEventListener('mousemove', (e) => {
    if (!isDrawing) return; const w = e.offsetX - startX, h = e.offsetY - startY;
    selectionBox.style.width = Math.abs(w) + 'px'; selectionBox.style.height = Math.abs(h) + 'px';
    selectionBox.style.left = (w > 0 ? startX : e.offsetX) + 'px'; selectionBox.style.top = (h > 0 ? startY : e.offsetY) + 'px';
});
window.addEventListener('mouseup', (e) => {
    if (!isDrawing) return; isDrawing = false; selectionBox.style.display = 'none';
    const rX = canvas.width / canvas.clientWidth, rY = canvas.height / canvas.clientHeight;
    const cW = Math.abs(e.offsetX - startX) * rX, cH = Math.abs(e.offsetY - startY) * rY;
    if (cW >= 10 && cH >= 10) extraerTextoDeRecorte(Math.min(startX, e.offsetX) * rX, Math.min(startY, e.offsetY) * rY, cW, cH);
});

async function extraerTextoDeRecorte(x, y, w, h) {
    ocrLoading.style.display = 'block'; ocrLoading.innerText = "Extrayendo recorte... ✂️";
    const escala = (w < 500) ? 2 : 1;
    const tc = document.createElement('canvas');
    tc.width = w * escala;
    tc.height = h * escala;
    const tctx = tc.getContext('2d');
    tctx.imageSmoothingEnabled = true;
    tctx.drawImage(canvas, x, y, w, h, 0, 0, tc.width, tc.height);

    try {
        const res = await Tesseract.recognize(tc.toDataURL('image/png'), 'spa');
        let txt = res.data.text.trim();

        if (activeInputId === 'contacto_nombre') {
            const limpiar = (s) => s
                .toUpperCase()
                .replace(/^(?:APELLID\w*|NOMBR\w*)[\s.:_-]*/i, '')
                .replace(/[^A-ZÑÁÉÍÓÚ\s]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();

            const lineas = txt.split('\n').map(limpiar).filter(l => l.length > 1);
            if (lineas.length >= 2) {
                txt = `${lineas[1]} ${lineas[0]}`.trim();
            } else if (lineas.length === 1) {
                txt = lineas[0];
            }
        }
        if (activeInputId === 'correo') txt = txt.replace(/\s+/g, '').toLowerCase();
        if (activeInputId === 'cuenta') { txt = txt.replace(/\D/g, ''); evaluarBanco(txt); }
        if (activeInputId === 'telefono') txt = txt.replace(/[^\d\-\s]/g, '');
        if (activeInputId === 'contacto_cedula') txt = txt.replace(/\D/g, '');
        if (activeInputId.startsWith('serial')) txt = txt.replace(/\s/g, '').toUpperCase().replace(/(ASIGNADO|POSVENTA)/g, '');
        if (activeInputId.startsWith('afiliado')) txt = txt.replace(/\s/g, '').toUpperCase();
        if (activeInputId === 'const_fecha') { const mf = txt.match(/\d{2}[\/\-]\d{2}[\/\-]\d{4}/); if (mf) txt = mf[0].replace(/\-/g, '/'); }

        if (txt) {
            document.getElementById(activeInputId).value = txt;
            if (activeInputId.startsWith('serial')) verificarSerialEnInventario(txt);
        }
    } catch (e) { console.error(e); } finally { ocrLoading.style.display = 'none'; }
}

function evaluarBanco(num) {
    if (num.length >= 4) { const sel = document.getElementById('banco'); for (let opt of sel.options) if (opt.getAttribute('data-pref') === num.substring(0, 4)) { sel.value = opt.value; break; } }
}

fileInput.addEventListener('change', (e) => { Array.from(e.target.files).forEach(f => agregarArchivo(f)); fileInput.value = ''; });
zonaArrastre.addEventListener('dragover', (e) => { e.preventDefault(); overlay.classList.add('dragover'); });
zonaArrastre.addEventListener('dragleave', () => overlay.classList.remove('dragover'));
zonaArrastre.addEventListener('drop', (e) => { e.preventDefault(); overlay.classList.remove('dragover'); Array.from(e.dataTransfer.files).forEach(f => agregarArchivo(f)); });
document.addEventListener('paste', (e) => { const items = (e.clipboardData || e.originalEvent.clipboardData).items; for (let i in items) if (items[i].kind === 'file') agregarArchivo(items[i].getAsFile()); });

function agregarArchivo(file, tipoPreseleccionado = "") {
    const url = URL.createObjectURL(file), id = Date.now() + Math.random();
    preRenderizarArchivo(file, url).then((data) => {
        archivosMemoria.push({ id, file, url, renderedUrl: data.renderedUrl, isPdf: data.isPdf, pdfDoc: data.pdfDoc, totalPages: data.totalPages, currentPage: 1 });
        mostrarArchivo(id);
        if (tipoPreseleccionado && ['RIF','CORREO','PLANILLA','BANCO','CEDULA','CONSTITUTIVO'].includes(tipoPreseleccionado)) {
            ejecutarOCRAuto(data.renderedUrl, tipoPreseleccionado);
        }
    });
    overlay.style.display = 'none'; previewContainer.style.display = 'flex'; zoomControls.style.display = 'flex';
    const wrapper = document.createElement('div'); wrapper.className = 'galeria-item'; wrapper.dataset.id = id;
    const thumb = document.createElement(file.type.startsWith('image/') ? 'img' : 'div'); thumb.className = 'thumb';
    if (file.type.startsWith('image/')) thumb.src = url; else { thumb.classList.add('pdf-icon'); thumb.innerText = "PDF"; }
    thumb.onclick = () => mostrarArchivo(id);
    const sel = document.createElement('select'); sel.className = 'doc-tipo pendiente';
    sel.innerHTML = `<option value="">¿Tipo?</option><option value="RIF">RIF</option><option value="CONSTITUTIVO">Doc. Constitutivo</option><option value="PLANILLA">Planilla</option><option value="CORREO">Correo</option><option value="BANCO">Cert. Bancaria</option><option value="CEDULA">Cédula Identidad</option><option value="CONTRATO">Contrato Físico</option><option value="OTRO">Otro</option>`;
    if (tipoPreseleccionado) { sel.value = tipoPreseleccionado; sel.classList.remove('pendiente'); }
    sel.onchange = function() {
        evaluarChecklistCarga();
        if (this.value && ['RIF','CORREO','PLANILLA','BANCO','CEDULA','CONSTITUTIVO'].includes(this.value)) {
            const ck = setInterval(() => { const a = archivosMemoria.find(x => x.id === id); if (a) { clearInterval(ck); ejecutarOCRAuto(a.renderedUrl, this.value); } }, 200);
        }
    };
    const btnDel = document.createElement('button'); btnDel.className = 'btn-eliminar'; btnDel.innerHTML = '×';
    btnDel.onclick = (e) => { e.stopPropagation(); eliminarArchivo(id); };
    wrapper.appendChild(btnDel); wrapper.appendChild(thumb); wrapper.appendChild(sel); galeria.appendChild(wrapper);
    evaluarChecklistCarga();
}

function preRenderizarArchivo(file, url) {
    return new Promise((resolve) => {
        if (file.type.startsWith('image/')) resolve({ renderedUrl: url, isPdf: false });
        else if (file.type === 'application/pdf') {
            ocrLoading.style.display = 'block'; ocrLoading.innerText = "Procesando PDF... 📄";
            const fr = new FileReader();
            fr.onload = async function() {
                const pdf = await pdfjsLib.getDocument(new Uint8Array(this.result)).promise;
                const page = await pdf.getPage(1), vp = page.getViewport({ scale: 2.5 });
                const tc = document.createElement('canvas'); tc.width = vp.width; tc.height = vp.height;
                await page.render({ canvasContext: tc.getContext('2d'), viewport: vp }).promise;
                resolve({ renderedUrl: tc.toDataURL('image/png'), isPdf: true, pdfDoc: pdf, totalPages: pdf.numPages });
                ocrLoading.style.display = 'none';
            }; fr.readAsArrayBuffer(file);
        }
    });
}

async function renderPdfPage(pdfDoc, pageNum) {
    ocrLoading.style.display = 'block'; ocrLoading.innerText = "Cargando página...";
    try {
        const page = await pdfDoc.getPage(pageNum), vp = page.getViewport({ scale: 2.5 });
        canvas.width = vp.width; canvas.height = vp.height; baseCanvasWidth = vp.width; baseCanvasHeight = vp.height;
        await page.render({ canvasContext: ctx, viewport: vp }).promise; resetZoom();
    } finally { ocrLoading.style.display = 'none'; }
}

function cambiarPaginaPdf(delta) {
    const a = archivosMemoria.find(x => x.id === activeDocumentId); if (!a || !a.isPdf) return;
    const np = Math.min(a.totalPages, Math.max(1, a.currentPage + delta));
    if (np !== a.currentPage) { a.currentPage = np; document.getElementById('pdf-page-indicator').innerText = `${a.currentPage} / ${a.totalPages}`; renderPdfPage(a.pdfDoc, a.currentPage); }
}

function mostrarArchivo(id) {
    document.querySelectorAll('.thumb').forEach(t => t.classList.remove('active'));
    const at = document.querySelector(`.galeria-item[data-id="${id}"] .thumb`); if (at) at.classList.add('active');
    activeDocumentId = id; const a = archivosMemoria.find(x => x.id === id);
    const btnExtraer = document.getElementById('btn-extraer-pdf');
    const btnRotar = document.getElementById('btn-rotar-doc');
    if (btnRotar) btnRotar.style.display = a ? 'inline-block' : 'none';
    if (a) {
        canvasContainer.style.display = 'block';
        if (a.isPdf) {
            btnExtraer.style.display = 'inline-block';
            document.getElementById('pdf-controls').style.display = 'flex';
            document.getElementById('pdf-page-indicator').innerText = `${a.currentPage} / ${a.totalPages}`;
            renderPdfPage(a.pdfDoc, a.currentPage);
        } else {
            btnExtraer.style.display = 'none';
            document.getElementById('pdf-controls').style.display = 'none';
            const img = new Image(); img.onload = () => { canvas.width = img.width; canvas.height = img.height; baseCanvasWidth = img.width; baseCanvasHeight = img.height; ctx.drawImage(img, 0, 0); resetZoom(); }; img.src = a.renderedUrl;
        }
    }
}

function eliminarArchivo(id) {
    const idx = archivosMemoria.findIndex(a => a.id === id);
    if (idx > -1) { URL.revokeObjectURL(archivosMemoria[idx].url); archivosMemoria.splice(idx, 1); }
    const item = document.querySelector(`.galeria-item[data-id="${id}"]`); if (item) item.remove();
    if (archivosMemoria.length === 0) {
        previewContainer.style.display = 'none'; overlay.style.display = 'flex'; canvasContainer.style.display = 'none';
        zoomControls.style.display = 'none'; ctx.clearRect(0, 0, canvas.width, canvas.height);
        activeInputId = null; activeDocumentId = null; document.getElementById('pdf-controls').style.display = 'none';
        document.getElementById('btn-extraer-pdf').style.display = 'none';
        const btnRotar = document.getElementById('btn-rotar-doc');
        if (btnRotar) btnRotar.style.display = 'none';
    } else mostrarArchivo(archivosMemoria[archivosMemoria.length - 1].id);
    evaluarChecklistCarga();
}

async function ejecutarOCRAuto(src, tipoDoc) {
    ocrLoading.style.display = 'block'; ocrLoading.innerText = "Extrayendo Datos... 🔍"; btnProcesar.disabled = true;
    try {
        const result = await Tesseract.recognize(src, 'spa');
        const textoPlano = result.data.text, textoUpper = textoPlano.toUpperCase();

        if (tipoDoc === 'CONSTITUTIVO') {
            const mT = textoUpper.match(/TOMO[\s:]+([A-Z0-9\-]+)/); if (mT) document.getElementById('const_tomo').value = mT[1];
            const mN = textoUpper.match(/N[UÚ]MERO[\s:]+(\d+)/); if (mN) document.getElementById('const_numero').value = mN[1];
            const mE = textoUpper.match(/EXPEDIENTE[\s:]+([A-Z0-9\-]+)/); if (mE) document.getElementById('const_expediente').value = mE[1];
            const mF = textoPlano.match(/\d{2}[\/\-]\d{2}[\/\-]\d{4}/); if (mF) document.getElementById('const_fecha').value = mF[0].replace(/\-/g, '/');
        }
        if (tipoDoc === 'CEDULA') {
            const mC = textoPlano.match(/(?:V|E)[\s\-]*(\d{1,2}\.?\d{3}\.?\d{3})/i) || textoPlano.match(/\b(\d{1,2}\.\d{3}\.\d{3})\b/);
            if (mC) document.getElementById('contacto_cedula').value = mC[1].replace(/\D/g, '');

            const lineasCed = textoUpper.split('\n').map(l => l.trim()).filter(Boolean);
            const limpiarLineaCed = (str) => str
                .split(/(?:GUSTAVO|VIZCAINO|DIRECTOR|\d{2,})/i)[0]
                .replace(/[^A-ZÑÁÉÍÓÚ\s]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();

            let apellidos = "", nombres = "";
            for (let i = 0; i < lineasCed.length; i++) {
                const l = lineasCed[i];
                if (!apellidos && /APELLID/.test(l)) {
                    let val = limpiarLineaCed(l.replace(/^.*APELLID[A-Z0-9\s.:_-]{0,4}/, ''));
                    if (!val && lineasCed[i + 1] && !/NOMBR/.test(lineasCed[i + 1])) val = limpiarLineaCed(lineasCed[i + 1]);
                    apellidos = val;
                } else if (!nombres && /NOMBR/.test(l)) {
                    let val = limpiarLineaCed(l.replace(/^.*NOMBR[A-Z0-9\s.:_-]{0,4}/, ''));
                    if (!val && lineasCed[i + 1]) val = limpiarLineaCed(lineasCed[i + 1]);
                    nombres = val;
                }
            }
            const nombreCompleto = `${nombres} ${apellidos}`.replace(/\s+/g, ' ').trim();
            if (nombreCompleto.length > 3) document.getElementById('contacto_nombre').value = nombreCompleto;
        }
        if (tipoDoc === 'BANCO' || tipoDoc === 'CORREO' || tipoDoc === 'PLANILLA') { const mCu = textoPlano.replace(/[\s\-\.]/g, '').match(/01\d{18}/); if (mCu) { document.getElementById('cuenta').value = mCu[0]; evaluarBanco(mCu[0]); } }
        if (tipoDoc === 'CORREO' || tipoDoc === 'PLANILLA') {
            const sinEsp = textoPlano.replace(/\s+/g, '');
            const mCo = sinEsp.replace(/(?:\(a\)|\[a\]|\{a\}|©|®|&)/g, '@').match(/[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/); if (mCo) document.getElementById('correo').value = mCo[0].toLowerCase();
            const mTe = sinEsp.match(/(?:0414|0424|0412|0416|0426|02\d{2})\d{7}/); if (mTe) document.getElementById('telefono').value = mTe[0];
            const mSe = textoUpper.replace(/(ASIGNADO|POSVENTA|PUNTO)/g, '').match(/(?:SERIAL|S\/N|SN)[\s\S]{0,35}?([A-Z0-9]{8,15})/);
            if (mSe && /\d/.test(mSe[1]) && !document.getElementById('serial_base').value) { document.querySelector('.serial-input').value = mSe[1]; verificarSerialEnInventario(mSe[1]); }
            const mAf = textoUpper.match(/(?:AFILIACI[OÓ]N|AFILIADO|C[OÓ]DIGO[\s\.]*AFILIACI[OÓ]N)[\s\S]{0,35}?([JGVE]?0?\d{11,14}|\d{8}|PENDIENTE)/); if (mAf) document.getElementById('afiliado').value = mAf[1];
            if (textoUpper.includes('DIGITEL')) document.getElementById('operadora').value = 'DIGITEL'; else if (textoUpper.includes('MOVISTAR')) document.getElementById('operadora').value = 'MOVISTAR'; else if (textoUpper.includes('MOVILNET')) document.getElementById('operadora').value = 'MOVILNET';
            const mMo = textoUpper.match(/(N950K|N750|N950S|N910|SP600|6210|7210|ME51|ME60)/); if (mMo) document.getElementById('modelo').value = mMo[1];
            const mAc = textoUpper.match(/(?:ACTIVIDAD\s+ECON[OÓ]MICA|ACTIVIDAD\s+COMERCIAL|RAMO)[\s\S]{0,35}?([A-ZÑ\s]{5,40})/); if (mAc) document.getElementById('actividad').value = mAc[1].replace(/\s+/g, ' ').trim();
        }
        if (tipoDoc === 'RIF') {
            const listaFirmas = document.getElementById('lista-firmas');
            listaFirmas.innerHTML = '';
            let arrayFirmas = [];

            const esNoEspecial = /NO\s+ESPECIAL/.test(textoUpper);
            const esEspecial = !esNoEspecial && /(?:TIPO\s*(?:DE\s*)?CONTRIBUYENTE[\s:]*ESPECIAL|CONTRIBUYENTE\s+ESPECIAL)/.test(textoUpper);
            document.getElementById('contribuyente').value = esEspecial ? 'ESPECIAL' : 'ORDINARIO';

            let lineas = textoPlano.split('\n').map(l => l.trim()).filter(Boolean);
            const tLines = (result.data && Array.isArray(result.data.lines)) ? result.data.lines : [];

            if (tLines.length > 0) {
                let maxX = 0;
                tLines.forEach(ln => (ln.words || []).forEach(w => { if (w.bbox && w.bbox.x1 > maxX) maxX = w.bbox.x1; }));

                const regexColDerecha = /^(?:DATOS|FECHA|ÚLTIMA|ULTIMA|N°|NRO|TIPO|SEDE)$/i;
                const regexFraseDerecha = /(?:DATOS\s+DE\s+REGISTRO|FECHA\s+DE\s+INSCRIPCI|ÚLTIMA\s+ACTUALIZACI|ULTIMA\s+ACTUALIZACI|FECHA\s+DE\s+VENCIMIENTO|N[°º]?\s*COMPROBANTE|TIPO\s+CONTRIBUYENTE|SEDE\s+REGIONAL)/i;
                let limiteX = null;

                tLines.forEach(ln => {
                    const txtLn = (ln.text || '').toUpperCase();
                    if (regexFraseDerecha.test(txtLn) && Array.isArray(ln.words)) {
                        for (const w of ln.words) {
                            const wt = (w.text || '').trim().toUpperCase();
                            if (w.bbox && w.bbox.x0 > maxX * 0.42 && regexColDerecha.test(wt.replace(/[:.]/g, ''))) {
                                if (limiteX === null || w.bbox.x0 < limiteX) limiteX = w.bbox.x0;
                                break;
                            }
                        }
                    }
                });

                if (limiteX !== null) {
                    const corteX = limiteX - 8;
                    const lineasIzq = [];
                    tLines.forEach(ln => {
                        const palabrasIzq = (ln.words || [])
                            .filter(w => w.bbox && w.bbox.x0 < corteX)
                            .map(w => w.text)
                            .join(' ')
                            .replace(/\s+/g, ' ')
                            .trim();
                        if (palabrasIzq) lineasIzq.push(palabrasIzq);
                    });
                    if (lineasIzq.length > 0) lineas = lineasIzq;
                }
            }

            const regexRif = /\b([JGVE])[\s\-]*(\d{8})[\s\-]*(\d)\b/i;
            const regexRifAlt = /\b([JGVE])[\s\-]*(\d{8,9})\b/i;
            let idxLineaRif = -1;

            for (let i = 0; i < lineas.length; i++) {
                const mRif = lineas[i].match(regexRif) || lineas[i].match(regexRifAlt);
                if (mRif) {
                    const rifEncontrado = mRif[0].toUpperCase().replace(/[^A-Z0-9]/g, '');
                    idxLineaRif = i;
                    document.getElementById('rif').value = rifEncontrado;
                    document.getElementById('rif').dispatchEvent(new Event('input'));

                    let resto = lineas[i]
                        .replace(mRif[0], '')
                        .replace(/(?:RIF|IDENTIFICACI[OÓ]N\s+DEL\s+CONTRIBUYENTE|REGISTRO.*)[\s:]*/ig, '')
                        .replace(/^[^A-ZÁÉÍÓÚÑ0-9]+/i, '')
                        .trim();
                    if (resto.length > 3 && /[A-Z]{3,}/i.test(resto)) {
                        arrayFirmas.push(resto);
                    }
                    break;
                }
            }

            const regexRuidoNombre = /^(?:COMPROBANTE|REGISTRO|SENIAT|SERVICIO NACIONAL|IDENTIFICACI[OÓ]N|FECHA|NRO\.?|UNIDAD|SEDE|GERENCIA|TIPO DE CONTRIBUYENTE|DOMICILIO|DIRECCI[OÓ]N|ÚLTIMA|ULTIMA|\d+[\s\/\-\.]*\d*)/i;
            if (arrayFirmas.length === 0 && idxLineaRif !== -1) {
                let nombreAcum = [];
                for (let j = idxLineaRif + 1; j < Math.min(lineas.length, idxLineaRif + 5); j++) {
                    const cand = lineas[j].trim();
                    if (/DOMICILIO\s+FISCAL|DIRECCI[OÓ]N\s+FISCAL/i.test(cand)) break;
                    if (cand.length > 2 && !regexRuidoNombre.test(cand) && /[A-ZÑÁÉÍÓÚ]{3,}/i.test(cand)) {
                        nombreAcum.push(cand);
                    }
                }
                if (nombreAcum.length > 0) arrayFirmas.push(nombreAcum.join(' ').replace(/\s+/g, ' ').trim());
            }

            let estado = "BUSCANDO_DOMICILIO", dir = "";
            const regexFinDireccion = /(ESTE CONTRIBUYENTE|FIRMAS PERSONALES|CONDICI[OÓ]N|DOCUMENTO EMITIDO|NO REQUIERE SELLO|ECONOM[IÍ]A|FINANZAS|FIRMA AUTORIZADA|LA VALIDEZ DE ESTE|SERVICIO NACIONAL|UNIDAD TRIBUTOS|SEDE REGIONAL|RIF DIGITAL|\d{7,}\s*-\s*[A-Z]{2,})/i;

            for (let i = 0; i < lineas.length; i++) {
                let linea = lineas[i].trim();
                if (!linea) continue;
                const lu = linea.toUpperCase();

                if (lu.includes('DOMICILIO FISCAL') || lu.includes('DIRECCIÓN FISCAL') || lu.includes('DIRECCION FISCAL')) {
                    estado = "CAPTURANDO_DIRECCION";
                    let frag = linea.replace(/(DOMICILIO FISCAL|DIRECCIÓN FISCAL|DIRECCION FISCAL)[\s:]*/ig, '').trim();
                    if (frag) {
                        let mz = frag.match(/(ZONA POSTAL\s*\d+)/i);
                        if (mz) { dir += frag.substring(0, mz.index + mz[0].length) + " "; estado = "FIN_DIRECCION"; }
                        else dir += frag + " ";
                    }
                    continue;
                }

                if (estado === "CAPTURANDO_DIRECCION") {
                    if (regexFinDireccion.test(lu) || /^VENEZUELA\b/.test(lu)) {
                        estado = "FIN_DIRECCION";
                    } else {
                        let mz = linea.match(/(ZONA POSTAL\s*\d+)/i);
                        if (mz) { dir += linea.substring(0, mz.index + mz[0].length) + " "; estado = "FIN_DIRECCION"; }
                        else dir += linea + " ";
                    }
                }

                if (lu.includes('FIRMAS PERSONALES') && !lu.includes('NO POSEE')) {
                    estado = "CAPTURANDO_FIRMAS";
                    let te = linea.replace(/FIRMAS PERSONALES\D*\d*/ig, '').replace(/^[^a-zA-Z0-9]+/, '').trim();
                    if (te.length > 3 && !te.toUpperCase().match(/(SISTEMAS EN L|SELLO H|CONDICI|MINISTERIO|GERENCIA)/)) arrayFirmas.push(te);
                    continue;
                }

                if (estado === "CAPTURANDO_FIRMAS") {
                    if (lu.match(/(SISTEMAS EN L|SELLO H[UÚ]MEDO|CONDICI[OÓ]N|MINISTERIO|GERENCIA|TRIBUTOS)/)) { estado = "FIN"; continue; }
                    if (linea.length > 3 && !lu.includes('FIRMAS PERSONALES')) arrayFirmas.push(linea);
                }
            }

            if (dir) document.getElementById('direccion').value = dir.replace(/\s+/g, ' ').trim();

            if (arrayFirmas.length > 0) {
                let unicas = [...new Set(arrayFirmas)];
                unicas.forEach(f => { let opt = document.createElement('option'); opt.value = f; listaFirmas.appendChild(opt); });
                if (unicas.length > 1) {
                    document.getElementById('comercio').value = "";
                    document.getElementById('comercio').placeholder = "👇 Elige la firma...";
                    document.getElementById('chk-firma-personal').checked = true;
                    actualizarVisibilidadConstitutivo();
                } else {
                    document.getElementById('comercio').value = unicas[0];
                }
            }

            const vr = document.getElementById('rif').value.toUpperCase();
            if (vr.startsWith('V') || vr.startsWith('E')) {
                let soloDigitos = vr.replace(/\D/g, '');
                if (soloDigitos.length === 9) soloDigitos = soloDigitos.slice(0, -1).replace(/^0+/, '');
                document.getElementById('contacto_cedula').value = soloDigitos;
                if (document.getElementById('comercio').value) document.getElementById('contacto_nombre').value = document.getElementById('comercio').value;
            }
        }
    } catch (e) { console.error(e); } finally { ocrLoading.style.display = 'none'; btnProcesar.disabled = false; }
}

function validarDatos() {
    document.querySelectorAll('.input-error').forEach(el => el.classList.remove('input-error'));
    let rifInput = document.getElementById('rif'); rifInput.value = rifInput.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    let cuentaInput = document.getElementById('cuenta'); cuentaInput.value = cuentaInput.value.replace(/\D/g, '');
    let errores = [];

    const zonaSel = document.getElementById('zona_venta');
    if (zonaSel && !zonaSel.value) { zonaSel.classList.add('input-error'); errores.push("Debes seleccionar la Zona de la venta."); }

    if (!/^[JGVE]\d{8,9}$/.test(rifInput.value)) { rifInput.classList.add('input-error'); errores.push("RIF inválido."); }

    let equiposValidos = 0;
    document.querySelectorAll('.equipo-row').forEach((row, idx) => {
        const afInput = row.querySelector('.afiliado-input'), serInput = row.querySelector('.serial-input');
        const afVal = afInput.value.replace(/\s/g, '').toUpperCase(), serVal = serInput.value.replace(/\s/g, '').toUpperCase();
        afInput.value = afVal; serInput.value = serVal;
        if (!/^(\d{8}|[JGVE]0\d{11,14}|PENDIENTE)$/i.test(afVal)) { afInput.classList.add('input-error'); errores.push(`Afiliado inválido en fila ${idx + 1}: ${afVal || '(vacío)'}`); }
        if (!/^[A-Z0-9]{8,15}$/.test(serVal) || !/\d/.test(serVal)) { serInput.classList.add('input-error'); errores.push(`Serial inválido en fila ${idx + 1}: ${serVal || '(vacío)'}`); }
        else equiposValidos++;
    });

    if (equiposValidos === 0) errores.push("Debes ingresar al menos un par Afiliado + Serial válido.");
    if (!/^01\d{18}$/.test(cuentaInput.value)) { cuentaInput.classList.add('input-error'); errores.push("Cuenta Bancaria inválida (20 dígitos)."); }
    if (!/^0[1-9]\d{9}$/.test(document.getElementById('telefono').value.replace(/\D/g, ''))) { document.getElementById('telefono').classList.add('input-error'); errores.push("Teléfono inválido."); }
    if (!/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(document.getElementById('correo').value.trim())) { document.getElementById('correo').classList.add('input-error'); errores.push("Correo inválido."); }
    if (errores.length > 0) { alert("⚠️ ERRORES:\n\n- " + errores.join("\n- ")); return false; }
    return true;
}

function verificarEasterEggs(totalHistorico, cantidadAgregada = 1) {
    const usu = (SESSION.usuario || 'user').toLowerCase();
    const ahora = new Date();
    const hoyKey = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`;

    const hitosHist = {
        50:   "🏆 ¡50 solicitudes cargadas! Ya dominas esto con los ojos cerrados.",
        100:  "💯 ¡Centenario! Llevas 100 solicitudes. Te ganaste un café virtual ☕.",
        250:  "⚡ ¡250 solicitudes! A este ritmo vamos a necesitar un servidor más grande.",
        500:  "🚀 ¡500 solicitudes! Nivel Leyenda. ¿El teclado todavía tiene letras?",
        1000: "👑 ¡1.000 solicitudes! Bienvenido al club de los cuatro dígitos.",
        1500: "🌟 ¡1.500 solicitudes! Imparable, ya eres patrimonio operativo de VATC.",
        2000: "💎 ¡2.000 solicitudes! Nivel Mítico desbloqueado. ¡Gracias por tanto!"
    };
    if (totalHistorico > 0) {
        const previo = totalHistorico - cantidadAgregada;
        for (const [numStr, msg] of Object.entries(hitosHist)) {
            const hito = parseInt(numStr, 10);
            if (previo < hito && totalHistorico >= hito) {
                mostrarToast(msg, 'success');
                break;
            }
        }
    }

    const keyRacha = `vatc_racha_${usu}_${hoyKey}`;
    const rachaPrev = parseInt(localStorage.getItem(keyRacha) || '0', 10);
    const rachaNueva = rachaPrev + cantidadAgregada;
    localStorage.setItem(keyRacha, String(rachaNueva));

    const hitosDia = {
        20:  "🔥 ¡20 solicitudes hoy! Llevas un ritmo excelente.",
        40:  "⚡ ¡40 solicitudes en el día! Estás en modo turbo.",
        50:  "🏅 ¡50 solicitudes hoy! Medio centenar en una sola jornada.",
        100: "🤯 ¡100 solicitudes en un solo día! Récord absoluto, tómate un respiro."
    };
    for (const [numStr, msg] of Object.entries(hitosDia)) {
        const hito = parseInt(numStr, 10);
        if (rachaPrev < hito && rachaNueva >= hito) {
            mostrarToast(msg, 'info');
            break;
        }
    }

    const dia = ahora.getDay();
    const mins = ahora.getHours() * 60 + ahora.getMinutes();

    if (mins < 450) {
        const keyMadruga = `vatc_ee_madruga_${usu}_${hoyKey}`;
        if (!localStorage.getItem(keyMadruga)) {
            localStorage.setItem(keyMadruga, '1');
            mostrarToast("☀️ Al que madruga, el OCR le ayuda. ¡Buen inicio de jornada!", 'info');
        }
    } else if (dia === 5 && mins >= 990) {
        const keyViernes = `vatc_ee_viernes_${usu}_${hoyKey}`;
        if (!localStorage.getItem(keyViernes)) {
            localStorage.setItem(keyViernes, '1');
            mostrarToast("🎉 ¡Último empujón del viernes! Ya casi es fin de semana.", 'info');
        }
    }
}

btnProcesar.addEventListener('click', async (e) => {
    e.preventDefault();
    if (!validarDatos()) return;
    const checkExp = evaluarChecklistCarga();

    btnProcesar.innerText = "⏳ Optimizando archivos y guardando...";
    btnProcesar.style.backgroundColor = "#fe5000"; btnProcesar.style.color = "#fff"; btnProcesar.disabled = true;

    let archivosBase64 = [];
    for (const a of archivosMemoria) {
        const archivoFinal = await optimizarArchivoSiPesado(a.file);
        const b64 = await new Promise((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(r.result.split(',')[1]);
            r.onerror = rej;
            r.readAsDataURL(archivoFinal);
        });
        archivosBase64.push({ nombre: archivoFinal.name || 'doc_' + Date.now(), mimeType: archivoFinal.type, base64: b64 });
    }

    const equipos = [];
    document.querySelectorAll('.equipo-row').forEach(row => {
        const afiliado = row.querySelector('.afiliado-input').value.replace(/\s/g, '').toUpperCase();
        const serial = row.querySelector('.serial-input').value.replace(/\s/g, '').toUpperCase();
        if (serial) equipos.push({ afiliado, serial });
    });

    const payload = {
        accion: "guardar",
        tipo_solicitud: document.getElementById('tipo_solicitud').value,
        id_tramite: document.getElementById('id_tramite_vinculado').value,
        tipo_venta: document.getElementById('tipo_venta').value,
        origen: document.getElementById('origen_venta').value.trim().toUpperCase(),
        zona: document.getElementById('zona_venta')?.value || '',
        canal_comercial: document.getElementById('canal_comercial')?.value || '',
        cooperador: document.getElementById('cooperador_venta')?.value || '',
        vendedor_externo: document.getElementById('vendedor_externo')?.value.trim().toUpperCase() || '',
        ejecutivo_banco: document.getElementById('ejecutivo_banco')?.value.trim().toUpperCase() || '',
        estatus_expediente: checkExp.estatus,
        docs_cargados: checkExp.cargados,
        usuario_actual: SESSION.usuario,
        rol_actual: SESSION.rol,
        entidad: SESSION.entidad,
        comercio: document.getElementById('comercio').value,
        direccion: document.getElementById('direccion').value, rif: document.getElementById('rif').value,
        contribuyente: document.getElementById('contribuyente').value, contacto_nombre: document.getElementById('contacto_nombre').value,
        contacto_cedula: document.getElementById('contacto_cedula').value,
        afiliado: equipos[0] ? equipos[0].afiliado : "",
        seriales: equipos.map(eq => eq.serial),
        equipos: equipos,
        telefono: document.getElementById('telefono').value, correo: document.getElementById('correo').value.trim(),
        actividad: document.getElementById('actividad').value, cuenta: document.getElementById('cuenta').value,
        banco: document.getElementById('banco').value, modelo: document.getElementById('modelo').value,
        comunicacion: document.getElementById('comunicacion').value, operadora: document.getElementById('operadora').value,
        const_circ: document.getElementById('const_circ').value, const_fecha: document.getElementById('const_fecha').value,
        const_tomo: document.getElementById('const_tomo').value, const_numero: document.getElementById('const_numero').value,
        const_expediente: document.getElementById('const_expediente').value,
        cobro_moneda: document.getElementById('cobro_moneda').value,
        cobro_tipo: document.getElementById('cobro_tipo').value,
        cobro_fecha: document.getElementById('cobro_fecha').value,
        cobro_banco: document.getElementById('cobro_banco').value.trim(),
        cobro_monto: document.getElementById('cobro_monto').value.trim(),
        cobro_referencia: document.getElementById('cobro_referencia').value.trim(),
        archivos: archivosBase64
    };

    try {
        const response = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const resultado = await response.json();
        if (resultado.status === "exito") {
            alert(`✅ Solicitud guardada con éxito.\nEstado del expediente: ${checkExp.estatus}`);
            verificarEasterEggs(resultado.total_usuario || 0, equipos.length || 1);
            limpiarFormularioCarga();
        } else { alert(resultado.mensaje); }
    } catch (error) { alert("Fallo de conexión."); } finally { btnProcesar.innerText = "Guardar Expediente"; btnProcesar.style.backgroundColor = ""; btnProcesar.style.color = ""; btnProcesar.disabled = false; }
});
