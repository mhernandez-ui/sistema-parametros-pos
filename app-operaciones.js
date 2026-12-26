// ==========================================
// DASHBOARD GENERAL Y REPORTERÍA
// ==========================================
let DATA_METRICAS = [];
let REPORTE_RESUMEN_CACHE = [];
let REPORTE_DETALLE_CACHE = [];

let DATA_RELACION_VENTAS = [];
let RV_RESUMEN_CACHE = [];
let RV_DETALLE_CACHE = [];

async function cargarMetricas(esDash = true) {
    const mesInput = document.getElementById('dash-mes');
    if (mesInput && !mesInput.value) {
        const hoy = new Date();
        mesInput.value = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
    }
    const repDesde = document.getElementById('rep-desde');
    const repHasta = document.getElementById('rep-hasta');
    if (repDesde && !repDesde.value) {
        const hoy = new Date();
        const iso = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
        repDesde.value = iso;
        if (repHasta) repHasta.value = iso;
    }

    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ accion: "leer_metricas", usuario_actual: SESSION.usuario, rol: SESSION.rol })
        });
        const data = await res.json();
        if (data.status === "exito") {
            DATA_METRICAS = data.datos || [];
            poblarFiltroTiposReporte();
            if (esDash) renderizarDashboard();
            else actualizarReportes();
        }
    } catch (e) { console.error("Error cargando métricas:", e); }
}

function parseFechaDDMMYYYY(str) {
    const m = String(str || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m) return null;
    return new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10));
}

function renderizarDashboard() {
    const mesVal = document.getElementById('dash-mes')?.value || '';
    const [anioSel, mesSel] = mesVal ? mesVal.split('-').map(Number) : [0, 0];

    const filtrados = DATA_METRICAS.filter(r => {
        const f = parseFechaDDMMYYYY(r.fecha);
        if (!f) return false;
        return !anioSel || (f.getFullYear() === anioSel && (f.getMonth() + 1) === mesSel);
    });

    const total = filtrados.length;
    const proc = filtrados.filter(r => r.estatus === 'VALIDADO').length;
    const pend = total - proc;

    document.getElementById('dash-kpi-total').innerText = total;
    document.getElementById('dash-kpi-proc').innerText = proc;
    document.getElementById('dash-kpi-pend').innerText = pend;

    const agrupar = (campoFn) => {
        const mapa = {};
        filtrados.forEach(r => {
            const k = campoFn(r) || 'SIN ESPECIFICAR';
            mapa[k] = (mapa[k] || 0) + 1;
        });
        return Object.entries(mapa).sort((a, b) => b[1] - a[1]);
    };

    const renderBarras = (idCont, lista) => {
        const cont = document.getElementById(idCont);
        if (!cont) return;
        if (lista.length === 0) { cont.innerHTML = '<p style="color:#64748b; font-size:0.85rem;">Sin registros en este mes.</p>'; return; }
        const max = lista[0][1] || 1;
        cont.innerHTML = lista.slice(0, 10).map(([k, v]) => `
            <div style="margin-bottom:8px;">
                <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:2px;">
                    <span style="font-weight:600; color:#1e293b;">${k}</span>
                    <span style="font-weight:700; color:#005eb8;">${v}</span>
                </div>
                <div style="background:#e2e8f0; height:7px; border-radius:4px; overflow:hidden;">
                    <div style="background:#005eb8; width:${Math.round((v / max) * 100)}%; height:100%;"></div>
                </div>
            </div>`).join('');
    };

    renderBarras('dash-por-usuario', agrupar(r => r.usuario));
    renderBarras('dash-por-banco', agrupar(r => r.banco));
    renderBarras('dash-por-procesadora', agrupar(r => {
        const b = String(r.banco || '').toUpperCase();
        return (b.includes('MERCANTIL') || b.includes('PROVINCIAL')) ? 'PLATCO' : 'CREDICARD';
    }));
    renderBarras('dash-por-modelo', agrupar(r => r.modelo));
}

