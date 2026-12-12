(() => {
  const C = window.CONFIG, $ = s => document.querySelector(s);
  const app = $("#app"), dlg = $("#dlg");
  let D, vista = "inicio", clienteId = null, busqueda = "", filtro = "";
  const hoyD = new Date();
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const hoy = () => iso(new Date());
  let mes = new Date(hoyD.getFullYear(), hoyD.getMonth(), 1), dia = hoy();
  const e = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $$ = n => new Intl.NumberFormat(C.idioma, { style: "currency", currency: C.moneda }).format(n || 0);
  const f = s => s ? s.split("-").reverse().join("/") : "";
  const cli = id => D.clientes.find(c => c.id === id) || { nombre: "?" };
  const cent = n => Math.round(Number(n || 0) * 100);
  const pagado = t => D.pagos.filter(p => p.trabajo_id === t.id).reduce((a, p) => a + cent(p.monto), 0) / 100;
  const saldo = t => (cent(t.monto) - cent(pagado(t))) / 100;
  const gastosDe = t => D.gastos.filter(g => g.trabajo_id === t.id);
  const totalGastos = t => gastosDe(t).reduce((a, g) => a + cent(g.monto), 0) / 100;
  const ganancia = t => (cent(t.monto) - cent(totalGastos(t))) / 100;
  const ESTADOS = ["pendiente", "enviado", "confirmado", "rechazado"];

  // ---------- Copias de seguridad y exportación ----------
  const COLS = {
    clientes: ["id", "nombre", "direccion", "telefono", "notas"],
    trabajos: ["id", "cliente_id", "servicio", "detalle", "monto", "estado", "fecha"],
    pagos: ["id", "trabajo_id", "tipo", "monto", "fecha", "nota"],
    gastos: ["id", "trabajo_id", "categoria", "descripcion", "monto", "fecha"],
    visitas: ["id", "cliente_id", "fecha", "hora", "nota", "hecha"]
  };
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, FECHA = /^\d{4}-\d{2}-\d{2}$/, HORA = /^\d{2}:\d{2}(:\d{2})?$/;
  function validar(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("El archivo no es una copia válida.");
    const out = {};
    for (const t of Object.keys(COLS)) {
      const arr = raw[t] ?? (t === "gastos" ? [] : undefined);   // las copias viejas no tienen gastos
      if (!Array.isArray(arr)) throw new Error(`El archivo no es una copia válida (falta "${t}").`);
      out[t] = arr.map((r, i) => {
        const err = m => { throw new Error(`${t}, fila ${i + 1}: ${m}`); };
        if (!r || typeof r !== "object") err("dato inválido.");
        const x = {}; for (const c of COLS[t]) x[c] = r[c] === undefined ? null : r[c];
        const txt = (c, req) => { if (x[c] === null || x[c] === "") { if (req) err(`falta ${c}.`); x[c] = null; } else if (typeof x[c] !== "string" || x[c].length > 5000) err(`${c} inválido.`); };
        const num = c => { if (typeof x[c] !== "number" || !isFinite(x[c]) || x[c] <= 0 || x[c] > 1e12) err(`${c} inválido.`); x[c] = Math.round(x[c] * 100) / 100; };
        const fec = c => { if (typeof x[c] !== "string" || !FECHA.test(x[c])) err(`${c} inválida.`); };
        const id = c => { if (typeof x[c] !== "string" || !UUID.test(x[c])) err(`${c} inválido.`); };
        id("id");
        if (t === "clientes") { txt("nombre", 1); txt("direccion"); txt("telefono"); txt("notas"); }
        if (t === "trabajos") { id("cliente_id"); txt("servicio", 1); txt("detalle"); num("monto"); if (!ESTADOS.includes(x.estado)) err("estado inválido."); fec("fecha"); }
        if (t === "pagos") { id("trabajo_id"); txt("tipo", 1); num("monto"); fec("fecha"); txt("nota"); }
        if (t === "gastos") { id("trabajo_id"); txt("categoria", 1); txt("descripcion"); num("monto"); fec("fecha"); }
        if (t === "visitas") { id("cliente_id"); fec("fecha"); if (x.hora !== null && (typeof x.hora !== "string" || !HORA.test(x.hora))) err("hora inválida."); txt("nota"); x.hecha = x.hecha === true; }
        return x;
      });
    }
    // Cada dato debe apuntar a algo que exista (en la copia o ya cargado)
    const ids = (t, extra) => new Set([...out[t].map(r => r.id), ...(extra || []).map(r => r.id)]);
    const cl = ids("clientes", D && D.clientes), tr = ids("trabajos", D && D.trabajos);
    out.trabajos.forEach(r => { if (!cl.has(r.cliente_id)) throw new Error("Hay presupuestos que apuntan a un cliente que no existe."); });
    out.visitas.forEach(r => { if (!cl.has(r.cliente_id)) throw new Error("Hay visitas que apuntan a un cliente que no existe."); });
    ["pagos", "gastos"].forEach(t => out[t].forEach(r => { if (!tr.has(r.trabajo_id)) throw new Error(`Hay ${t} que apuntan a un presupuesto que no existe.`); }));
    return out;
  }
  const numCsv = n => new Intl.NumberFormat(C.idioma, { useGrouping: false, maximumFractionDigits: 2 }).format(n);
  const celda = v => {
    let s = typeof v === "number" ? numCsv(v) : String(v ?? "");
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;   // evita fórmulas en Excel
    return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const csv = (cabecera, filas) => "﻿" + [cabecera, ...filas].map(fila => fila.map(celda).join(";")).join("\r\n");
  function bajar(nombre, contenido, tipo) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([contenido], { type: tipo })); a.download = nombre; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const trab = id => D.trabajos.find(t => t.id === id) || {};
  const EXPORTAR = {
    clientes: () => csv(["Nombre", "Dirección", "Teléfono", "Notas"], D.clientes.map(c => [c.nombre, c.direccion, c.telefono, c.notas])),
    presupuestos: () => csv(["Fecha", "Cliente", "Servicio", "Detalle", "Estado", "Total", "Pagado", "Saldo", "Gastos", "Ganancia estimada"],
      D.trabajos.map(t => [f(t.fecha), cli(t.cliente_id).nombre, t.servicio, t.detalle, t.estado, t.monto, pagado(t), saldo(t), totalGastos(t), ganancia(t)])),
    pagos: () => csv(["Fecha", "Cliente", "Servicio", "Tipo", "Monto", "Nota"], D.pagos.map(p => [f(p.fecha), cli(trab(p.trabajo_id).cliente_id).nombre, trab(p.trabajo_id).servicio, p.tipo, p.monto, p.nota])),
    gastos: () => csv(["Fecha", "Cliente", "Servicio", "Tipo de gasto", "Descripción", "Monto"], D.gastos.map(g => [f(g.fecha), cli(trab(g.trabajo_id).cliente_id).nombre, trab(g.trabajo_id).servicio, g.categoria, g.descripcion, g.monto])),
    visitas: () => csv(["Fecha", "Hora", "Cliente", "Dirección", "Nota", "Hecha"], D.visitas.map(v => [f(v.fecha), (v.hora || "").slice(0, 5), cli(v.cliente_id).nombre, cli(v.cliente_id).direccion, v.nota, v.hecha ? "Sí" : "No"]))
  };

  function logo(clase) {
    const ph = () => { const d = document.createElement("div"); d.className = "logo-ph " + clase; d.textContent = "TU LOGO"; return d; };
    if (!C.logo) return ph();
    const i = new Image(); i.className = "logo " + clase; i.alt = "Logo de " + C.empresa; i.src = C.logo;
    i.onerror = () => i.replaceWith(ph());
    return i;
  }

  const btn = (acc, txt, id = "", cls = "") => `<button class="${cls}" data-acc="${acc}" data-id="${e(id)}">${txt}</button>`;
  const wa = t => { let n = String(t || "").replace(/\D/g, ""); if (!n) return ""; if (!String(t).trim().startsWith("+")) n = C.prefijoPais + n.replace(/^0/, ""); return `<a class="boton sec" target="_blank" rel="noopener" href="https://wa.me/${n}">WhatsApp</a>`; };
  const maps = d => d ? `<a class="boton sec" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(d)}">Mapa</a>` : "";

  const filaVisita = v => { const c = cli(v.cliente_id); return `<article class="${v.hecha ? "hecha" : ""}">
    <div><b>${f(v.fecha)} ${e((v.hora || "").slice(0, 5))}</b> · <a href="#" data-acc="ver" data-id="${e(c.id)}">${e(c.nombre)}</a><br><small>${e(c.direccion)} ${v.nota ? "· " + e(v.nota) : ""}</small></div>
    <div class="acciones">${btn("hecha", v.hecha ? "Reabrir" : "Hecha ✓", v.id)}${maps(c.direccion)}${btn("editVisita", "Editar", v.id, "sec")}</div></article>`; };
  const orden = (a, b) => (a.fecha + (a.hora || "")).localeCompare(b.fecha + (b.hora || ""));
  const lista = (arr, fn, vacio) => arr.length ? arr.map(fn).join("") : `<p class="vacio">${vacio}</p>`;

  const vistas = {
    inicio() {
      const conf = D.trabajos.filter(t => t.estado === "confirmado");
      const porCobrar = conf.reduce((a, t) => a + Math.max(saldo(t), 0), 0);
      const m = hoy().slice(0, 7);
      const cobrado = D.pagos.filter(p => p.fecha.startsWith(m)).reduce((a, p) => a + Number(p.monto), 0);
      const gastado = D.gastos.filter(g => g.fecha.startsWith(m)).reduce((a, g) => a + Number(g.monto), 0);
      const ganEst = conf.reduce((a, t) => a + ganancia(t), 0);
      return `<div class="tarjetas">
        <div><small>Por cobrar</small><b>${$$(porCobrar)}</b></div>
        <div><small>Cobrado este mes</small><b>${$$(cobrado)}</b></div>
        <div><small>Gastos este mes</small><b>${$$(gastado)}</b></div>
        <div><small>Ganancia estimada (confirmados)</small><b>${$$(ganEst)}</b></div>
        <div><small>Esperando respuesta</small><b>${D.trabajos.filter(t => t.estado === "enviado").length}</b></div></div>
        <h2>Próximas visitas</h2>${lista(D.visitas.filter(v => !v.hecha && v.fecha >= hoy()).sort(orden).slice(0, 8), filaVisita, "No hay visitas programadas.")}
        ${D.visitas.some(v => !v.hecha && v.fecha < hoy()) ? `<h2>Atrasadas</h2>${D.visitas.filter(v => !v.hecha && v.fecha < hoy()).sort(orden).map(filaVisita).join("")}` : ""}`;
    },
    clientes() {
      return `<div class="barra"><input id="buscar" placeholder="Buscar nombre, dirección o teléfono" value="${e(busqueda)}">
        <select id="filtro"><option value="">Todos</option>${ESTADOS.map(s => `<option ${s === filtro ? "selected" : ""}>${s}</option>`).join("")}</select>
        ${btn("nuevoCliente", "+ Cliente")}</div><div id="listado">${listado()}</div>`;
    },
    ficha() {
      const c = cli(clienteId);
      const trabajos = D.trabajos.filter(t => t.cliente_id === c.id).sort((a, b) => b.fecha.localeCompare(a.fecha));
      return `${btn("volver", "← Clientes", "", "sec")}
        <h2>${e(c.nombre)}</h2><p>${e(c.direccion)}<br>${e(c.telefono)}<br><small>${e(c.notas)}</small></p>
        <div class="acciones">${wa(c.telefono)}${maps(c.direccion)}${btn("editCliente", "Editar", c.id, "sec")}</div>
        <h3>Presupuestos ${btn("nuevoTrabajo", "+ Nuevo")}</h3>
        ${lista(trabajos, t => `<article class="col ${e(t.estado)}"><div><b>${e(t.servicio)}</b> <span class="est ${e(t.estado)}">${e(t.estado)}</span><br>
          <small>${f(t.fecha)} · ${e(t.detalle)}</small><br>Total ${$$(t.monto)} · Pagado ${$$(pagado(t))} · <b>Saldo ${$$(saldo(t))}</b><br>
          <small class="gan">Gastos ${$$(totalGastos(t))} · <b>Ganancia estimada ${$$(ganancia(t))}</b></small></div>
          ${D.pagos.filter(p => p.trabajo_id === t.id).sort(orden).map(p => `<div class="pago">Pago · ${f(p.fecha)} · ${e(p.tipo)} · ${$$(p.monto)} ${e(p.nota)} ${btn("editPago", "Editar", p.id, "link")}</div>`).join("")}
          ${gastosDe(t).sort(orden).map(g => `<div class="pago gasto">Gasto · ${f(g.fecha)} · ${e(g.categoria)}${g.descripcion ? " · " + e(g.descripcion) : ""} · ${$$(g.monto)} ${btn("editGasto", "Editar", g.id, "link")}</div>`).join("")}
          <div class="acciones">${btn("nuevoPago", "+ Pago", t.id)}${btn("nuevoGasto", "+ Gasto", t.id, "sec")}${btn("pdf", "PDF / Imprimir", t.id, "sec")}${btn("editTrabajo", "Editar / estado", t.id, "sec")}</div></article>`, "Sin presupuestos todavía.")}
        <h3>Visitas ${btn("nuevaVisita", "+ Agendar")}</h3>
        ${lista(D.visitas.filter(v => v.cliente_id === c.id).sort(orden).reverse(), filaVisita, "Sin visitas.")}`;
    },
    calendario() {
      const y = mes.getFullYear(), m = mes.getMonth();
      let celdas = "<span></span>".repeat((new Date(y, m, 1).getDay() + 6) % 7);
      for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
        const k = iso(new Date(y, m, d)), n = D.visitas.filter(v => v.fecha === k).length;
        celdas += `<button class="dia ${k === dia ? "sel" : ""} ${k === hoy() ? "hoy" : ""}" data-acc="dia" data-id="${k}">${d}${n ? `<i>${n}</i>` : ""}</button>`;
      }
      return `<div class="barra centro">${btn("mesAnt", "‹")}<h2>${mes.toLocaleDateString(C.idioma, { month: "long", year: "numeric" })}</h2>${btn("mesSig", "›")}</div>
        <div class="cal">${["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"].map(x => `<small>${x}</small>`).join("")}${celdas}</div>
        <h3>${f(dia)} ${btn("nuevaVisita", "+ Agendar")}</h3>${lista(D.visitas.filter(v => v.fecha === dia).sort(orden), filaVisita, "Nada anotado este día.")}`;
    },
    ajustes() {
      return `<h2>Ajustes</h2>
        <h3>Datos en Excel</h3><p>Descarga tus datos en archivos que se abren con Excel o Google Sheets.</p>
        <div class="acciones">${["clientes", "presupuestos", "pagos", "gastos", "visitas"].map(t => btn("excel", t[0].toUpperCase() + t.slice(1), t, "sec")).join("")}</div>
        <h3>Copia de seguridad</h3><p>Descarga una copia con frecuencia y guardala en un lugar privado. Si algo se pierde, puedes volver a cargarla con "Importar copia": agrega o actualiza datos, pero no borra lo que ya está cargado.</p>
        <div class="acciones">${btn("copia", "Descargar copia")}<label class="boton sec">Importar copia<input type="file" id="archivo" accept=".json,application/json" hidden></label></div>
        ${Datos.esDemo ? `<h3>Demo</h3><div class="acciones">${btn("ejemplo", "Restaurar ejemplo", "", "sec")}${btn("vaciar", "Borrar todo", "", "peligro")}</div>` : ""}`;
    }
  };

  function listado() {
    const q = busqueda.toLowerCase();
    const l = D.clientes.filter(c => [c.nombre, c.direccion, c.telefono].join(" ").toLowerCase().includes(q)
      && (!filtro || D.trabajos.some(t => t.cliente_id === c.id && t.estado === filtro))).sort((a, b) => a.nombre.localeCompare(b.nombre));
    return lista(l, c => `<article><div><b>${e(c.nombre)}</b><br><small>${e(c.direccion)} · ${e(c.telefono)}</small></div>${btn("ver", "Abrir", c.id)}</article>`, "No hay clientes para mostrar.");
  }

  function pintar() {
    app.innerHTML = vistas[vista]();
    document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("sel", b.dataset.vista === (vista === "ficha" ? "clientes" : vista)));
  }
  async function recargar() { D = await Datos.todo(); pintar(); }
  const fallo = err => alert("No se pudo completar: " + (err.message || err));

  // Formulario genérico: campos = [nombre, etiqueta, tipo, opciones, obligatorio]
  function formulario(titulo, tabla, fila, campos) {
    dlg.innerHTML = `<form><h3>${titulo}</h3>${campos.map(([n, et, tipo, op, req]) => {
      const v = fila[n] ?? "", r = req ? "required" : "";
      let c;
      if (tipo === "select") c = `<select name="${n}" ${r}>${op.map(o => { const [val, txt] = Array.isArray(o) ? o : [o, o]; return `<option value="${e(val)}" ${val === v ? "selected" : ""}>${e(txt)}</option>`; }).join("")}</select>`;
      else if (tipo === "area") c = `<textarea name="${n}">${e(v)}</textarea>`;
      else c = `<input name="${n}" type="${tipo}" value="${e(tipo === "time" ? String(v).slice(0, 5) : v)}" ${tipo === "number" ? 'min="0.01" step="0.01"' : ""} ${r}>`;
      return `<label>${et}${c}</label>`;
    }).join("")}<div class="acciones"><button>Guardar</button><button type="button" class="sec" id="cancelar">Cancelar</button>${fila.id ? '<button type="button" class="peligro" id="eliminar">Eliminar</button>' : ""}</div></form>`;
    dlg.showModal();
    $("#cancelar").onclick = () => dlg.close();
    if (fila.id) $("#eliminar").onclick = async () => {
      if (!confirm(tabla === "clientes" ? "Se borrará el cliente con sus presupuestos, pagos, gastos y visitas. ¿Seguro?" : tabla === "trabajos" ? "Se borrará el presupuesto con sus pagos y gastos. ¿Seguro?" : "¿Eliminar este registro?")) return;
      try { await Datos.borrar(tabla, fila.id); dlg.close(); if (tabla === "clientes") vista = "clientes"; await recargar(); } catch (x) { fallo(x); }
    };
    dlg.querySelector("form").onsubmit = async ev => {
      ev.preventDefault();
      const boton = ev.submitter;
      const nueva = { ...fila };
      new FormData(ev.target).forEach((v, k) => nueva[k] = v.trim());
      for (const [n, , tipo] of campos) { if (tipo === "number") nueva[n] = Number(nueva[n]); if (tipo === "time" && !nueva[n]) nueva[n] = null; }
      if (tabla === "pagos") {
        const t = D.trabajos.find(t => t.id === nueva.trabajo_id);
        const disponible = saldo(t) + Number(fila.id ? fila.monto : 0);
        if (nueva.monto > disponible && !confirm("El pago supera el saldo. ¿Guardar igual?")) return;
      }
      if (boton) boton.disabled = true;
      try { await Datos.guardar(tabla, nueva); dlg.close(); await recargar(); }
      catch (x) { fallo(x); if (boton) boton.disabled = false; }
    };
  }
  const fCliente = c => formulario("Cliente", "clientes", c, [["nombre", "Nombre", "text", 0, 1], ["direccion", "Dirección", "text"], ["telefono", "Teléfono", "tel"], ["notas", "Notas", "area"]]);
  const fTrabajo = t => formulario("Presupuesto", "trabajos", t, [["servicio", "Servicio que precisa", "select", [...new Set([...C.servicios, t.servicio].filter(Boolean))], 1], ["detalle", "Detalle de la cotización", "area"], ["monto", "Monto", "number", 0, 1], ["estado", "Estado", "select", ESTADOS], ["fecha", "Fecha", "date", 0, 1]]);
  const fPago = p => formulario("Pago", "pagos", p, [["tipo", "Tipo", "select", ["anticipo", "abono", "pago final"]], ["monto", "Monto", "number", 0, 1], ["fecha", "Fecha", "date", 0, 1], ["nota", "Nota (medio de pago, etc.)", "text"]]);
  const fGasto = g => formulario("Gasto del trabajo", "gastos", g, [["categoria", "Tipo de gasto", "select", [...new Set([...C.categoriasGasto, g.categoria].filter(Boolean))], 1], ["descripcion", "Descripción (ej. 10 bolsas de tierra)", "text"], ["monto", "Monto", "number", 0, 1], ["fecha", "Fecha", "date", 0, 1]]);
  function fVisita(v) {
    if (!D.clientes.length) return alert("Primero cargá un cliente.");
    formulario("Visita", "visitas", v, [["cliente_id", "Cliente", "select", D.clientes.map(c => [c.id, c.nombre]), 1], ["fecha", "Fecha", "date", 0, 1], ["hora", "Hora", "time"], ["nota", "Nota", "text"]]);
  }
  const buscar = (t, id) => D[t].find(x => x.id === id);

  const acciones = {
    ver: id => { clienteId = id; vista = "ficha"; pintar(); scrollTo(0, 0); },
    volver: () => { vista = "clientes"; pintar(); },
    nuevoCliente: () => fCliente({}),
    editCliente: id => fCliente(buscar("clientes", id)),
    nuevoTrabajo: () => fTrabajo({ cliente_id: clienteId, estado: "pendiente", fecha: hoy(), servicio: C.servicios[0] }),
    editTrabajo: id => fTrabajo(buscar("trabajos", id)),
    nuevoPago: id => fPago({ trabajo_id: id, fecha: hoy(), tipo: D.pagos.some(p => p.trabajo_id === id) ? "abono" : "anticipo" }),
    editPago: id => fPago(buscar("pagos", id)),
    nuevoGasto: id => fGasto({ trabajo_id: id, fecha: hoy(), categoria: C.categoriasGasto[0] }),
    editGasto: id => fGasto(buscar("gastos", id)),
    nuevaVisita: () => fVisita({ cliente_id: vista === "ficha" ? clienteId : D.clientes[0]?.id, fecha: vista === "calendario" ? dia : hoy(), hecha: false }),
    editVisita: id => fVisita(buscar("visitas", id)),
    hecha: async id => { const v = buscar("visitas", id); await Datos.guardar("visitas", { ...v, hecha: !v.hecha }); await recargar(); },
    dia: id => { dia = id; pintar(); },
    mesAnt: () => { mes.setMonth(mes.getMonth() - 1); dia = iso(mes); pintar(); },
    mesSig: () => { mes.setMonth(mes.getMonth() + 1); dia = iso(mes); pintar(); },
    pdf: id => {
      // El presupuesto es para el cliente final: no muestra gastos ni ganancia
      const t = buscar("trabajos", id), c = cli(t.cliente_id);
      $("#impresion").innerHTML = `${C.logo ? `<img src="${e(C.logo)}" alt="" style="max-height:70px;max-width:240px">` : ""}<h1>${e(C.empresa)}</h1><h2>Presupuesto</h2><p>Fecha: ${f(t.fecha)}</p><p>Cliente: ${e(c.nombre)}<br>${e(c.direccion)}<br>${e(c.telefono)}</p>
        <p><b>${e(t.servicio)}</b></p><p class="pre">${e(t.detalle)}</p><h2>Total: ${$$(t.monto)}</h2>${pagado(t) ? `<p>Pagado: ${$$(pagado(t))}<br>Saldo: ${$$(saldo(t))}</p>` : ""}`;
      print();
    },
    copia: () => bajar(`copia-${hoy()}.json`, JSON.stringify(D, null, 2), "application/json"),
    excel: tipo => bajar(`${tipo}-${hoy()}.csv`, EXPORTAR[tipo](), "text/csv;charset=utf-8"),
    ejemplo: async () => { if (confirm("Se reemplazan los datos actuales por el ejemplo. ¿Seguro?")) { Datos.reiniciar(false); await recargar(); } },
    vaciar: async () => { if (confirm("Se borran TODOS los datos de la demo. ¿Seguro?")) { Datos.reiniciar(true); await recargar(); } }
  };

  document.addEventListener("click", async ev => {
    const n = ev.target.closest("#nav button");
    if (n) { vista = n.dataset.vista; return pintar(); }
    const b = ev.target.closest("[data-acc]");
    if (b) { ev.preventDefault(); try { await acciones[b.dataset.acc](b.dataset.id); } catch (x) { fallo(x); } }
  });
  app.addEventListener("change", async ev => {
    if (ev.target.id !== "archivo") return;
    const arch = ev.target.files[0]; ev.target.value = "";
    if (!arch) return;
    try {
      if (arch.size > 20e6) throw new Error("El archivo es demasiado grande.");
      let crudo; try { crudo = JSON.parse(await arch.text()); } catch { throw new Error("El archivo no es una copia válida."); }
      const d = validar(crudo);
      const n = Object.values(d).reduce((a, l) => a + l.length, 0);
      if (!confirm(`La copia tiene ${d.clientes.length} clientes, ${d.trabajos.length} presupuestos, ${d.pagos.length} pagos, ${d.gastos.length} gastos y ${d.visitas.length} visitas.\n\nSe agregarán o actualizarán estos datos. No se borra nada de lo que ya está cargado. ¿Continuar?`)) return;
      await Datos.importar(d); await recargar();
      alert(`Listo: se importaron ${n} registros.`);
    } catch (x) { fallo(x); }
  });
  app.addEventListener("input", ev => {
    if (ev.target.id === "buscar") busqueda = ev.target.value;
    else if (ev.target.id === "filtro") filtro = ev.target.value;
    else return;
    $("#listado").innerHTML = listado();
  });

  async function abrir() { $("#nav").hidden = false; $("#salir").hidden = Datos.esDemo; await recargar(); }
  function login() {
    $("#nav").hidden = true; $("#salir").hidden = true;
    app.innerHTML = `<form id="login"><div id="logoGrande"></div><h2>${e(C.empresa)}</h2><label>Correo<input name="email" type="email" required></label><label>Contraseña<input name="clave" type="password" required></label><button>Entrar</button></form>`;
    $("#logoGrande").append(logo("grande"));
    $("#login").onsubmit = async ev => { ev.preventDefault(); const d = new FormData(ev.target); try { await Datos.entrar(d.get("email"), d.get("clave")); await abrir(); } catch (x) { fallo(x); } };
  }
  $("#salir").onclick = async () => { await Datos.salir(); D = null; $("#impresion").innerHTML = ""; login(); };

  document.title = C.empresa + " · Gestión";
  $("#marca").textContent = C.empresa;
  $("#logo").append(logo("peq"));
  $("#modo").textContent = Datos.esDemo ? "" : "";
  if (C.creditos && C.creditos.texto) $("#pie").innerHTML = `Sistema desarrollado por ${C.creditos.url ? `<a href="${e(C.creditos.url)}" target="_blank" rel="noopener">${e(C.creditos.texto)}</a>` : e(C.creditos.texto)}`;
  document.documentElement.style.setProperty("--color", C.color);
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js");
  Datos.iniciar().then(s => s ? abrir() : login()).catch(x => app.textContent = "Error al iniciar: " + x.message);
})();
