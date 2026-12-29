/* Pantallas que viajan en archivos aparte para que la aplicación abra antes. Solo sirve para
   módulos sin install* y que nadie más importe de forma directa. */
const PENDIENTES = [];

function perezosa(importar, nombre) {
  PENDIENTES.push(importar);
  return async (...a) => (await importar())[nombre](...a);
}

/* Se traen todas en segundo plano: después de publicar una versión nueva, los archivos de la
   anterior ya no existen y una página abierta no podría pedirlos. */
async function traerPerezosas() {
  for (const importar of PENDIENTES.splice(0)) await importar().catch(() => {});
}

export { perezosa, traerPerezosas };