function cambiarTabReporte(tab) {
    const panels = {
        whatsapp: 'panel-rep-whatsapp',
        detalle: 'panel-rep-detalle',
        ventas: 'panel-rep-ventas'
    };
    const tabs = {
        whatsapp: 'tab-rep-whatsapp',
        detalle: 'tab-rep-detalle',
        ventas: 'tab-rep-ventas'
    };

    Object.keys(panels).forEach(k => {
        const p = document.getElementById(panels[k]);
        const b = document.getElementById(tabs[k]);
        if (p) p.style.display = (k === tab) ? 'block' : 'none';
        if (b) b.className = (k === tab) ? 'btn-principal' : 'btn-secundario';
    });

    if (tab === 'ventas') {
        if (DATA_RELACION_VENTAS.length === 0) cargarRelacionVentas();
        else renderizarRelacionVentas();
    } else {
        actualizarReportes();
    }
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

function obtenerDatosFiltradosReporte() {
    const desdeStr = document.getElementById('rep-desde')?.value || '';
    const hastaStr = document.getElementById('rep-hasta')?.value || '';
    const proc = document.getElementById('rep-procesadora')?.value || 'TODAS';
    const banco = document.getElementById('rep-banco')?.value || '';

    const dDesde = desdeStr ? new Date(desdeStr + 'T00:00:00') : null;
    const dHasta = hastaStr ? new Date(hastaStr + 'T23:59:59') : null;

    return DATA_METRICAS.filter(r => {
        const f = parseFechaDDMMYYYY(r.fecha);
        if (!f) return false;
        if (dDesde && f < dDesde) return false;
        if (dHasta && f > dHasta) return false;
        const b = String(r.banco || '').toUpperCase();
        const pReg = (b.includes('MERCANTIL') || b.includes('PROVINCIAL')) ? 'PLATCO' : 'CREDICARD';
        if (proc !== 'TODAS' && pReg !== proc) return false;
        if (banco && !b.includes(banco)) return false;
        return true;
    });
}

function actualizarReportes() {
    generarReporteWhatsApp();
    generarReporteDetalle();
    const panelVentas = document.getElementById('panel-rep-ventas');
    if (panelVentas && panelVentas.style.display !== 'none') {
        renderizarRelacionVentas();
    }
}

function generarReporteWhatsApp() {
    const box = document.getElementById('reporte-preview');
    if (!box) return;

    const desdeStr = document.getElementById('rep-desde')?.value || '';
    const hastaStr = document.getElementById('rep-hasta')?.value || '';
    const proc = document.getElementById('rep-procesadora')?.value || 'TODAS';

    const datosRango = obtenerDatosFiltradosReporte().filter(r => r.fuente === 'INSTALACIONES');

    const fmtFecha = (iso) => {
        if (!iso) return '';
        const [y, m, d] = iso.split('-');
        return `${d}/${m}/${y}`;
    };
    const fechaLabel = (desdeStr && hastaStr && desdeStr !== hastaStr)
        ? `${fmtFecha(desdeStr)} al ${fmtFecha(hastaStr)}`
        : fmtFecha(hastaStr || desdeStr);

    const refDate = hastaStr ? new Date(hastaStr + 'T12:00:00') : new Date();
    const anioMes = refDate.getFullYear();
    const mesRef = refDate.getMonth();
    const totalMes = DATA_METRICAS.filter(r => {
        if (r.fuente !== 'INSTALACIONES') return false;
        const f = parseFechaDDMMYYYY(r.fecha);
        if (!f || f.getFullYear() !== anioMes || f.getMonth() !== mesRef) return false;
        const b = String(r.banco || '').toUpperCase();
        const pReg = (b.includes('MERCANTIL') || b.includes('PROVINCIAL')) ? 'PLATCO' : 'CREDICARD';
        if (proc !== 'TODAS' && pReg !== proc) return false;
        return !String(r.tipo_venta || '').toUpperCase().includes('ASIGNACION');
    }).length;

    const bancosCredicard = [
        { label: 'Bancaribe', key: 'BANCARIBE' },
        { label: 'Exterior', key: 'EXTERIOR' },
        { label: 'Del Sur', key: 'DEL SUR' },
        { label: 'Activo', key: 'ACTIVO' },
        { label: 'Caroní', key: 'CARONI' },
        { label: 'Bancrecer', key: 'BANCRECER' },
        { label: 'Banplus', key: 'BANPLUS' },
        { label: 'R4', key: 'R4' },
        { label: 'Venezuela', key: 'VENEZUELA' },
        { label: 'Plaza', key: 'PLAZA' }
    ];
    const bancosPlatco = [
        { label: 'Mercantil', key: 'MERCANTIL' },
        { label: 'Provincial', key: 'PROVINCIAL' }
    ];
    const listaBancos = proc === 'PLATCO' ? bancosPlatco : (proc === 'CREDICARD' ? bancosCredicard : [...bancosCredicard, ...bancosPlatco]);

    const bancosEspAsig = proc === 'PLATCO' ? bancosPlatco : [
        { label: 'Bancaribe', key: 'BANCARIBE' },
        { label: 'Banco Activo', key: 'ACTIVO' },
        { label: 'Banco Del Sur', key: 'DEL SUR' },
        { label: 'Bancrecer', key: 'BANCRECER' },
        { label: 'Banco Caroní', key: 'CARONI' },
        { label: 'Venezuela', key: 'VENEZUELA' },
        { label: 'R4', key: 'R4' },
        { label: 'Plaza', key: 'PLAZA' }
    ];

    const coopBase = [
        'Megapos', 'Megapos Llanos', 'Servinet', 'Punto Pago',
        'Punt Pago', 'Punto Pos', 'Tu punto +', 'Mbpos'
    ];
    const coopAdmin = (SESSION.cooperadores || []).map(c => c.cooperador).filter(Boolean);
    const coopNombres = [...coopBase];
    coopAdmin.forEach(ca => {
        if (!coopNombres.some(cb => cb.toUpperCase() === ca.toUpperCase())) coopNombres.push(ca);
    });

    const matchBanco = (reg, key) => String(reg.banco || '').toUpperCase().includes(key);
    const detectarCoop = (reg) => {
        const ref = `${reg.cooperador || ''} ${reg.origen || ''}`.toUpperCase();
        const ordenados = [...coopNombres].sort((a, b) => b.length - a.length);
        for (const c of ordenados) {
            if (ref.includes(c.toUpperCase())) return c;
        }
        return ref.includes('COOPERADOR') ? 'Otros Cooperadores' : null;
    };

    const asignaciones = [];
    const procesoEspecial = [];
    const cooperadoresRegs = [];
    const procesoRegular = [];

    datosRango.forEach(r => {
        const tv = String(r.tipo_venta || '').toUpperCase();
        if (tv.includes('ASIGNACION')) {
            asignaciones.push(r);
        } else if (tv.includes('ESPECIAL')) {
            procesoEspecial.push(r);
        } else if (detectarCoop(r)) {
            cooperadoresRegs.push(r);
        } else {
            procesoRegular.push(r);
        }
    });

    const totalVentasDia = procesoRegular.length + cooperadoresRegs.length + procesoEspecial.length;
    const tituloProc = proc === 'TODAS' ? 'GENERAL' : proc;

    let txt = `RESUMEN BANCOS ${tituloProc}\n`;
    txt += `${fechaLabel}\n`;
    txt += `TOTAL VENTAS DEL DÍA: ${totalVentasDia}\n`;
    txt += `TOTAL VENTAS DEL MES: ${totalMes}\n`;
    txt += `TOTAL ASIGNACIONES: ${asignaciones.length}\n`;
    txt += `_____________________________\n\n`;

    txt += `Proceso Regular\n`;
    listaBancos.forEach(b => {
        const cant = procesoRegular.filter(r => matchBanco(r, b.key)).length;
        txt += `${b.label}: ${cant}\n`;
    });
    txt += `Total ventas proceso regular: ${procesoRegular.length}\n`;
    txt += `______________________________\n\n`;

    txt += `Cooperadores\n`;
    const nombreCortoBanco = (bRaw) => {
        const u = String(bRaw || '').toUpperCase();
        const found = [...bancosCredicard, ...bancosPlatco].find(x => u.includes(x.key));
        return found ? found.label : (bRaw || 'Otro');
    };
    coopNombres.forEach(cName => {
        const regsCoop = cooperadoresRegs.filter(r => detectarCoop(r) === cName);
        let desglose = '';
        if (regsCoop.length > 0) {
            const porB = {};
            regsCoop.forEach(r => {
                const bn = nombreCortoBanco(r.banco);
                porB[bn] = (porB[bn] || 0) + 1;
            });
            const partes = Object.entries(porB).map(([bn, n]) => `${n} ${bn}`);
            if (partes.length === 1) desglose = ` (${partes[0]})`;
            else desglose = ` (${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]})`;
        }
        txt += `${cName}: ${regsCoop.length}${desglose}\n`;
    });
    txt += `Total ventas Cooperadores: ${cooperadoresRegs.length}\n`;
    txt += `________________________________\n\n`;

    txt += `Proceso Especial\n`;
    bancosEspAsig.forEach(b => {
        const cant = procesoEspecial.filter(r => matchBanco(r, b.key)).length;
        txt += `${b.label}: ${cant}\n`;
    });
    txt += `Total ventas proceso especial: ${procesoEspecial.length}\n`;
    txt += `________________________________\n\n`;

    txt += `Asignaciones\n`;
    bancosEspAsig.forEach(b => {
        const cant = asignaciones.filter(r => matchBanco(r, b.key)).length;
        txt += `${b.label}: ${cant}\n`;
    });
    txt += `Total asignaciones: ${asignaciones.length}`;

    box.innerText = txt;
}

function copiarReporteWhatsApp() {
    const txt = document.getElementById('reporte-preview')?.innerText || '';
    if (!txt) return;
    navigator.clipboard.writeText(txt).then(() => {
        const btn = document.getElementById('btn-copiar-reporte');
        const orig = btn.innerText;
        btn.innerText = "✅ ¡Copiado!";
        setTimeout(() => { btn.innerText = orig; }, 1800);
    });
}

function generarReporteDetalle() {
    const tipoSel = document.getElementById('rep-tipo-solicitud')?.value || '';
    const agruparBanco = document.getElementById('rep-agrupar-banco')?.checked || false;
    let datos = obtenerDatosFiltradosReporte();
    if (tipoSel) datos = datos.filter(r => r.tipo_solicitud === tipoSel);

    REPORTE_DETALLE_CACHE = datos;
    const cont = document.getElementById('rep-detalle-contador');
    if (cont) cont.innerText = `${datos.length} registro(s)`;

    const mapa = {};
    datos.forEach(r => {
        const k = agruparBanco ? `${r.tipo_solicitud}||${r.banco}` : r.tipo_solicitud;
        if (!mapa[k]) mapa[k] = { tipo: r.tipo_solicitud, banco: r.banco, total: 0, validados: 0, pendientes: 0 };
        mapa[k].total++;
        if (r.estatus === 'VALIDADO') mapa[k].validados++;
        else mapa[k].pendientes++;
    });

    REPORTE_RESUMEN_CACHE = Object.values(mapa).sort((a, b) => b.total - a.total);
    const theadRes = document.getElementById('thead-rep-resumen');
    const tbodyRes = document.getElementById('tbody-rep-resumen');
    if (theadRes && tbodyRes) {
        theadRes.innerHTML = agruparBanco
            ? '<tr><th>Tipo de Solicitud</th><th>Banco</th><th>Total</th><th>Validados</th><th>Pendientes</th></tr>'
            : '<tr><th>Tipo de Solicitud</th><th>Total</th><th>Validados</th><th>Pendientes</th></tr>';

        tbodyRes.innerHTML = REPORTE_RESUMEN_CACHE.length === 0
            ? '<tr><td colspan="5" style="text-align:center;">Sin datos.</td></tr>'
            : REPORTE_RESUMEN_CACHE.map(r => agruparBanco
                ? `<tr><td><b>${r.tipo}</b></td><td>${r.banco}</td><td><b>${r.total}</b></td><td style="color:#00bb31;">${r.validados}</td><td style="color:#d97706;">${r.pendientes}</td></tr>`
                : `<tr><td><b>${r.tipo}</b></td><td><b>${r.total}</b></td><td style="color:#00bb31;">${r.validados}</td><td style="color:#d97706;">${r.pendientes}</td></tr>`
            ).join('');
    }

    const tbodyDet = document.getElementById('tbody-rep-detalle');
    if (tbodyDet) {
        tbodyDet.innerHTML = datos.length === 0
            ? '<tr><td colspan="12" style="text-align:center;">Sin datos.</td></tr>'
            : datos.map(r => `
                <tr>
                    <td>${r.fecha}</td><td>${r.fuente}</td><td>${r.tipo_solicitud}</td><td>${r.tipo_venta}</td>
                    <td>${r.banco}</td><td>${r.comercio}</td><td>${r.rif}</td><td>${r.afiliado}</td>
                    <td>${r.terminal || '—'}</td><td><b>${r.serial}</b></td><td>${r.usuario}</td><td>${r.estatus}</td>
                </tr>`).join('');
    }
}

function descargarReporteExcel(modo) {
    if (typeof XLSX === 'undefined') return alert("Librería Excel no disponible.");
    const rows = (modo === 'resumen') ? REPORTE_RESUMEN_CACHE : REPORTE_DETALLE_CACHE;
    if (!rows || rows.length === 0) return alert("No hay datos para exportar.");

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, modo === 'resumen' ? "Resumen" : "Detalle");
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Reporte_${modo}_${stamp}.xlsx`);
}

// ==========================================
// RELACIÓN DE VENTAS (FASE 4 - PROCESADO / VENTA NUEVA)
// ==========================================
async function cargarRelacionVentas() {
    const tbody = document.getElementById('tbody-rv-detalle');
    if (tbody) tbody.innerHTML = '<tr><td colspan="12" style="text-align:center;">Cargando Relación de Ventas e historial de inventario... ⏳</td></tr>';

    const selZona = document.getElementById('rv-filtro-zona');
    if (selZona && selZona.options.length <= 1) {
        selZona.innerHTML = '<option value="">Todas las Zonas</option>';
        ZONAS_VENEZUELA.forEach(z => { selZona.innerHTML += `<option value="${z}">${z}</option>`; });
    }

    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ accion: "leer_relacion_ventas", usuario_actual: SESSION.usuario, rol: SESSION.rol })
        });
        const data = await res.json();
        if (data.status === "exito") {
            DATA_RELACION_VENTAS = data.datos || [];
            if (Array.isArray(data.cooperadores)) SESSION.cooperadores = data.cooperadores;
            renderizarRelacionVentas();
        } else {
            if (tbody) tbody.innerHTML = `<tr><td colspan="12" style="text-align:center; color:#dc2626;">${data.mensaje}</td></tr>`;
        }
    } catch (e) {
        if (tbody) tbody.innerHTML = '<tr><td colspan="12" style="text-align:center; color:#dc2626;">Error de conexión.</td></tr>';
    }
}

function renderizarRelacionVentas() {
    const desdeStr = document.getElementById('rep-desde')?.value || '';
    const hastaStr = document.getElementById('rep-hasta')?.value || '';
    const proc = document.getElementById('rep-procesadora')?.value || 'TODAS';
    const banco = document.getElementById('rep-banco')?.value || '';

    const agruparPor = document.getElementById('rv-filtro-agrupar')?.value || 'COOPERADOR';
    const canalF = document.getElementById('rv-filtro-canal')?.value || '';
    const zonaF = document.getElementById('rv-filtro-zona')?.value || '';
    const txt = (document.getElementById('rv-filtro-buscar')?.value || '').toLowerCase();

    const dDesde = desdeStr ? new Date(desdeStr + 'T00:00:00') : null;
    const dHasta = hastaStr ? new Date(hastaStr + 'T23:59:59') : null;

    // Corte estricto por FECHA DE PROCESADO
    const filtrados = DATA_RELACION_VENTAS.filter(r => {
        const fProc = parseFechaDDMMYYYY(r.fecha_procesado);
        if (dDesde && (!fProc || fProc < dDesde)) return false;
        if (dHasta && (!fProc || fProc > dHasta)) return false;

        const b = String(r.banco || '').toUpperCase();
        const pReg = (b.includes('MERCANTIL') || b.includes('PROVINCIAL')) ? 'PLATCO' : 'CREDICARD';
        if (proc !== 'TODAS' && pReg !== proc) return false;
        if (banco && !b.includes(banco)) return false;
        if (canalF && r.canal_comercial !== canalF) return false;
        if (zonaF && r.zona !== zonaF) return false;

        if (txt) {
            const hay = `${r.serial} ${r.comercio} ${r.rif} ${r.banco} ${r.zona} ${r.cooperador} ${r.cooperadores_zona} ${r.vendedor_externo} ${r.ejecutivo_banco}`.toLowerCase();
            if (!hay.includes(txt)) return false;
        }
        return true;
    });

    RV_DETALLE_CACHE = filtrados;

    // KPIs
    const kpiTot = document.getElementById('rv-kpi-total');
    const kpiComp = document.getElementById('rv-kpi-compartidas');
    const kpiVend = document.getElementById('rv-kpi-vendedores');
    const kpiEj = document.getElementById('rv-kpi-ejecutivos');
    if (kpiTot) kpiTot.innerText = filtrados.length;
    if (kpiComp) kpiComp.innerText = filtrados.filter(r => r.canal_comercial === 'COMPARTIDA').length;
    if (kpiVend) kpiVend.innerText = filtrados.filter(r => Boolean(r.vendedor_externo)).length;
    if (kpiEj) kpiEj.innerText = filtrados.filter(r => Boolean(r.ejecutivo_banco)).length;

    const contDet = document.getElementById('rv-detalle-contador');
    if (contDet) contDet.innerText = `${filtrados.length} venta(s) nueva(s) procesada(s)`;

    // Resumen Agrupado según vista seleccionada
    const theadRes = document.getElementById('thead-rv-resumen');
    const tbodyRes = document.getElementById('tbody-rv-resumen');
    RV_RESUMEN_CACHE = [];

    if (agruparPor === 'COOPERADOR') {
        const mapa = {};
        const asegurar = (nombre) => {
            if (!mapa[nombre]) mapa[nombre] = { Cooperador: nombre, Ventas_Directas: 0, Ventas_Compartidas: 0, Total_Por_Zona: 0 };
            return mapa[nombre];
        };

        filtrados.forEach(r => {
            if (r.cooperador) {
                const entry = asegurar(r.cooperador);
                if (r.canal_comercial === 'COMPARTIDA') entry.Ventas_Compartidas++;
                else if (r.canal_comercial === 'DIRECTA COOPERADOR') entry.Ventas_Directas++;
            }
            const coopsDeZona = String(r.cooperadores_zona || '').split('/').map(s => s.trim()).filter(Boolean);
            if (coopsDeZona.length === 1) {
                asegurar(coopsDeZona[0]).Total_Por_Zona++;
            } else if (coopsDeZona.length > 1) {
                if (r.cooperador && coopsDeZona.includes(r.cooperador)) {
                    asegurar(r.cooperador).Total_Por_Zona++;
                } else {
                    asegurar(`ZONA COMPARTIDA (${coopsDeZona.join(' / ')})`).Total_Por_Zona++;
                }
            }
        });

        RV_RESUMEN_CACHE = Object.values(mapa).sort((a, b) => (b.Total_Por_Zona + b.Ventas_Directas) - (a.Total_Por_Zona + a.Ventas_Directas));
        if (theadRes) theadRes.innerHTML = '<tr><th>Cooperador</th><th>Ventas Directas</th><th>Ventas Compartidas</th><th>Total Ventas en su Zona</th></tr>';
        if (tbodyRes) {
            tbodyRes.innerHTML = RV_RESUMEN_CACHE.length === 0
                ? '<tr><td colspan="4" style="text-align:center;">Sin datos en el período.</td></tr>'
                : RV_RESUMEN_CACHE.map(x => `<tr><td><b>${x.Cooperador}</b></td><td>${x.Ventas_Directas}</td><td style="color:#d97706; font-weight:600;">${x.Ventas_Compartidas}</td><td style="color:#005eb8; font-weight:700;">${x.Total_Por_Zona}</td></tr>`).join('');
        }
    } else if (agruparPor === 'BANCO') {
        const mapa = {};
        filtrados.forEach(r => {
            const k = r.banco || 'SIN BANCO';
            if (!mapa[k]) mapa[k] = { Banco: k, Directa_Banco: 0, Directa_Cooperador: 0, Compartida: 0, Vendedor_Caracas: 0, Total: 0 };
            mapa[k].Total++;
            if (r.canal_comercial === 'DIRECTA BANCO') mapa[k].Directa_Banco++;
            else if (r.canal_comercial === 'DIRECTA COOPERADOR') mapa[k].Directa_Cooperador++;
            else if (r.canal_comercial === 'COMPARTIDA') mapa[k].Compartida++;
            else if (r.canal_comercial === 'VENDEDOR CARACAS') mapa[k].Vendedor_Caracas++;
        });
        RV_RESUMEN_CACHE = Object.values(mapa).sort((a, b) => b.Total - a.Total);
        if (theadRes) theadRes.innerHTML = '<tr><th>Banco</th><th>Directa Banco</th><th>Directa Coop.</th><th>Compartida</th><th>Vendedor Caracas</th><th>Total</th></tr>';
        if (tbodyRes) {
            tbodyRes.innerHTML = RV_RESUMEN_CACHE.length === 0
                ? '<tr><td colspan="6" style="text-align:center;">Sin datos en el período.</td></tr>'
                : RV_RESUMEN_CACHE.map(x => `<tr><td><b>${x.Banco}</b></td><td>${x.Directa_Banco}</td><td>${x.Directa_Cooperador}</td><td>${x.Compartida}</td><td>${x.Vendedor_Caracas}</td><td><b>${x.Total}</b></td></tr>`).join('');
        }
    } else if (agruparPor === 'VENDEDOR') {
        const mapa = {};
        filtrados.filter(r => r.vendedor_externo).forEach(r => {
            const k = r.vendedor_externo;
            if (!mapa[k]) mapa[k] = { Vendedor: k, Ventas_Propias: 0, Colaboraciones_Agencia: 0, Total: 0 };
            mapa[k].Total++;
            if (r.ejecutivo_banco || r.canal_comercial === 'DIRECTA BANCO') mapa[k].Colaboraciones_Agencia++;
            else mapa[k].Ventas_Propias++;
        });
        RV_RESUMEN_CACHE = Object.values(mapa).sort((a, b) => b.Total - a.Total);
        if (theadRes) theadRes.innerHTML = '<tr><th>Vendedor Externo</th><th>Ventas Propias</th><th>Colaboraciones con Agencia</th><th>Total Participaciones</th></tr>';
        if (tbodyRes) {
            tbodyRes.innerHTML = RV_RESUMEN_CACHE.length === 0
                ? '<tr><td colspan="4" style="text-align:center;">No hay ventas con Vendedor Externo en el período.</td></tr>'
                : RV_RESUMEN_CACHE.map(x => `<tr><td><b>${x.Vendedor}</b></td><td>${x.Ventas_Propias}</td><td>${x.Colaboraciones_Agencia}</td><td><b>${x.Total}</b></td></tr>`).join('');
        }
    } else {
        // EJECUTIVO DE BANCO
        const mapa = {};
        filtrados.filter(r => r.ejecutivo_banco).forEach(r => {
            const k = `${r.ejecutivo_banco}||${r.banco}`;
            if (!mapa[k]) mapa[k] = { Ejecutivo_Banco: r.ejecutivo_banco, Banco: r.banco, Total_Ventas: 0 };
            mapa[k].Total_Ventas++;
        });
        RV_RESUMEN_CACHE = Object.values(mapa).sort((a, b) => b.Total_Ventas - a.Total_Ventas);
        if (theadRes) theadRes.innerHTML = '<tr><th>Ejecutivo de Banco</th><th>Banco</th><th>Total Ventas Procesadas</th></tr>';
        if (tbodyRes) {
            tbodyRes.innerHTML = RV_RESUMEN_CACHE.length === 0
                ? '<tr><td colspan="3" style="text-align:center;">No hay ventas con Ejecutivo de Banco en el período.</td></tr>'
                : RV_RESUMEN_CACHE.map(x => `<tr><td><b>${x.Ejecutivo_Banco}</b></td><td>${x.Banco}</td><td><b>${x.Total_Ventas}</b></td></tr>`).join('');
        }
    }

    // Tabla Detalle (Serial como columna principal + Historial de Inventario)
    const tbodyDet = document.getElementById('tbody-rv-detalle');
    if (tbodyDet) {
        tbodyDet.innerHTML = filtrados.length === 0
            ? '<tr><td colspan="12" style="text-align:center;">No se encontraron ventas nuevas procesadas en este rango.</td></tr>'
            : filtrados.map(r => `
                <tr>
                    <td style="font-weight:700; color:#00205b;">${r.serial}</td>
                    <td>${r.fecha_procesado || '—'}</td>
                    <td>${r.banco}</td>
                    <td>${r.comercio}<br><span style="font-size:0.72rem; color:#64748b;">${r.rif}</span></td>
                    <td>${r.zona || '—'}</td>
                    <td style="font-size:0.78rem; font-weight:600; color:${r.canal_comercial === 'COMPARTIDA' ? '#d97706' : '#005eb8'};">${r.canal_comercial || '—'}</td>
                    <td>${r.cooperador || '—'}</td>
                    <td style="font-size:0.76rem; color:#475569;">${r.cooperadores_zona || '—'}</td>
                    <td>${r.vendedor_externo || '—'}</td>
                    <td>${r.ejecutivo_banco || '—'}</td>
                    <td>${r.tipo_venta}</td>
                    <td style="font-size:0.72rem; max-width:260px; color:#334155;">${r.historial_inventario}</td>
                </tr>`).join('');
    }
}

function descargarRelacionVentasExcel(modo) {
    if (typeof XLSX === 'undefined') return alert("Librería Excel no disponible.");
    let rows = [];
    if (modo === 'resumen') {
        rows = RV_RESUMEN_CACHE;
    } else {
        rows = RV_DETALLE_CACHE.map(r => ({
            Serial: r.serial,
            Fecha_Procesado: r.fecha_procesado,
            Fecha_Creacion: r.fecha_creacion,
            Banco: r.banco,
            Comercio: r.comercio,
            RIF: r.rif,
            Afiliado: r.afiliado,
            Modelo: r.modelo,
            Tipo_Venta: r.tipo_venta,
            Zona: r.zona,
            Canal_Comercial: r.canal_comercial,
            Cooperador_Involucrado: r.cooperador,
            Cobertura_Zona: r.cooperadores_zona,
            Vendedor_Externo: r.vendedor_externo,
            Ejecutivo_Banco: r.ejecutivo_banco,
            Origen_Registro: r.origen,
            Usuario: r.usuario,
            Historial_Inventario: r.historial_inventario
        }));
    }

    if (!rows || rows.length === 0) return alert("No hay datos para exportar.");
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, modo === 'resumen' ? "Resumen_Ventas" : "Relacion_Ventas");
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Relacion_Ventas_${modo}_${stamp}.xlsx`);
}

