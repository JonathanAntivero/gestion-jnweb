// Cuentas de cobro: valor en letras y PDF
(() => {
  const C = window.CONFIG;
  const U = ["", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez", "once", "doce", "trece", "catorce", "quince",
    "dieciséis", "diecisiete", "dieciocho", "diecinueve", "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco",
    "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
  const DEC = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
  const CEN = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

  const menorMil = n => {
    if (n === 100) return "cien";
    const r = n % 100;
    const dec = r < 30 ? U[r] : DEC[Math.floor(r / 10)] + (r % 10 ? " y " + U[r % 10] : "");
    return [CEN[Math.floor(n / 100)], dec].filter(Boolean).join(" ");
  };
  // "uno" se acorta delante de mil, millones y pesos
  const corto = s => s.replace(/veintiuno$/, "veintiún").replace(/uno$/, "un");
  const entero = n => {
    if (n === 0) return "cero";
    const partes = [];
    const millones = Math.floor(n / 1e6), miles = Math.floor(n / 1000) % 1000, resto = n % 1000;
    if (millones) partes.push(millones === 1 ? "un millón" : corto(entero(millones)) + " millones");
    if (miles) partes.push(miles === 1 ? "mil" : corto(menorMil(miles)) + " mil");
    if (resto) partes.push(menorMil(resto));
    return partes.join(" ");
  };

  const NOMBRES = { COP: ["peso", "pesos", "moneda corriente"], ARS: ["peso", "pesos", ""], USD: ["dólar", "dólares", ""] };
  function letras(monto) {
    const total = Math.round(monto * 100), n = Math.floor(total / 100), cts = total % 100;
    const [uno, varios, cola] = NOMBRES[C.moneda] || ["", C.moneda, ""];
    const de = n >= 1e6 && n % 1e6 === 0 ? "de " : "";
    let s = `${corto(entero(n))} ${de}${n === 1 ? uno : varios}`;
    if (cts) s += ` con ${corto(entero(cts))} ${cts === 1 ? "centavo" : "centavos"}`;
    return (s + (cola ? " " + cola : "")).toUpperCase();
  }

  const dinero = n => new Intl.NumberFormat(C.idioma, { style: "currency", currency: C.moneda }).format(n).replace(/[  ]/g, " ");
  const numero = n => String(n).padStart(3, "0");
  const fechaLarga = s => new Date(s + "T12:00:00").toLocaleDateString(C.idioma, { day: "numeric", month: "long", year: "numeric" });
  const formato = uri => /^data:image\/png/.test(uri) ? "PNG" : "JPEG";

  // cuenta, cliente y emisor son los registros guardados; logo es un data URL (o null)
  function pdf(cuenta, cliente, emisor, logo) {
    const doc = new jspdf.jsPDF({ unit: "mm", format: "letter" });
    const ancho = doc.internal.pageSize.getWidth(), alto = doc.internal.pageSize.getHeight();
    const x = 22, w = ancho - x * 2;
    let y = 22;
    const salto = h => { if (y + h > alto - 18) { doc.addPage(); y = 22; } };
    const texto = (t, { tam = 11, negrita = false, centro = false, despues = 2 } = {}) => {
      doc.setFont("helvetica", negrita ? "bold" : "normal").setFontSize(tam);
      const h = tam * 0.48;
      for (const linea of doc.splitTextToSize(String(t), w)) {
        salto(h);
        doc.text(linea, centro ? ancho / 2 : x, y, { align: centro ? "center" : "left" });
        y += h;
      }
      y += despues;
    };
    const imagen = (uri, maxW, maxH, izq) => {
      try {
        const p = doc.getImageProperties(uri), k = Math.min(maxW / p.width, maxH / p.height);
        salto(p.height * k);
        doc.addImage(uri, formato(uri), izq, y, p.width * k, p.height * k);
        return p.height * k;
      } catch { return 0; }
    };

    if (logo) imagen(logo, 40, 20, x);
    doc.setFont("helvetica", "normal").setFontSize(10);
    doc.text(`${emisor.ciudad}, ${fechaLarga(cuenta.fecha)}`, ancho - x, y + 6, { align: "right" });
    y += 34;
    texto(`CUENTA DE COBRO N.° ${numero(cuenta.numero)}`, { tam: 15, negrita: true, centro: true, despues: 10 });
    texto(cliente.nombre.toUpperCase(), { tam: 12, negrita: true, centro: true, despues: 1 });
    if (cliente.documento) texto(`NIT / C.C. ${cliente.documento}`, { centro: true });
    y += 5;
    texto("DEBE A:", { negrita: true, centro: true, despues: 5 });
    texto(emisor.nombre.toUpperCase(), { tam: 12, negrita: true, centro: true, despues: 1 });
    texto(`${emisor.tipo_doc} ${emisor.documento}`, { centro: true, despues: 10 });
    texto("LA SUMA DE:", { negrita: true });
    texto(`${letras(cuenta.monto)} (${dinero(cuenta.monto)})`, { despues: 8 });
    texto("POR CONCEPTO DE:", { negrita: true });
    texto(cuenta.concepto, { despues: 8 });
    if (emisor.pago) { texto("DATOS PARA EL PAGO:", { negrita: true }); texto(emisor.pago, { despues: 8 }); }
    if (emisor.nota) texto(emisor.nota, { tam: 9, despues: 8 });

    salto(52);
    texto("Atentamente,", { despues: 3 });
    if (emisor.firma) y += imagen(emisor.firma, 55, 22, x); else y += 20;
    y += 2;
    doc.line(x, y, x + 70, y);
    y += 5;
    texto(emisor.nombre, { negrita: true, despues: 0 });
    texto(`${emisor.tipo_doc} ${emisor.documento}`, { despues: 0 });
    [emisor.telefono, emisor.correo].filter(Boolean).forEach(t => texto(t, { despues: 0 }));
    return doc.output("blob");
  }

  window.Cobros = { letras, pdf, numero };
})();
