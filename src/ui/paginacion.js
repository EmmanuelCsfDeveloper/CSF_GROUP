import { T } from "../core/i18n.js";
import { S } from "../core/state.js";
import { LS } from "../core/storage.js";
import { fmtN } from "../core/utils.js";

/* ================= PAGINACIÓN =================
   Un mismo control para todos los listados, con dos formas de uso:
   - paginar() + activarPaginador(): la vista solo pinta las filas de la página. Para los
     listados que pueden tener miles de registros.
   - Automática (installUiPaginacion): cualquier tabla .tbl/.ft o serie de tarjetas larga se
     pagina sola al aparecer. Las filas siguen en el documento, solo se ocultan.
   Los totales, el CSV y la impresión usan siempre todos los registros. */
const TAMANOS = [10, 25, 50, 100, 200];
const TAM_DEF = 25;
/* Listados que comparten pantalla con otra cosa: menos filas mientras no se elija otra cantidad */
const TAM_LISTA = { "reservas-dia": 10 };
const defDe = (lista) => TAM_LISTA[lista] || TAM_DEF;
const LS_TAM = "csf_pag_tam";
const TARJETAS = ".kc,.al,.alert-row,.actrow,[data-trip]";

const PAGINAS = new Map();
const PAG_VENTANAS = new WeakMap();

function leerTamanos() {
  try {
    const x = JSON.parse(LS.getItem(LS_TAM));
    return x && typeof x === "object" ? x : {};
  } catch (_) {
    return {};
  }
}

function tamDe(lista) {
  const n = leerTamanos()[lista];
  return TAMANOS.includes(n) ? n : defDe(lista);
}

function guardarTam(lista, n) {
  try {
    LS.setItem(LS_TAM, JSON.stringify({ ...leerTamanos(), [lista]: n }));
  } catch (_) {
    /* Sin espacio en el navegador: la preferencia no se recuerda */
  }
}

/* Los filtros de cada sección viven en S.params: si cambian, el listado vuelve a la página 1;
   si solo se refresca (p. ej. por la sincronización en vivo), conserva la página. */
function firmaFiltros() {
  const f = { "": S.sede };
  for (const k in S.params)
    f[k] = Object.entries(S.params[k] || {})
      .filter(([, v]) => v !== null && v !== "" && typeof v !== "object")
      .map(([c, v]) => c + "=" + v)
      .sort()
      .join("|");
  return f;
}

/* Un estado que se crea por primera vez (valores por defecto) no es un cambio de filtro. */
function mismosFiltros(antes) {
  const ahora = firmaFiltros();
  return Object.keys(antes).every(
    (k) => !(k in ahora) || antes[k] === ahora[k],
  );
}

/* Páginas a mostrar; 0 representa los puntos suspensivos. */
function numerosPagina(pag, total) {
  const n = [];
  for (let i = 1; i <= total; i++)
    if (i === 1 || i === total || Math.abs(i - pag) <= 1) n.push(i);
    else if (n[n.length - 1] !== 0) n.push(0);
  return n;
}

function calcular(memoria, clave, lista, total) {
  const tam = tamDe(lista);
  const m = memoria.get(clave);
  const paginas = Math.max(1, Math.ceil(total / tam));
  const pag =
    m && mismosFiltros(m.firma) ? Math.min(Math.max(1, m.pag), paginas) : 1;
  return {
    tam,
    pag,
    paginas,
    total,
    desde: (pag - 1) * tam,
    hasta: Math.min(pag * tam, total),
    visible: total > Math.min(tam, defDe(lista)),
  };
}

function controles(p) {
  const b = (n, txt, extra) =>
    `<button type="button" class="btn sm" data-pag-ir="${n}" ${extra}>${txt}</button>`;
  return `<label>${T("Mostrar", "Show")} <select data-pag-tam>${TAMANOS.map((n) => `<option value="${n}" ${n === p.tam ? "selected" : ""}>${n}</option>`).join("")}</select> ${T("por página", "per page")}</label><span class="pag-n">${fmtN(p.desde + 1)}–${fmtN(p.hasta)} ${T("de", "of")} ${fmtN(p.total)}</span>${
    p.paginas > 1
      ? `<nav aria-label="${T("Páginas", "Pages")}">${b(p.pag - 1, "‹", `aria-label="${T("Página anterior", "Previous page")}" ${p.pag === 1 ? "disabled" : ""}`)}${numerosPagina(
          p.pag,
          p.paginas,
        )
          .map((n) =>
            n
              ? b(n, fmtN(n), n === p.pag ? 'aria-current="page"' : "")
              : "<span>…</span>",
          )
          .join(
            "",
          )}${b(p.pag + 1, "›", `aria-label="${T("Página siguiente", "Next page")}" ${p.pag === p.paginas ? "disabled" : ""}`)}</nav>`
      : ""
  }`;
}

/* Al cambiar de página se vuelve al comienzo del listado si quedó fuera de la vista. */
function mostrarInicio(el) {
  if (!el) return;
  const y = el.getBoundingClientRect().top;
  if (y < 80 || y > window.innerHeight - 150)
    el.scrollIntoView({ block: "start" });
}

