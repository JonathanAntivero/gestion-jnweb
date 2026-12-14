// Lo único que hay que cambiar para cada empresa
window.CONFIG = {
  empresa: "JN Web - Desarrollo Web",
  color: "#167cb8",
  logo: "fotos/logo2.jpg",               // ej. "logo.png" (copiar el archivo a esta carpeta). Vacío = muestra el espacio "TU LOGO"
  moneda: "COP",          // ARS, COP, USD...
  idioma: "es-CO",          // es-CO, es-AR, en-US...
  prefijoPais: "57",      // para WhatsApp. Números de otro país: escribirlos con + (ej. +54 9 ...)
  servicios: ["Desarrollo Web", "Mejoras web", "Mantenimiento", "Otro"],
  categoriasGasto: ["Hosting", "Dominios", "Base de datos", "", "Otros"],
  // Crédito discreto al pie. Dejar texto vacío ("") para ocultarlo
  creditos: { texto: "JN Web", url: "https://www.jnweb.dev" },
  // Dejar vacío = modo demo (datos ficticios guardados solo en este navegador)
  supabaseUrl: "https://vvjoxgodlkwglhtdorpr.supabase.co/rest/v1/",  
  supabaseKey: "sb_publishable_9MYj3cuU2-ebWEPqMmM8_w__KZXyiJT"    
};