// ==========================================
// DESINSTALACIONES Y TCRS (PARQUE TOTAL)
// ==========================================
let PARQUE_ACTUAL = null;

document.getElementById('form-consulta-parque')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const serial = document.getElementById('tcrs-serial-buscar').value.trim().toUpperCase();
    const banco = document.getElementById('tcrs-banco-buscar').value;
    const btn = document.getElementById('btn-consultar-parque');
    const resBox = document.getElementById('tcrs-resultado-box');

    btn.innerText = "⏳ Consultando Parque..."; btn.disabled = true;
    resBox.style.display = 'none';

    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ accion: "consultar_parque", serial, banco })
        });
        const data = await res.json();
        if (data.status === "exito") {
            PARQUE_ACTUAL = { procesadora: banco, serial, datos: data.datos };
            document.getElementById('tcrs-archivo-nombre').innerText = data.archivo;
            document.getElementById('tcrs-tabla-datos').innerHTML = Object.entries(data.datos)
                .map(([k, v]) => `<div style="font-size:0.82rem; padding:3px 0; border-bottom:1px solid #f1f5f9;"><b>${k}:</b> ${v}</div>`).join('');

            const selGestion = document.getElementById('tcrs-gestion');
            if (banco === 'PLATCO') {
                selGestion.innerHTML = `
                    <option value="DESINSTALACIÓN">DESINSTALACIÓN</option>
                    <option value="CAMBIO DE RAZÓN SOCIAL">CAMBIO DE RAZÓN SOCIAL</option>
                    <option value="CAMBIO DE AFILIACIÓN">CAMBIO DE AFILIACIÓN</option>
                    <option value="REEMPLAZO">REEMPLAZO</option>`;
            } else {
                selGestion.innerHTML = `
                    <option value="DESINSTALACIÓN">DESINSTALACIÓN</option>
                    <option value="TRASPASO O CAMBIO DE RAZÓN SOCIAL">TRASPASO O CAMBIO DE RAZÓN SOCIAL</option>
                    <option value="DESINSTALADO POR BANCO">DESINSTALADO POR BANCO</option>`;
            }
            actualizarBotonTCRS();
            resBox.style.display = 'block';
        } else {
            alert("❌ " + data.mensaje);
        }
    } catch (err) { alert("Error de conexión al consultar parque."); }
    finally { btn.innerText = "🔍 Consultar Equipo en Parque"; btn.disabled = false; }
});

