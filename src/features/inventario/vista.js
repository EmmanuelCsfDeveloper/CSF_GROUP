import { EN, T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { can, isSuper } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  $$,
  debounce,
  esc,
  fmtN,
  money,
  num,
  sedeN,
} from "../../core/utils.js";
import { invFixStock } from "./correccion-existencias.js";
import { invLoad, invProd, invStock } from "./datos.js";
import { invProductDetail } from "./detalle.js";
import {
  ESTADOS,
  KIND,
  estadoSede,
  filtrar,
  lugar,
  minimo,
  ordenar,
  seVende,
  total,
  unidades,
} from "./filtros.js";
import { invMoveForm, invProductForm } from "./formularios.js";
import { invMovs, leerMovs } from "./movimientos.js";
import { botonesMov, estadoH, ponerEstilos } from "./piezas.js";
import { csvExport } from "../../ui/list.js";
import { msIs, msOpt } from "../../ui/multi-select.js";
import { activarPaginador, paginar } from "../../ui/paginacion.js";

const SIN_FILTROS = { q: "", kind: "", cat: "", ub: "", cond: "", stk: "" };

const articulos = (n) =>
  `${fmtN(n)} ${n === 1 ? T("artículo", "item") : T("artículos", "items")}`;
const uds = (n) =>
  `${fmtN(n)} ${n === 1 ? T("unidad", "unit") : T("unidades", "units")}`;

const TIPO_CORTO = () => ({
  venta: T("Venta", "Retail"),
  interno: T("Interno", "Internal"),
  mixto: T("Mixto", "Mixed"),
  mobiliario: T("Activo", "Asset"),
});

function marco(st) {
  const tab = (k, l) =>
    `<button type="button" data-tab="${k}" class="${st.tab === k ? "on" : ""}" aria-pressed="${st.tab === k}">${l}</button>`;
  return `<div class="iv" data-vista="${st.tab}"><div class="iv-top"><div class="tabs">${tab("stock", T("Existencias", "Stock"))}${tab("mov", T("Movimientos", "Movements"))}</div><div class="iv-acc">${botonesMov()}${can("editCatalog") ? `<button type="button" class="btn pri" data-newp>${ic("plus", 15)} ${T("Artículo", "Item")}</button>` : ""}</div></div><div data-ivc><div class="spin"></div></div></div>`;
}

/* Resumen por tipo; cada tarjeta también filtra y se pueden combinar varias */
function tarjetas(act, st, cx, conCosto) {
  return [
    ["venta", T("Para la venta", "For sale")],
    ["interno", T("Consumo interno / taller", "Internal / shop use")],
    ["mixto", T("Mixtos: venta o taller", "Mixed: sale or shop")],
    ["mobiliario", T("Activos y equipos", "Assets & equipment")],
  ]
    .map(([k, l]) => {
      const ps = act.filter((p) => p.kind === k);
      const valor = (f) =>
        ps.reduce((s, p) => s + Math.max(0, total(p, cx)) * num(f(p)), 0);
      const costo = conCosto ? valor((p) => cx.cost[p.id]) : 0;
      const venta = ps.some(seVende) ? valor((p) => p.price) : 0;
      const on = !!st.kind && msIs(st.kind, k);
      return `<button type="button" data-fk="${k}" aria-pressed="${on}"><span class="l">${l}</span><span class="v">${articulos(ps.length)}</span><span class="s">${uds(unidades(ps, cx))}</span>${costo ? `<span class="s">${T("Costo", "Cost")} <b>${money(costo)}</b></span>` : ""}${venta ? `<span class="s">${T("A precio de venta", "At sale price")} <b>${money(venta)}</b></span>` : ""}</button>`;
    })
    .join("");
}

