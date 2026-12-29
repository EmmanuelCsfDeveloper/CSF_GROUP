import { T } from "../core/i18n.js";

/* Nombre accesible de los campos que en pantalla se entienden por su posición (filtros, casillas de
   una tabla, campos con el rótulo al lado): sin él, un lector de pantalla solo dice "lista". */
const NOMBRES = () => ({
  ord: T("Ordenar por", "Sort by"),
  sort: T("Ordenar por", "Sort by"),
  rmord: T("Ordenar por", "Sort by"),
  cond: T("Nuevo o usado", "New or used"),
  cmp: T("Comparar con", "Compare with"),
  fy: T("Año", "Year"),
  y: T("Año", "Year"),
  fi: T("Periodo", "Period"),
  month: T("Mes", "Month"),
  pmonth: T("Mes", "Month"),
  ym: T("Mes", "Month"),
  rym: T("Mes", "Month"),
  rmym: T("Mes", "Month"),
  day: T("Día", "Day"),
  d1: T("Desde", "From"),
  d2: T("Hasta", "To"),
  all: T("Seleccionar todos", "Select all"),
  allg: T("Seleccionar todos", "Select all"),
});

let _id = 0;

function nombrar(c, nombres) {
  if (c.labels && c.labels.length) return;
  const f = c.closest(".f");
  const rotulo = f && f.querySelector("label");
  if (rotulo && rotulo.textContent.trim()) {
    rotulo.id = rotulo.id || "et" + ++_id;
    c.setAttribute("aria-labelledby", rotulo.id);
    return;
  }
  const k = Object.keys(c.dataset).find((x) => nombres[x]);
  let n = k && nombres[k];
  if (!n && c.type === "checkbox") {
    const fila = c.closest("tr");
    const texto = fila ? fila.innerText.replace(/\s+/g, " ").trim() : "";
    n = T("Seleccionar", "Select") + " " + texto.slice(0, 60);
  }
  /* En los filtros la primera opción dice de qué tratan: "Todos los estados" */
  if (!n && c.tagName === "SELECT" && c.options[0])
    n = c.options[0].textContent.trim();
  if (n) c.setAttribute("aria-label", n.trim());
}

function etiquetar() {
  const nombres = NOMBRES();
  document
    .querySelectorAll(
      ":is(input,select,textarea):not([aria-label],[aria-labelledby],[title],[placeholder],[type=hidden])",
    )
    .forEach((c) => nombrar(c, nombres));
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installUiEtiquetas() {
  let pendiente = 0;
  new MutationObserver(() => {
    pendiente =
      pendiente ||
      requestAnimationFrame(() => {
        pendiente = 0;
        etiquetar();
      });
  }).observe(document.body, { childList: true, subtree: true });
}

export { etiquetar, installUiEtiquetas };