function actualizarBotonTCRS() {
    const tipo = document.getElementById('tcrs-gestion')?.value || '';
    const btn = document.getElementById('btn-enviar-tcrs');
    if (btn) btn.innerText = `💾 Guardar ${tipo || 'Desinstalación'}`;
}

document.getElementById('form-guardar-tcrs')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!PARQUE_ACTUAL) return;
    const btn = document.getElementById('btn-enviar-tcrs');
    btn.innerText = "⏳ Guardando..."; btn.disabled = true;

    const d = PARQUE_ACTUAL.datos || {};
    const buscarCampo = (claves) => {
        for (const k of Object.keys(d)) {
            const ku = k.toUpperCase();
            if (claves.some(c => ku.includes(c))) return String(d[k] || '').trim();
        }
        return '';
    };

    const payload = {
        accion: "guardar_tcrs",
        usuario_actual: SESSION.usuario,
        rol_actual: SESSION.rol,
        procesadora: PARQUE_ACTUAL.procesadora,
        tipoGestion: document.getElementById('tcrs-gestion').value,
        banco: buscarCampo(['BANCO']) || PARQUE_ACTUAL.procesadora,
        modelo: buscarCampo(['MODELO']),
        operadora: document.getElementById('tcrs-operadora').value,
        serialSalida: PARQUE_ACTUAL.serial,
        razonSocial: buscarCampo(['COMERCIO', 'RAZON', 'NOMBRE']),
        afiliacion: buscarCampo(['AFILIAD', 'AFILIAC']),
        terminal: buscarCampo(['TERMINAL']),
        rif: buscarCampo(['RIF']),
        motivo: document.getElementById('tcrs-motivo').value,
        observaciones: document.getElementById('tcrs-observaciones').value.trim(),
        telefono: document.getElementById('tcrs-telefono').value.trim(),
        correo: document.getElementById('tcrs-correo').value.trim()
    };

    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") {
            alert(`✅ Gestión registrada con éxito.\nID Trámite: ${data.id_tramite}`);
            document.getElementById('form-guardar-tcrs').reset();
            document.getElementById('tcrs-resultado-box').style.display = 'none';
            PARQUE_ACTUAL = null;
        } else { alert(data.mensaje); }
    } catch (err) { alert("Error de conexión."); }
    finally { actualizarBotonTCRS(); btn.disabled = false; }
});

