// Capa de datos: demo (navegador) o Supabase
(() => {
  const C = window.CONFIG;
  const TABLAS = ["clientes", "trabajos", "pagos", "gastos", "visitas", "cuentas", "emisor"];
  const CLAVE = "gestion:" + C.empresa;
  const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c => (c ^ (Math.random() * 16 >> c / 4)).toString(16)));
  const fecha = d => { const f = new Date(); f.setDate(f.getDate() + d); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`; };
  const vacio = () => Object.fromEntries(TABLAS.map(t => [t, []]));

  function ejemplo() {
    const a = nuevoId(), b = nuevoId(), t = nuevoId(), u = nuevoId();
    const cat = C.categoriasGasto;
    return {
      cuentas: [], emisor: [],
      clientes: [
        { id: a, nombre: "Cliente Demo Uno", direccion: "Calle Ficticia 123", telefono: "9 000 000 0001", notas: "" },
        { id: b, nombre: "Cliente Demo Dos", direccion: "Av. Ejemplo 456", telefono: "9 000 000 0002", notas: "" }],
      trabajos: [
        { id: t, cliente_id: a, servicio: C.servicios[0], detalle: "Trabajo de ejemplo", monto: 150000, estado: "confirmado", fecha: fecha(-3) },
        { id: u, cliente_id: b, servicio: C.servicios[1] || C.servicios[0], detalle: "Presupuesto de ejemplo", monto: 80000, estado: "enviado", fecha: fecha(-1) }],
      pagos: [{ id: nuevoId(), trabajo_id: t, tipo: "anticipo", monto: 50000, fecha: fecha(-2), nota: "" }],
      gastos: [
        { id: nuevoId(), trabajo_id: t, categoria: cat[0], descripcion: "Materiales de ejemplo", monto: 30000, fecha: fecha(-2) },
        { id: nuevoId(), trabajo_id: t, categoria: cat[1] || cat[0], descripcion: "Traslado de ejemplo", monto: 5000, fecha: fecha(-2) }],
      visitas: [{ id: nuevoId(), cliente_id: a, fecha: fecha(0), hora: "09:00", nota: "Visita de ejemplo", hecha: false }]
    };
  }

  const demo = {
    esDemo: true,
    db: null,
    async iniciar() {
      try { this.db = JSON.parse(localStorage.getItem(CLAVE)); } catch {}
      if (!this.db) { this.db = ejemplo(); this.persistir(); }
      for (const t of TABLAS) if (!this.db[t]) this.db[t] = [];   // datos guardados con una versión anterior
      return true;
    },
    persistir() { try { localStorage.setItem(CLAVE, JSON.stringify(this.db)); } catch { alert("No se pudo guardar en este navegador."); } },
    async todo() { return structuredClone(this.db); },
    async guardar(tabla, fila) {
      const l = this.db[tabla], i = l.findIndex(x => x.id === fila.id);
      if (i >= 0) l[i] = { ...l[i], ...fila }; else l.push({ ...fila, id: nuevoId() });
      this.persistir();
    },
    async borrar(tabla, id) {
      const d = this.db;
      if (tabla === "clientes") {
        const ids = d.trabajos.filter(t => t.cliente_id === id).map(t => t.id);
        d.pagos = d.pagos.filter(p => !ids.includes(p.trabajo_id));
        d.gastos = d.gastos.filter(g => !ids.includes(g.trabajo_id));
        d.trabajos = d.trabajos.filter(t => t.cliente_id !== id);
        d.visitas = d.visitas.filter(v => v.cliente_id !== id);
        d.cuentas = d.cuentas.filter(c => c.cliente_id !== id);
      }
      if (tabla === "trabajos") {
        d.cuentas.forEach(c => { if (c.trabajo_id === id) c.trabajo_id = null; });
        d.pagos = d.pagos.filter(p => p.trabajo_id !== id);
        d.gastos = d.gastos.filter(g => g.trabajo_id !== id);
      }
      d[tabla] = d[tabla].filter(x => x.id !== id);
      this.persistir();
    },
    async importar(d) {   // agrega o actualiza por id; no borra
      for (const t of TABLAS) for (const r of d[t] || []) {
        const l = this.db[t], i = l.findIndex(x => x.id === r.id);
        if (i >= 0) l[i] = { ...l[i], ...r }; else l.push(r);
      }
      this.persistir();
    },
    reiniciar(sinDatos) { this.db = sinDatos ? vacio() : ejemplo(); this.persistir(); }
  };

  let sb;
  const ok = r => { if (r.error) throw r.error; return r.data; };
  const nube = {
    esDemo: false,
    async iniciar() {
      await new Promise((res, rej) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";
        s.onload = res; s.onerror = () => rej(new Error("Sin conexión a internet."));
        document.head.append(s);
      });
      sb = supabase.createClient(C.supabaseUrl, C.supabaseKey);
      return !!ok(await sb.auth.getSession()).session;
    },
    async entrar(email, password) {
  const r = await sb.auth.signInWithPassword({ email, password });
  console.log("RESPUESTA SUPABASE:", r);
  if (r.error) throw r.error;
  return r.data.session;
},
    async salir() { await sb.auth.signOut(); },
    async todo() {
      const d = {};
      for (const t of TABLAS) {
        d[t] = [];
        for (let i = 0; ; i += 1000) {   // Supabase entrega hasta 1000 filas por consulta
          const parte = ok(await sb.from(t).select("*").order("id").range(i, i + 999));
          d[t].push(...parte);
          if (parte.length < 1000) break;
        }
      }
      return d;
    },
    async guardar(t, fila) { ok(fila.id ? await sb.from(t).update(fila).eq("id", fila.id).select().single() : await sb.from(t).insert(fila)); },
    async borrar(t, id) { ok(await sb.from(t).delete().eq("id", id).select().single()); },
    async importar(d) {   // agrega o actualiza por id; no borra. Se puede repetir si se corta a mitad
      for (const t of TABLAS) for (let i = 0; i < (d[t] || []).length; i += 500) ok(await sb.from(t).upsert(d[t].slice(i, i + 500), { onConflict: "id" }));
    }
  };

  window.Datos = C.supabaseUrl && C.supabaseKey ? nube : demo;
})();
