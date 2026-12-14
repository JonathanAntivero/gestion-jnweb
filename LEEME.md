# Gestión de clientes (plantilla)

Incluye: clientes, presupuestos, pagos (anticipos y abonos), gastos por trabajo (materiales, transporte, etc.),
ganancia estimada, calendario de visitas y cuentas de cobro en PDF.

## Cuentas de cobro
- Primero completar "Ajustes > Mis datos de cobro" (la firma es opcional). Esos datos no se escriben en el código.
- Crear desde la pestaña "Cobros" o desde un presupuesto ("Cuenta de cobro").
- "Enviar" abre el menú de compartir del celular; si el navegador no lo permite, descarga el PDF.
- La cuenta de cobro no reemplaza a la factura electrónica para quien está obligado a facturar.
- El PDF usa jsPDF 4.2.1 (licencia MIT), incluido en `lib/`.

## 1. Probar la demo
Descomprimir y abrir `index.html`. Los datos son ficticios y quedan solo en ese navegador.
No cargar datos reales en modo demo.

## 2. Personalizar para una empresa (todo en `config.js`)
- `empresa`: nombre que aparece arriba, en el ingreso y en el presupuesto impreso.
- `logo`: copiar el archivo a esta carpeta (ej. `logo.png`, de unos 300 px de ancho, fondo transparente o blanco)
  y escribir `logo: "logo.png"`. Si queda vacío se muestra el espacio "TU LOGO".
- `color`, `moneda`, `idioma`, `prefijoPais`, `servicios` y `categoriasGasto`.
- `creditos`: línea discreta "Sistema desarrollado por ..." al pie. Con `texto: ""` se oculta.
- Opcional: cambiar los íconos `icon-192.png` y `icon-512.png` (los de la app instalada) y el nombre en `manifest.json`.

## 3. Pasar a datos reales (Supabase)
1. Crear un proyecto en supabase.com (uno por empresa).
2. SQL Editor: pegar y ejecutar `supabase.sql`.
3. Authentication: desactivar el registro público de usuarios y crear el usuario en Users.
4. Autorizarlo con el `insert` que está al final de `supabase.sql`.
5. Copiar la URL del proyecto y la clave pública (anon / publishable) en `config.js`.
   Nunca usar la clave `service_role` / secret.

## 4. Publicar e instalar
Subir la carpeta a un hosting con HTTPS (revisar condiciones y precios del plan para uso comercial).
En el celular: abrir el enlace > menú del navegador > "Instalar app" o "Agregar a pantalla de inicio".
Para ver o guardar datos se necesita internet (en modo real).

## Notas
- El presupuesto impreso/PDF no muestra gastos ni ganancia: es para el cliente final.
- Ajustes > "Datos en Excel": descarga clientes, presupuestos, pagos, gastos y visitas en archivos .csv que se abren con Excel o Google Sheets.
- Ajustes > "Descargar copia": guarda un archivo .json con todos los datos. "Importar copia" lo vuelve a cargar: agrega o actualiza
  datos por su identificador, pero no borra lo que ya está cargado. Se puede repetir sin duplicar. Sirve para restaurar datos borrados.
- Las copias y los .csv contienen datos de clientes: guardarlos en un lugar privado y no subirlos a repositorios públicos.