// ==========================================
// MÓDULO DE INVENTARIO (CON ZONA Y AISLAMIENTO EXTERNOS)
// ==========================================
let DATA_INVENTARIO = [];
let DATA_EJECUTIVOS_INV = [];

async function cargarInventario() {
    const esExterno = (SESSION.rol === 'externo');
    const btnDesp = document.getElementById('btn-inv-despacho');
    const btnTrans = document.getElementById('btn-inv-transferir');
    if (btnDesp) btnDesp.style.display = esExterno ? 'none' : 'inline-block';
    if (btnTrans) btnTrans.style.display = esExterno ? 'none' : 'inline-block';

    const tbody = document.getElementById('tbody-inventario');
    if (tbody) tbody.innerHTML = '<tr><td colspan="11" style="text-align:center;">Cargando inventario... ⏳</td></tr>';
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ accion: "leer_inventario", usuario_actual: SESSION.usuario, rol: SESSION.rol, entidad: SESSION.entidad })
        });
        const data = await res.json();
        if (data.status === "exito") {
            DATA_INVENTARIO = data.datos || [];
            DATA_EJECUTIVOS_INV = data.ejecutivos || [];
            poblarSelectoresEjecutivosInv();
            poblarSelectoresZonasInv();
            aplicarFiltrosInventario();
        }
    } catch (e) {
        if (tbody) tbody.innerHTML = '<tr><td colspan="11" style="text-align:center; color:#dc2626;">Error de conexión.</td></tr>';
    }
}

function poblarSelectoresEjecutivosInv() {
    const activos = DATA_EJECUTIVOS_INV.filter(e => e.estatus === 'ACTIVO');
    const selFiltro = document.getElementById('inv-filtro-ejecutivo');
    const selDesp = document.getElementById('desp_ejecutivo');
    const selTrans = document.getElementById('trans_ejecutivo');

    if (selFiltro) {
        selFiltro.innerHTML = '<option value="">Todos los Ejecutivos</option>';
        activos.forEach(e => { selFiltro.innerHTML += `<option value="${e.nombre}">${e.nombre}</option>`; });
    }
    if (selDesp) {
        selDesp.innerHTML = '<option value="">Sin asignar</option>';
        activos.forEach(e => { selDesp.innerHTML += `<option value="${e.nombre}">${e.nombre} (${e.ubicacion})</option>`; });
    }
    if (selTrans) {
        selTrans.innerHTML = '<option value="">Mantener ejecutivo actual</option><option value="__SIN_ASIGNAR__">Sin asignar (Dejar libre)</option>';
        activos.forEach(e => { selTrans.innerHTML += `<option value="${e.nombre}">${e.nombre} (${e.ubicacion})</option>`; });
    }
}