function conectar(barra, memoria, clave, lista, alCambiar) {
  const ir = (pag) => {
    memoria.set(clave, { pag, firma: firmaFiltros() });
    alCambiar();
  };
  /* La sección tiene sus propios manejadores: estos eventos no deben llegarle */
  barra.onclick = (e) => {
    e.stopPropagation();
    const b = e.target.closest("[data-pag-ir]");
    if (b) ir(+b.dataset.pagIr);
  };
  barra.onchange = (e) => {
    e.stopPropagation();
    if (!e.target.matches("[data-pag-tam]")) return;
    const antes = calcular(memoria, clave, lista, Infinity);
    const n = +e.target.value;
    /* Un campo con foco detiene la sincronización en vivo */
    e.target.blur();
    guardarTam(lista, n);
    /* Se queda en la página que contiene el primer registro que se estaba viendo */
    ir(Math.floor(antes.desde / n) + 1);
  };
}

/* Devuelve las filas de la página actual y el HTML del control, que va justo después de la
   tabla. Tras pintar hay que llamar a activarPaginador con la misma clave. */
function paginar(clave, filas) {
  const p = calcular(PAGINAS, clave, clave, filas.length);
  return {
    filas: filas.slice(p.desde, p.hasta),
    html: `<div class="pag" data-pag="${clave}" ${p.visible ? "" : "hidden"}>${p.visible ? controles(p) : ""}</div>`,
  };
}

/* Vuelve a la página 1 aunque se regrese a unos filtros ya vistos */
const reiniciarPaginador = (clave) => PAGINAS.delete(clave);

function activarPaginador(el, clave, repintar) {
  const buscar = () => el.querySelector(`[data-pag="${clave}"]`);
  const barra = buscar();
  if (!barra) return;
  conectar(barra, PAGINAS, clave, clave, async () => {
    await repintar();
    mostrarInicio(buscar()?.previousElementSibling);
  });
}

/* ----- Automática ----- */
function listasLargas() {
  const L = [];
  document
    .querySelectorAll(
      "table.tbl > tbody, table.ft > tbody, .gantt > table > tbody",
    )
    .forEach((tb) => {
      const tabla = tb.parentElement;
      const caja = tabla.parentElement;
      L.push({
        filas: [...tb.children],
        ancla: caja.matches(".tbl-wrap,.gantt") ? caja : tabla,
      });
    });
  document.querySelectorAll(TARJETAS).forEach((c) => {
    if (c.previousElementSibling?.matches(TARJETAS)) return;
    const filas = [];
    for (let x = c; x?.matches(TARJETAS); x = x.nextElementSibling)
      filas.push(x);
    L.push({ filas, ancla: filas[filas.length - 1] });
  });
  return L;
}

/* En una ventana con campos o casillas (formularios, importadores, selección), ocultar filas
   llevaría a guardar datos sin haberlos visto. */
const esFormulario = (fila) => {
  const caja = fila.closest("form,.ov");
  return (
    !!caja &&
    (caja.matches("form") ||
      !!fila.parentElement.querySelector("input,select,textarea"))
  );
};

function paginarPantalla() {
  const usadas = new Set();
  const veces = new Map();
  for (const { filas, ancla } of listasLargas()) {
    const f = filas[0];
    const sig = ancla.nextElementSibling;
    if (!f || sig?.matches("[data-pag]")) continue;
    const mostrarTodo = () =>
      filas.forEach((x) => x.classList.remove("pag-off"));
    if (filas.length <= TAMANOS[0] || esFormulario(f)) {
      mostrarTodo();
      continue;
    }
    const ventana = f.closest(".ov,.drawer");
    if (ventana && !PAG_VENTANAS.has(ventana))
      PAG_VENTANAS.set(ventana, new Map());
    const memoria = ventana ? PAG_VENTANAS.get(ventana) : PAGINAS;
    const lista = [
      S.route,
      ventana ? "v" : "",
      f.tagName,
      Object.keys(f.dataset).sort().join(),
      f.children.length,
    ].join("/");
    const n = (veces.get(lista) || 0) + 1;
    veces.set(lista, n);
    const clave = lista + "#" + n;
    const p = calcular(memoria, clave, lista, filas.length);
    if (!p.visible) {
      mostrarTodo();
      continue;
    }
    filas.forEach((x, i) =>
      x.classList.toggle("pag-off", i < p.desde || i >= p.hasta),
    );
    let barra = sig?.matches("[data-pag-auto]") ? sig : null;
    if (!barra) {
      barra = document.createElement("div");
      barra.className = "pag";
      barra.dataset.pagAuto = "";
      ancla.after(barra);
    }
    usadas.add(barra);
    const html = controles(p);
    if (barra._html !== html) {
      barra._html = html;
      barra.innerHTML = html;
    }
    conectar(barra, memoria, clave, lista, () => {
      paginarPantalla();
      mostrarInicio(
        ancla === filas[filas.length - 1]
          ? filas.find((x) => !x.classList.contains("pag-off"))
          : ancla,
      );
    });
  }
  document.querySelectorAll("[data-pag-auto]").forEach((b) => {
    if (!usadas.has(b)) b.remove();
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installUiPaginacion() {
  const obs = new MutationObserver(() => {
    paginarPantalla();
    /* Descarta los cambios que hizo la propia paginación */
    obs.takeRecords();
  });
  obs.observe(document.body, { childList: true, subtree: true });
}

export {
  numerosPagina,
  paginar,
  activarPaginador,
  reiniciarPaginador,
  installUiPaginacion,
};