function estados(L, st, cx, conCosto) {
  return [
    ["", T("Todos", "All")],
    ["stock", T("Con existencias", "In stock")],
    ["out", T("Agotados", "Out of stock"), "red"],
    ["low", T("Bajo el mínimo", "Below minimum"), "amber"],
    ["noprice", T("Para venta sin precio", "For sale without price"), "amber"],
    ...(conCosto ? [["nocost", T("Sin costo", "No cost"), "gris"]] : []),
  ]
    .map(([k, l, c]) => {
      const n = k ? L.filter((p) => ESTADOS[k](p, cx)).length : L.length;
      return `<button type="button" data-stk="${k}" class="${n && c ? c : ""}" aria-pressed="${st.stk === k}" ${n || !k || st.stk === k ? "" : "disabled"}>${l} <b>${fmtN(n)}</b></button>`;
    })
    .join("");
}

function selectores(act, st) {
  const unicos = (L) =>
    [...new Set(L.filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  const cats = unicos(
    act.filter((p) => msIs(st.kind, p.kind)).map((p) => p.cat),
  );
  const ubs = unicos(act.flatMap((p) => Object.values(p.ubicacion || {})));
  /* msOpt conserva una selección múltiple, que no corresponde a ninguna opción suelta */
  const sel = (k, nombre, L) =>
    `<select data-${k} aria-label="${nombre}">${L.map(([v, l]) => `<option value="${esc(v)}" ${st[k] === v ? "selected" : ""}>${esc(l)}</option>`).join("")}${msOpt(st[k])}</select>`;
  const iguales = (L) => L.map((x) => [x, x]);
  return (
    sel("cat", T("Categoría", "Category"), [
      ["", T("Todas las categorías", "All categories")],
      ...iguales(cats),
    ]) +
    sel("ub", T("Ubicación", "Location"), [
      ["", T("Toda ubicación", "Any location")],
      ...iguales(ubs),
    ]) +
    sel("cond", T("Estado", "Condition"), [
      ["", T("Nuevo y usado", "New & used")],
      ["Nuevo", T("Nuevo", "New")],
      ["Usado", T("Usado", "Used")],
    ]) +
    sel("sort", T("Ordenar", "Sort"), [
      ["cat", T("Por categoría", "By category")],
      ["desc", T("Por nombre", "By name")],
      ["qd", T("Mayor cantidad", "Most stock")],
      ["qa", T("Menor cantidad", "Least stock")],
      ["ub", T("Por ubicación", "By location")],
    ])
  );
}

function tabla(filas, todas, st, cx, conCosto) {
  const varias = cx.locs.length > 1;
  /* Con un solo tipo filtrado, repetirlo en cada fila no dice nada */
  const conTipo = !st.kind || st.kind.includes("||");
  const TC = TIPO_CORTO();
  const cant = T("Total", "Total");
  const orden = (k, l, sentido) =>
    `<button type="button" data-ord="${k}">${l}${sentido ? ` <span aria-hidden="true">${sentido === "ascending" ? "↑" : "↓"}</span>` : ""}</button>`;
  const th = (k, l, sentido, c = "") =>
    `<th class="${c}" ${sentido ? `aria-sort="${sentido}"` : ""}>${orden(k, l, sentido)}</th>`;
  const sentidoQ =
    st.sort === "qd" ? "descending" : st.sort === "qa" ? "ascending" : "";
  const sigQ = st.sort === "qd" ? "qa" : "qd";
  const nc = 4 + (conTipo ? 1 : 0) + (varias ? 3 : 1) + (conCosto ? 1 : 0);

  const celda = (l, h, c = "") =>
    `<td data-l="${esc(l)}" class="${c}${h ? "" : " sin"}">${h}</td>`;
  const existencia = (p, l) => {
    const q = invStock(p, l);
    const e = estadoSede(p, l, cx);
    const n = isSuper()
      ? `<button type="button" class="iv-q" data-eq="${esc(p.id)}|${l}" title="${T("Corregir la existencia", "Fix stock")}" aria-label="${T("Corregir la existencia", "Fix stock")}: ${esc(p.desc)}, ${sedeN(l)}, ${fmtN(q)}">${fmtN(q)}</button>`
      : fmtN(q);
    return celda(
      varias ? sedeN(l) : T("Existencia", "Stock"),
      `<span class="${e === "nada" ? "muted" : "b"}">${n}</span>${e === "low" || e === "out" ? `<div>${estadoH(e)}${minimo(p, l) ? ` <small class="muted">${T("mín.", "min")} ${fmtN(minimo(p, l))}</small>` : ""}</div>` : ""}`,
      "num",
    );
  };
  const ubicacion = (p) =>
    cx.locs
      .filter((l) => lugar(p, l))
      .map(
        (l) =>
          `<div>${varias ? `<span class="muted">${l}</span> ` : ""}${esc(lugar(p, l))}</div>`,
      )
      .join("");
  const precio = (p) =>
    num(p.price)
      ? `${money(p.price)}${num(p.maxDisc) ? `<div class="small muted">${T("desc. máx", "max disc.")} ${esc(p.maxDisc)}%</div>` : ""}`
      : ESTADOS.noprice(p, cx)
        ? `<span class="pill amber">${T("Sin precio", "No price")}</span>`
        : "";

  let ultima;
  const cuerpo = filas
    .map((p) => {
      let h = "";
      const c = p.cat || "";
      if (st.sort === "cat" && c !== ultima) {
        ultima = c;
        const g = todas.filter((x) => (x.cat || "") === c);
        h = `<tr class="iv-gr"><th colspan="${nc}" scope="colgroup">${esc(c || T("Sin categoría", "Uncategorized"))} <span>${articulos(g.length)} · ${uds(unidades(g, cx))}</span></th></tr>`;
      }
      const meta = [
        p.code,
        st.sort === "cat" ? "" : p.cat,
        p.subcat,
        p.brand,
        p.unit && p.unit !== "Unidad" ? p.unit : "",
      ]
        .filter(Boolean)
        .join(" · ");
      const app = esc((p.app || []).join(", "));
      return `${h}<tr data-pid="${esc(p.id)}"><td class="iv-ar"><button type="button" class="iv-n">${esc(p.desc || p.code || p.id)}</button>${p.condicion === "Usado" ? ` <span class="pill">${T("Usado", "Used")}</span>` : ""}${meta ? `<div class="small muted">${esc(meta)}</div>` : ""}</td>${conTipo ? celda(T("Tipo", "Type"), esc(TC[p.kind] || p.kind || ""), "small") : ""}${celda(T("Aplicación", "Fitment"), app && `<div class="iv-ap" title="${app}">${app}</div>`, "small")}${celda(T("Ubicación", "Location"), ubicacion(p), "small iv-ub")}${cx.locs.map((l) => existencia(p, l)).join("")}${varias ? celda(cant, `<b>${fmtN(total(p, cx))}</b>`, "num") : ""}${celda(T("Precio venta", "Sale price"), precio(p), "num")}${conCosto ? celda(T("Costo", "Cost"), cx.cost[p.id] != null ? money(cx.cost[p.id]) : "", "num") : ""}</tr>`;
    })
    .join("");
  return `<div class="tbl-wrap"><table class="tbl iv-t"><thead><tr>${th("desc", T("Artículo", "Item"), st.sort === "desc" ? "ascending" : "")}${conTipo ? `<th>${T("Tipo", "Type")}</th>` : ""}<th>${T("Aplicación", "Fitment")}</th>${th("ub", T("Ubicación", "Location"), st.sort === "ub" ? "ascending" : "")}${varias ? cx.locs.map((l) => `<th class="num">${sedeN(l)}</th>`).join("") + th(sigQ, cant, sentidoQ, "num") : th(sigQ, sedeN(cx.locs[0]), sentidoQ, "num")}<th class="num">${T("Precio venta", "Sale price")}</th>${conCosto ? `<th class="num">${T("Costo", "Cost")}</th>` : ""}</tr></thead><tbody>${cuerpo}</tbody></table></div>`;
}

function exportar(rows, cx, conCosto) {
  const K = KIND();
  csvExport(
    "inventario_general",
    [
      { k: "desc", l: ["Artículo", "Item"] },
      { k: "code", l: ["Código", "Code"] },
      {
        k: "kind",
        l: ["Tipo", "Type"],
        csv: (r) => K[r.data.kind] || r.data.kind,
      },
      { k: "cat", l: ["Categoría", "Category"] },
      { k: "subcat", l: ["Subcategoría", "Subcategory"] },
      { k: "brand", l: ["Marca", "Brand"] },
      {
        k: "app",
        l: ["Aplicación", "Fitment"],
        csv: (r) => (r.data.app || []).join(", "),
      },
      {
        k: "ub",
        l: ["Ubicación", "Location"],
        csv: (r) =>
          cx.locs
            .map((l) => lugar(r.data, l))
            .filter(Boolean)
            .join(" / "),
      },
      {
        k: "condicion",
        l: ["Estado", "Condition"],
        csv: (r) => r.data.condicion || "Nuevo",
      },
      ...cx.locs.map((l) => ({
        k: "q" + l,
        l: [sedeN(l), sedeN(l)],
        csv: (r) => invStock(r.data, l),
      })),
      { k: "unit", l: ["Unidad", "Unit"] },
      { k: "price", l: ["Precio venta", "Sale price"] },
      { k: "maxDisc", l: ["Desc. máx %", "Max disc %"] },
      ...(conCosto
        ? [
            {
              k: "cost",
              l: ["Costo", "Cost"],
              csv: (r) => cx.cost[r.data.id] ?? "",
            },
          ]
        : []),
      { k: "notes", l: ["Notas", "Notes"] },
    ],
    rows.map((p) => ({ data: p })),
  );
}

/* Pinta las existencias y devuelve cómo responder a sus propios controles */
function existencias(el, st, inv) {
  const cx = {
    locs: S.sede === "ALL" ? ["MED", "BOG"] : [S.sede],
    stock: invStock,
    cost: inv.cost,
  };
  const conCosto = can("viewCost");
  const act = inv.prods.filter((p) => !p.archived);
  let rows = [];
  let filtrosH = "";
  el.innerHTML = `<div class="iv-ks" role="group" aria-label="${T("Tipo de artículo", "Item type")}" data-ks></div>
  <div class="toolbar iv-fil"><div class="search">${ic("search")}<input data-q aria-label="${T("Buscar artículo", "Search items")}" placeholder="${T("Artículo, código, marca, moto, ubicación…", "Item, code, brand, bike, location…")}" value="${esc(st.q)}"></div><span class="iv-sel" data-sel></span></div>
  <div class="iv-es" role="group" aria-label="${T("Estado de las existencias", "Stock status")}" data-es></div>
  <div class="iv-res"><span class="small muted" role="status" data-res></span><button type="button" class="lk small" data-clr>${T("Quitar filtros", "Clear filters")}</button><button type="button" class="btn sm" data-csv>${ic("dl", 15)} CSV</button></div><div data-lista></div>`;

  const pintar = () => {
    const poner = (k, h) => {
      $(`[data-${k}]`, el).innerHTML = h;
    };
    rows = ordenar(filtrar(act, st, cx), st.sort, cx);
    poner("ks", tarjetas(act, st, cx, conCosto));
    poner("es", estados(filtrar(act, st, cx, "stk"), st, cx, conCosto));
    /* Repintar un selector lo cierra y le quita el foco: solo si cambió algo */
    const f = selectores(act, st);
    if (f !== filtrosH) poner("sel", (filtrosH = f));
    poner("res", `${articulos(rows.length)} · ${uds(unidades(rows, cx))}`);
    $("[data-clr]", el).hidden = !Object.keys(SIN_FILTROS).some((k) => st[k]);
    const pg = paginar("inventario", rows);
    poner(
      "lista",
      rows.length
        ? tabla(pg.filas, rows, st, cx, conCosto) + pg.html
        : `<div class="card empty">${act.length ? `<h3>${T("Nada con esos filtros", "Nothing matches")}</h3>${T("Prueba con otra búsqueda o quita los filtros.", "Try another search or clear the filters.")}` : T("Aún no hay artículos en el inventario.", "No items in inventory yet.")}</div>`,
    );
    activarPaginador(el, "inventario", pintar);
  };
  pintar();

  const buscador = $("[data-q]", el);
  buscador.oninput = debounce(() => {
    st.q = buscador.value;
    pintar();
  }, 200);

  /* Tras repintar, el foco vuelve al mismo control */
  const foco = (attr, v) =>
    $$(`[data-${attr}]`, el)
      .find((x) => v == null || x.getAttribute("data-" + attr) === v)
      ?.focus({ preventScroll: true });

  return {
    cambio(t) {
      const k = ["cat", "ub", "cond", "sort"].find((x) =>
        t.matches(`select[data-${x}]`),
      );
      if (!k) return;
      st[k] = t.value;
      pintar();
      foco(k);
    },
    /* true si el clic era de aquí */
    clic(e) {
      const b = e.target.closest("button");
      if (!b) return false;
      const d = b.dataset;
      if ("fk" in d) {
        const v = new Set(st.kind ? st.kind.split("||") : []);
        if (!v.delete(d.fk)) v.add(d.fk);
        st.kind = v.size < 4 ? [...v].join("||") : "";
        st.cat = "";
        pintar();
        foco("fk", d.fk);
      } else if ("stk" in d) {
        st.stk = st.stk === d.stk ? "" : d.stk;
        pintar();
        foco("stk", d.stk);
      } else if ("ord" in d) {
        const i = $$("[data-ord]", el).indexOf(b);
        /* Un segundo clic en nombre o ubicación vuelve al orden por categoría */
        st.sort = st.sort === d.ord ? "cat" : d.ord;
        pintar();
        $$("[data-ord]", el)[i]?.focus({ preventScroll: true });
      } else if ("clr" in d) {
        Object.assign(st, SIN_FILTROS);
        buscador.value = "";
        pintar();
        buscador.focus({ preventScroll: true });
      } else if ("csv" in d) exportar(rows, cx, conCosto);
      else return false;
      return true;
    },
  };
}

async function viewInventario(el) {
  ponerEstilos();
  /* Otras secciones pueden abrir una pestaña dejando aquí un estado incompleto */
  const st = (S.params.inv = Object.assign(S.params.inv || {}, {
    ...SIN_FILTROS,
    tab: "stock",
    sort: "cat",
    mq: "",
    mt: "",
    ...S.params.inv,
  }));
  const tab = st.tab;
  let lista = null;
  const recargar = () => viewInventario(el);
  el.onchange = (e) => lista?.cambio(e.target);
  el.onclick = (e) => {
    const t = e.target.closest("[data-tab]");
    if (t) {
      if (t.dataset.tab === st.tab) return;
      st.tab = t.dataset.tab;
      recargar();
      return;
    }
    if (lista?.clic(e)) return;
    if (!S.inv) return;
    const eq = e.target.closest("[data-eq]");
    if (eq) {
      const [pid, l] = eq.dataset.eq.split("|");
      return invFixStock(invProd(pid), l, recargar);
    }
    const b = e.target.closest("[data-mvn]");
    if (b) return invMoveForm(b.dataset.mvn, null, recargar);
    if (e.target.closest("[data-newp]")) return invProductForm(null, recargar);
    const r = e.target.closest("[data-pid]");
    const p = r && invProd(r.dataset.pid);
    if (p) invProductDetail(p, recargar);
  };

  /* Al refrescar la misma pestaña se deja lo que hay hasta tener lo nuevo: sin parpadeo */
  if ($(".iv", el)?.dataset.vista !== tab) el.innerHTML = marco(st);
  const [inv, movs] = await Promise.all([
    invLoad(),
    tab === "mov" ? leerMovs() : null,
  ]);
  if (!el.isConnected || st.tab !== tab) return;
  const cuerpo = $("[data-ivc]", el);
  if (movs) invMovs(cuerpo, st, movs);
  else lista = existencias(cuerpo, st, inv);
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installInventarioVista() {
  Object.assign(EN, { Usado: "Used" });
}

export { viewInventario, installInventarioVista };