function poblarSelectoresZonasInv() {
    const selFiltro = document.getElementById('inv-filtro-zona');
    const selDesp = document.getElementById('desp_zona');
    const selTrans = document.getElementById('trans_zona');

    if (selFiltro) {
        const prev = selFiltro.value;
        selFiltro.innerHTML = '<option value="">Todas las Zonas</option>';
        ZONAS_VENEZUELA.forEach(z => { selFiltro.innerHTML += `<option value="${z}">${z}</option>`; });
        if (prev) selFiltro.value = prev;
    }
    if (selDesp && selDesp.options.length <= 1) {
        selDesp.innerHTML = '<option value="">Seleccione Zona...</option>';
        ZONAS_VENEZUELA.forEach(z => { selDesp.innerHTML += `<option value="${z}">${z}</option>`; });
    }
    if (selTrans && selTrans.options.length <= 1) {
        selTrans.innerHTML = '<option value="">Mantener zona actual</option>';
        ZONAS_VENEZUELA.forEach(z => { selTrans.innerHTML += `<option value="${z}">${z}</option>`; });
    }
}

function aplicarFiltrosInventario() {
    const txt = (document.getElementById('inv-filtro-buscar')?.value || '').toLowerCase();
    const est = document.getElementById('inv-filtro-estatus')?.value || '';
    const tipo = document.getElementById('inv-filtro-tipo')?.value || '';
    const op = document.getElementById('inv-filtro-operadora')?.value || '';
    const ej = document.getElementById('inv-filtro-ejecutivo')?.value || '';
    const zona = document.getElementById('inv-filtro-zona')?.value || '';

    const filtrados = DATA_INVENTARIO.filter(item => {
        if (est && item.estatus !== est) return false;
        if (tipo && item.tipo_ubicacion !== tipo) return false;
        if (op && item.operadora !== op) return false;
        if (ej && item.ejecutivo !== ej) return false;
        if (zona && item.zona !== zona) return false;
        if (txt) {
            const hay = `${item.serial} ${item.ubicacion} ${item.banco} ${item.ejecutivo} ${item.zona || ''}`.toLowerCase();
            if (!hay.includes(txt)) return false;
        }
        return true;
    });

    document.getElementById('kpi-inv-total').innerText = filtrados.length;
    document.getElementById('kpi-inv-disp').innerText = filtrados.filter(i => i.estatus === 'DISPONIBLE').length;
    document.getElementById('kpi-inv-asig').innerText = filtrados.filter(i => i.estatus !== 'DISPONIBLE').length;

    const tbody = document.getElementById('tbody-inventario');
    if (!tbody) return;
    if (filtrados.length === 0) {
        tbody.innerHTML = '<tr><td colspan="11" style="text-align:center;">No se encontraron equipos.</td></tr>';
        return;
    }

    const esExterno = (SESSION.rol === 'externo');

    tbody.innerHTML = filtrados.slice(0, 200).map(item => {
        const btnTransFila = esExterno
            ? ''
            : `<button type="button" class="btn-tabla btn-editar" onclick="abrirModalTransferencia('${item.serial}')" title="Transferir">🔄</button>`;
        return `
        <tr>
            <td><b>${item.serial}</b></td><td>${item.modelo}</td><td>${item.operadora}</td><td>${item.banco || '—'}</td>
            <td>${item.tipo_ubicacion}</td><td>${item.ubicacion}</td><td>${item.zona || '—'}</td><td>${item.ejecutivo || '—'}</td>
            <td><span style="font-weight:700; color:${item.estatus === 'DISPONIBLE' ? '#00bb31' : '#005eb8'};">${item.estatus}</span></td>
            <td style="font-size:0.78rem;">${item.fecha}</td>
            <td class="acciones-col">
                ${btnTransFila}
                <button type="button" class="btn-tabla" onclick="verHistorialInventario('${item.serial}')" title="Historial">📜</button>
            </td>
        </tr>`;
    }).join('');
}

async function verificarSerialEnInventario(serial) {
    const limpio = String(serial || '').trim().toUpperCase();
    const alerta = document.getElementById('alerta-inventario-serial');
    if (!alerta || limpio.length < 6) return;

    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ accion: "consultar_serial_inventario", serial: limpio, incluir_historial: false })
        });
        const data = await res.json();
        if (data.status === "exito" && data.equipo) {
            const eq = data.equipo;
            alerta.style.display = 'block';
            alerta.style.background = eq.estatus === 'DISPONIBLE' ? '#ecfdf5' : '#fef2f2';
            alerta.style.border = `1px solid ${eq.estatus === 'DISPONIBLE' ? '#a7f3d0' : '#fecaca'}`;
            alerta.style.color = eq.estatus === 'DISPONIBLE' ? '#065f46' : '#991b1b';
            alerta.innerHTML = `📦 <b>Inventario:</b> ${eq.modelo} (${eq.operadora}) | Ubicación: <b>${eq.tipo_ubicacion} - ${eq.ubicacion}</b>${eq.zona ? ` (${eq.zona})` : ''} | Estatus: <b>${eq.estatus}</b>`;
            const origInput = document.getElementById('origen_venta');
            if (origInput && !origInput.value) origInput.value = `${eq.tipo_ubicacion} - ${eq.ubicacion}`;
        } else {
            alerta.style.display = 'none';
        }
    } catch (e) {}
}

document.getElementById('form-despacho')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-guardar-despacho');
    btn.innerText = "⏳ Registrando..."; btn.disabled = true;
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
        zona: document.getElementById('desp_zona').value,
        ejecutivo: document.getElementById('desp_ejecutivo').value,
        observaciones: document.getElementById('desp_obs').value.trim()
    };
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") {
            alert(`✅ Despacho registrado: ${data.agregados} equipo(s).` + (data.duplicados?.length ? `\nDuplicados omitidos: ${data.duplicados.join(', ')}` : ''));
            document.getElementById('form-despacho').reset();
            document.getElementById('modal-despacho').style.display = 'none';
            cargarInventario();
        } else alert("Error: " + data.mensaje);
    } catch (err) { alert("Error de conexión."); }
    finally { btn.innerText = "💾 Registrar Despacho"; btn.disabled = false; }
});

function abrirModalTransferencia(serial) {
    document.getElementById('trans_seriales').value = serial || '';
    poblarSelectoresZonasInv();
    document.getElementById('modal-transferencia').style.display = 'flex';
}

document.getElementById('form-transferencia')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-guardar-transferencia');
    btn.innerText = "⏳ Aplicando..."; btn.disabled = true;
    const seriales = document.getElementById('trans_seriales').value.split(/[\n,;]+/).map(s => s.trim().toUpperCase()).filter(Boolean);
    const payload = {
        accion: "transferir_inventario",
        usuario_actual: SESSION.usuario,
        rol_actual: SESSION.rol,
        seriales,
        tipo_ubicacion: document.getElementById('trans_tipo').value,
        estatus: document.getElementById('trans_estatus').value,
        banco: document.getElementById('trans_banco').value,
        ubicacion: document.getElementById('trans_ubicacion').value.trim().toUpperCase(),
        zona: document.getElementById('trans_zona').value,
        ejecutivo: document.getElementById('trans_ejecutivo').value,
        observaciones: document.getElementById('trans_obs').value.trim()
    };
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") {
            alert(`✅ Transferencia aplicada a ${data.actualizados} equipo(s).`);
            document.getElementById('form-transferencia').reset();
            document.getElementById('modal-transferencia').style.display = 'none';
            cargarInventario();
        } else alert("Error: " + data.mensaje);
    } catch (err) { alert("Error de conexión."); }
    finally { btn.innerText = "🔄 Aplicar Transferencia"; btn.disabled = false; }
});

async function verHistorialInventario(serial) {
    document.getElementById('titulo-historial-inv').innerText = `📜 Historial del Serial: ${serial}`;
    const cont = document.getElementById('contenido-historial-inv');
    cont.innerHTML = 'Cargando historial... ⏳';
    document.getElementById('modal-historial-inv').style.display = 'flex';
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ accion: "consultar_serial_inventario", serial, incluir_historial: true })
        });
        const data = await res.json();
        if (data.status === "exito" && Array.isArray(data.historial) && data.historial.length > 0) {
            cont.innerHTML = data.historial.map(h => `
                <div style="padding:8px; border-bottom:1px solid #e2e8f0; font-size:0.82rem;">
                    <b>${h.fecha}</b> | <span style="color:#005eb8; font-weight:700;">${h.tipo}</span> (${h.usuario})<br>
                    ${h.origen} ➔ <b>${h.destino}</b><br>
                    <span style="color:#64748b;">${h.observaciones}</span>
                </div>`).join('');
        } else {
            cont.innerHTML = '<p style="color:#64748b;">Sin movimientos registrados.</p>';
        }
    } catch (e) { cont.innerHTML = '<p style="color:#dc2626;">Error de conexión.</p>'; }
}

// ==========================================
// ADMINISTRACIÓN (USUARIOS, COOPERADORES, EJECUTIVOS, LOGS)
// ==========================================
let ADMIN_USUARIOS = [];
let ADMIN_TIPOS_VENTA = [];
let ADMIN_EJECUTIVOS = [];
let ADMIN_COOPERADORES = [];
let ADMIN_LOGS = [];

async function cargarAdmin() {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ accion: "leer_admin", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol })
        });
        const data = await res.json();
        if (data.status === "exito") {
            ADMIN_USUARIOS = data.usuarios || [];
            ADMIN_TIPOS_VENTA = data.tipos_venta || [];
            ADMIN_EJECUTIVOS = data.ejecutivos || [];
            ADMIN_COOPERADORES = data.cooperadores || [];
            SESSION.cooperadores = ADMIN_COOPERADORES;
            SESSION.ejecutivos = ADMIN_EJECUTIVOS;
            renderizarUsuariosAdmin();
            renderizarTiposVentaAdmin();
            renderizarCooperadoresAdmin();
            renderizarEjecutivosAdmin();
        }
    } catch (e) {}
    cargarLogs();
}

function renderizarUsuariosAdmin() {
    const tbody = document.getElementById('tbody-admin-usuarios');
    if (!tbody) return;
    tbody.innerHTML = ADMIN_USUARIOS.map(u => {
        const entBadge = u.entidad ? `<br><span style="font-size:0.72rem; color:#fe5000; font-weight:700;">🏢 ${u.entidad}</span>` : '';
        return `
            <tr>
                <td><b>${u.usuario}</b>${entBadge}</td>
                <td>${u.rol}</td>
                <td style="font-size:0.78rem;">${(u.permisos || []).join(', ')}</td>
                <td class="acciones-col">
                    <button type="button" class="btn-tabla btn-editar" onclick="abrirModalUsuario('${u.usuario}')">✏️</button>
                    <button type="button" class="btn-tabla btn-eliminar-tabla" onclick="eliminarUsuario('${u.usuario}')">🗑️</button>
                </td>
            </tr>`;
    }).join('');
}

function toggleCampoEntidadUsuario() {
    const rol = document.getElementById('adm_rol')?.value || 'operador';
    const grupo = document.getElementById('grupo-adm-entidad');
    if (grupo) grupo.style.display = (rol === 'externo') ? 'block' : 'none';
}

function abrirModalUsuario(nombreUsuario) {
    const u = nombreUsuario ? ADMIN_USUARIOS.find(x => x.usuario === nombreUsuario) : null;
    document.getElementById('titulo-modal-usuario').innerText = u ? `✏️ Editar Usuario: ${u.usuario}` : '👤 Nuevo Usuario';
    document.getElementById('adm_user').value = u ? u.usuario : '';
    document.getElementById('adm_user').readOnly = Boolean(u);
    document.getElementById('adm_rol').value = u ? u.rol : 'operador';
    document.getElementById('adm_entidad').value = u ? (u.entidad || '') : '';
    document.getElementById('adm_pass').value = '';
    document.getElementById('adm-pass-hint').innerText = u ? '(dejar vacío para mantener la actual)' : '(obligatoria)';

    const perms = u ? (u.permisos || []) : ["dashboard", "carga", "consulta"];
    document.querySelectorAll('.chk-perm').forEach(c => { c.checked = perms.includes(c.value); });
    toggleCampoEntidadUsuario();
    document.getElementById('modal-usuario').style.display = 'flex';
}

document.getElementById('form-usuario')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-guardar-usuario');
    btn.innerText = "⏳ Guardando..."; btn.disabled = true;
    const permisos = Array.from(document.querySelectorAll('.chk-perm:checked')).map(c => c.value);
    const payload = {
        accion: "guardar_usuario",
        usuario_actual: SESSION.usuario,
        rol_actual: SESSION.rol,
        usuario: document.getElementById('adm_user').value.trim(),
        clave: document.getElementById('adm_pass').value.trim(),
        rol: document.getElementById('adm_rol').value,
        entidad: document.getElementById('adm_entidad').value.trim().toUpperCase(),
        permisos
    };
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") {
            document.getElementById('modal-usuario').style.display = 'none';
            cargarAdmin();
        } else alert("Error: " + data.mensaje);
    } catch (err) { alert("Error de conexión."); }
    finally { btn.innerText = "💾 Guardar Usuario"; btn.disabled = false; }
});

async function eliminarUsuario(usuario) {
    if (!confirm(`¿Eliminar al usuario "${usuario}"?`)) return;
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ accion: "eliminar_usuario", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol, usuario })
        });
        const data = await res.json();
        if (data.status === "exito") cargarAdmin();
        else alert("Error: " + data.mensaje);
    } catch (e) { alert("Error de conexión."); }
}

function renderizarTiposVentaAdmin() {
    const cont = document.getElementById('admin-lista-tipos');
    if (!cont) return;
    cont.innerHTML = ADMIN_TIPOS_VENTA.map((t, idx) => `
        <span style="display:inline-flex; align-items:center; gap:6px; background:#eff6ff; color:#00205b; border:1px solid #bfdbfe; padding:4px 10px; border-radius:16px; font-size:0.8rem; font-weight:600; margin:3px;">
            ${t} <button type="button" onclick="ADMIN_TIPOS_VENTA.splice(${idx},1); renderizarTiposVentaAdmin();" style="border:none; background:none; color:#dc2626; cursor:pointer; font-weight:bold;">×</button>
        </span>`).join('');
}

function agregarTipoVentaLocal() {
    const inp = document.getElementById('admin-nuevo-tipo');
    const val = inp.value.trim().toUpperCase();
    if (!val) return;
    if (!ADMIN_TIPOS_VENTA.includes(val)) ADMIN_TIPOS_VENTA.push(val);
    inp.value = '';
    renderizarTiposVentaAdmin();
}

async function guardarTiposVentaBackend() {
    const btn = document.getElementById('btn-guardar-tipos');
    btn.innerText = "⏳ Guardando..."; btn.disabled = true;
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({ accion: "guardar_tipos_venta", usuario_actual: SESSION.usuario, rol_actual: SESSION.rol, tipos_venta: ADMIN_TIPOS_VENTA })
        });
        const data = await res.json();
        if (data.status === "exito") {
            poblarTiposVenta(data.tipos_venta);
            alert("✅ Tipos de venta actualizados.");
        } else alert("Error: " + data.mensaje);
    } catch (e) { alert("Error de conexión."); }
    finally { btn.innerText = "💾 Guardar Tipos de Venta"; btn.disabled = false; }
}

// --- COOPERADORES Y ZONAS ---
function renderizarCooperadoresAdmin() {
    const tbody = document.getElementById('tbody-admin-cooperadores');
    if (!tbody) return;
    if (ADMIN_COOPERADORES.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#64748b;">No hay cooperadores registrados aún.</td></tr>';
        return;
    }
    tbody.innerHTML = ADMIN_COOPERADORES.map(c => `
        <tr>
            <td><b>${c.cooperador}</b></td>
            <td style="font-size:0.8rem;">${(c.zonas || []).join(', ') || '—'}</td>
            <td><span style="font-weight:700; color:${c.estatus === 'ACTIVO' ? '#00bb31' : '#dc2626'};">${c.estatus}</span></td>
            <td class="acciones-col"><button type="button" class="btn-tabla btn-editar" onclick="abrirModalCooperador('${c.id}')">✏️</button></td>
        </tr>`).join('');
}

function abrirModalCooperador(idCoop) {
    const c = idCoop ? ADMIN_COOPERADORES.find(x => x.id === idCoop) : null;
    document.getElementById('titulo-modal-cooperador').innerText = c ? `✏️ Editar Cooperador: ${c.cooperador}` : '🗺️ Nuevo Cooperador y Zonas';
    document.getElementById('coop_id').value = c ? c.id : '';
    document.getElementById('coop_nombre').value = c ? c.cooperador : '';
    document.getElementById('coop_estatus').value = c ? c.estatus : 'ACTIVO';

    const grid = document.getElementById('coop-zonas-grid');
    const asignadas = c ? (c.zonas || []) : [];
    grid.innerHTML = ZONAS_VENEZUELA.map(z => `
        <label style="font-size:0.78rem;">
            <input type="checkbox" class="chk-zona-coop" value="${z}" ${asignadas.includes(z) ? 'checked' : ''}> ${z}
        </label>`).join('');

    document.getElementById('modal-cooperador').style.display = 'flex';
}

document.getElementById('form-cooperador')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-guardar-cooperador');
    btn.innerText = "⏳ Guardando..."; btn.disabled = true;
    const zonas = Array.from(document.querySelectorAll('.chk-zona-coop:checked')).map(c => c.value);
    const payload = {
        accion: "guardar_cooperador",
        usuario_actual: SESSION.usuario,
        rol_actual: SESSION.rol,
        id: document.getElementById('coop_id').value,
        cooperador: document.getElementById('coop_nombre').value.trim().toUpperCase(),
        zonas,
        estatus: document.getElementById('coop_estatus').value
    };
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") {
            ADMIN_COOPERADORES = data.cooperadores || [];
            SESSION.cooperadores = ADMIN_COOPERADORES;
            if (typeof poblarDatosComercialesCarga === 'function') poblarDatosComercialesCarga();
            renderizarCooperadoresAdmin();
            document.getElementById('modal-cooperador').style.display = 'none';
        } else alert("Error: " + data.mensaje);
    } catch (err) { alert("Error de conexión."); }
    finally { btn.innerText = "💾 Guardar"; btn.disabled = false; }
});

// --- EJECUTIVOS Y VENDEDORES ---
function renderizarEjecutivosAdmin() {
    const tbody = document.getElementById('tbody-admin-ejecutivos');
    if (!tbody) return;
    if (ADMIN_EJECUTIVOS.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Sin ejecutivos registrados.</td></tr>';
        return;
    }
    tbody.innerHTML = ADMIN_EJECUTIVOS.map(e => `
        <tr>
            <td><b>${e.nombre}</b></td><td>${e.tipo}</td><td>${e.ubicacion}</td>
            <td><span style="font-weight:700; color:${e.estatus === 'ACTIVO' ? '#00bb31' : '#dc2626'};">${e.estatus}</span></td>
            <td class="acciones-col"><button type="button" class="btn-tabla btn-editar" onclick="abrirModalEjecutivo('${e.id}')">✏️</button></td>
        </tr>`).join('');
}

function abrirModalEjecutivo(idEj) {
    const e = idEj ? ADMIN_EJECUTIVOS.find(x => x.id === idEj) : null;
    document.getElementById('titulo-modal-ejecutivo').innerText = e ? `✏️ Editar Ejecutivo` : '👔 Nuevo Ejecutivo / Vendedor';
    document.getElementById('ej_id').value = e ? e.id : '';
    document.getElementById('ej_nombre').value = e ? e.nombre : '';
    document.getElementById('ej_tipo').value = e ? e.tipo : 'COOPERADOR';
    document.getElementById('ej_ubicacion').value = e ? e.ubicacion : '';
    document.getElementById('ej_estatus').value = e ? e.estatus : 'ACTIVO';
    document.getElementById('modal-ejecutivo').style.display = 'flex';
}

document.getElementById('form-ejecutivo')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-guardar-ejecutivo');
    btn.innerText = "⏳ Guardando..."; btn.disabled = true;
    const payload = {
        accion: "guardar_ejecutivo",
        usuario_actual: SESSION.usuario,
        rol_actual: SESSION.rol,
        id: document.getElementById('ej_id').value,
        nombre: document.getElementById('ej_nombre').value.trim().toUpperCase(),
        tipo: document.getElementById('ej_tipo').value,
        ubicacion: document.getElementById('ej_ubicacion').value.trim().toUpperCase(),
        estatus: document.getElementById('ej_estatus').value
    };
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
        const data = await res.json();
        if (data.status === "exito") {
            ADMIN_EJECUTIVOS = data.ejecutivos || [];
            SESSION.ejecutivos = ADMIN_EJECUTIVOS;
            if (typeof poblarDatosComercialesCarga === 'function') poblarDatosComercialesCarga();
            renderizarEjecutivosAdmin();
            document.getElementById('modal-ejecutivo').style.display = 'none';
        } else alert("Error: " + data.mensaje);
    } catch (err) { alert("Error de conexión."); }
    finally { btn.innerText = "💾 Guardar"; btn.disabled = false; }
});

// --- LOGS DE AUDITORÍA ---
async function cargarLogs() {
    try {
        const res = await fetch(GOOGLE_SCRIPT_URL, { method: 'POST', body: JSON.stringify({ accion: "leer_logs" }) });
        const data = await res.json();
        if (data.status === "exito") { ADMIN_LOGS = data.datos || []; renderizarLogs(); }
    } catch (e) {}
}

function renderizarLogs() {
    const tbody = document.getElementById('tbody-admin-logs');
    if (!tbody) return;
    const txt = (document.getElementById('log-filtro-buscar')?.value || '').toLowerCase();
    const mod = document.getElementById('log-filtro-modulo')?.value || '';
    const filtrados = ADMIN_LOGS.filter(l => {
        if (mod && l.modulo !== mod) return false;
        if (txt && !`${l.usuario} ${l.accion} ${l.referencia} ${l.detalle}`.toLowerCase().includes(txt)) return false;
        return true;
    });
    tbody.innerHTML = filtrados.slice(0, 150).map(l => `
        <tr>
            <td style="font-size:0.76rem;">${l.fecha}</td><td><b>${l.usuario}</b></td><td>${l.rol}</td>
            <td>${l.modulo}</td><td style="font-weight:600; color:#005eb8;">${l.accion}</td>
            <td>${l.referencia}</td><td style="font-size:0.78rem;">${l.detalle}</td>
        </tr>`).join('') || '<tr><td colspan="7" style="text-align:center;">Sin registros.</td></tr>';
}
