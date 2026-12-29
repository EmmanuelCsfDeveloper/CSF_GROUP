import { EN, T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { can, isSuper } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  debounce,
  esc,
  fmtN,
  money,
  norm,
  num,
  sedeN,
} from "../../core/utils.js";
import { invFixStock } from "./correccion-existencias.js";
import { invLoad, invProd, invStock } from "./datos.js";
import { invMovs, invProductDetail } from "./detalle.js";
import { invMoveForm, invProductForm } from "./formularios.js";
import { csvExport } from "../../ui/list.js";
import { msIs, msOpt } from "../../ui/multi-select.js";

const KIND = () => ({
  interno: T("Consumo interno", "Internal use"),
  venta: T("Venta al público", "Retail"),
  mixto: T("Mixto (venta o taller)", "Mixed"),
  mobiliario: T("Activo / equipo", "Asset / equipment"),
});

async function viewInventario(el) {
  if (!S.inv || S.inv.stale) el.innerHTML = '<div class="spin"></div>';
  const inv = await invLoad();
  const st =
    S.params.inv ||
    (S.params.inv = {
      q: "",
      kind: "",
      cat: "",
      tab: "stock",
      ub: "",
      cond: "",
      stk: "",
      sort: "cat",
    });
  const locs = S.sede === "ALL" ? ["MED", "BOG"] : [S.sede];
  const K = KIND();
  const showCost = can("viewCost");
  let h = `<div class="tabs"><button data-tab="stock" class="${st.tab === "stock" ? "on" : ""}">${T("Existencias", "Stock")}</button><button data-tab="mov" class="${st.tab === "mov" ? "on" : ""}">${T("Movimientos", "Movements")}</button></div>`;
  if (st.tab === "mov") {
    el.innerHTML = h + "<div data-mv></div>";
    el.onclick = (e) => {
      const t = e.target.closest("[data-tab]");
      if (t) {
        st.tab = t.dataset.tab;
        viewInventario(el);
      }
    };
    el.onchange = null;
    return invMovs($("[data-mv]", el));
  }
  const act = inv.prods.filter((p) => !p.archived);
  const qty = (p) => locs.reduce((s, l) => s + invStock(p, l), 0);
  const mins = (p) => locs.reduce((s, l) => s + num((p.min || {})[l]), 0);
  const ub = (p) =>
    locs
      .map((l) => (p.ubicacion || {})[l])
      .filter(Boolean)
      .join(" / ");
  const ubs = [
    ...new Set(
      act.flatMap((p) => Object.values(p.ubicacion || {})).filter(Boolean),
    ),
  ].sort();
  const cats = [
    ...new Set(
      act
        .filter((p) => msIs(st.kind, p.kind))
        .map((p) => p.cat)
        .filter(Boolean),
    ),
  ].sort();
  const isLow = (p) => {
    const q = qty(p),
      m = mins(p);
    return q <= 0 || (m > 0 && q <= m);
  };
  // KPIs by kind
  const kinds = [
    ["venta", T("Para la venta", "For sale")],
    ["interno", T("Consumo interno / taller", "Internal / shop use")],
    ["mixto", T("Mixtos (venta o taller)", "Mixed")],
    [
      "mobiliario",
      T(
        "Activos: mobiliario, herramientas y equipos",
        "Assets: furniture, tools & equipment",
      ),
    ],
  ];
  h += `<div class="grid g4" style="margin-bottom:10px">${kinds
    .map(([k, l]) => {
      const ps = act.filter((p) => p.kind === k);
      const u = ps.reduce((s, p) => s + Math.max(0, qty(p)), 0);
      const v = showCost
        ? ps.reduce((s, p) => s + Math.max(0, qty(p)) * num(inv.cost[p.id]), 0)
        : 0;
      const pv =
        k === "venta" || k === "mixto"
          ? ps.reduce((s, p) => s + Math.max(0, qty(p)) * num(p.price), 0)
          : 0;
      return `<div class="card kpi" data-fk="${k}" style="cursor:pointer;${st.kind === k ? "outline:2px solid var(--black);outline-offset:-1px" : ""}"><div class="l">${l}</div><div class="v">${fmtN(u)}</div><div class="s">${ps.length} ${T("artículos", "items")}${showCost && v ? ` · ${T("costo", "cost")} ${money(v)}` : ""}${pv ? ` · ${T("a precio de venta", "at sale price")} ${money(pv)}` : ""}</div></div>`;
    })
    .join("")}</div>`;
  const low = act.filter((p) => isLow(p) && qty(p) <= 0).length,
    under = act.filter((p) => isLow(p) && qty(p) > 0).length,
    noPrice = act.filter(
      (p) => ["venta", "mixto"].includes(p.kind) && !num(p.price) && qty(p) > 0,
    ).length,
    noCost = showCost
      ? act.filter((p) => inv.cost[p.id] == null && qty(p) > 0).length
      : 0;
  h += `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">${[["out", T("Agotados", "Out of stock"), low, "red"], ["low", T("Bajo el mínimo", "Below minimum"), under, "amber"], ["noprice", T("Para venta sin precio", "For sale without price"), noPrice, "amber"], ...(showCost ? [["nocost", T("Sin costo registrado", "No cost recorded"), noCost, ""]] : [])].map(([k, l, n, c]) => `<button class="pill ${st.stk === k ? "dark" : c}" data-stk="${k}" style="border:0;cursor:pointer;padding:5px 11px">${l}: ${n}</button>`).join("")}${st.stk || st.kind ? `<button class="btn sm ghost" data-clr>${T("Quitar filtros", "Clear filters")}</button>` : ""}</div>`;
  let rows = act;
  if (st.kind) rows = rows.filter((p) => msIs(st.kind, p.kind));
  if (st.cat) rows = rows.filter((p) => msIs(st.cat, p.cat));
  if (st.ub)
    rows = rows.filter((p) =>
      String(st.ub)
        .split("||")
        .some((u) => Object.values(p.ubicacion || {}).includes(u)),
    );
  if (st.cond) rows = rows.filter((p) => (p.condicion || "Nuevo") === st.cond);
  if (st.stk === "out") rows = rows.filter((p) => qty(p) <= 0);
  if (st.stk === "low") rows = rows.filter((p) => isLow(p) && qty(p) > 0);
  if (st.stk === "noprice")
    rows = rows.filter(
      (p) => ["venta", "mixto"].includes(p.kind) && !num(p.price) && qty(p) > 0,
    );
  if (st.stk === "nocost")
    rows = rows.filter((p) => inv.cost[p.id] == null && qty(p) > 0);
  if (st.stk === "stock") rows = rows.filter((p) => qty(p) > 0);
  if (st.q) {
    const q = norm(st.q);
    rows = rows.filter((p) =>
      norm(
        [
          p.desc,
          p.code,
          p.brand,
          p.cat,
          p.subcat,
          (p.app || []).join(" "),
          ub(p),
          p.notes,
        ].join(" "),
      ).includes(q),
    );
  }
  const sorts = {
    cat: (a, b) =>
      String(a.cat || "zzzz").localeCompare(String(b.cat || "zzzz"), "es") ||
      String(a.desc).localeCompare(b.desc, "es", { numeric: true }),
    desc: (a, b) =>
      String(a.desc).localeCompare(b.desc, "es", { numeric: true }),
    qd: (a, b) => qty(b) - qty(a),
    qa: (a, b) => qty(a) - qty(b),
    ub: (a, b) =>
      ub(a).localeCompare(ub(b)) || String(a.desc).localeCompare(b.desc),
  };
  rows.sort(sorts[st.sort] || sorts.cat);
  h += `<div class="toolbar"><div class="search">${ic("search")}<input data-q placeholder="${T("Buscar artículo, código, marca, moto, ubicación…", "Search item, code, brand, bike, location…")}" value="${esc(st.q)}"></div>
  <select data-kind><option value="">${T("Todos los tipos", "All types")}</option>${msOpt(st.kind)}${Object.entries(
    K,
  )
    .map(
      ([k, v]) =>
        `<option value="${k}" ${st.kind === k ? "selected" : ""}>${v}</option>`,
    )
    .join("")}</select>
  <select data-cat><option value="">${T("Todas las categorías", "All categories")}</option>${msOpt(st.cat)}${cats.map((c) => `<option ${st.cat === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
  <select data-ub><option value="">${T("Toda ubicación", "Any location")}</option>${msOpt(st.ub)}${ubs.map((u) => `<option ${st.ub === u ? "selected" : ""}>${esc(u)}</option>`).join("")}</select>
  <select data-cond><option value="">${T("Nuevo y usado", "New & used")}</option><option ${st.cond === "Nuevo" ? "selected" : ""} value="Nuevo">${T("Nuevo", "New")}</option><option ${st.cond === "Usado" ? "selected" : ""} value="Usado">${T("Usado", "Used")}</option></select>
  <select data-sort><option value="cat" ${st.sort === "cat" ? "selected" : ""}>${T("Por categoría", "By category")}</option><option value="desc" ${st.sort === "desc" ? "selected" : ""}>${T("Por nombre", "By name")}</option><option value="qd" ${st.sort === "qd" ? "selected" : ""}>${T("Mayor cantidad", "Most stock")}</option><option value="qa" ${st.sort === "qa" ? "selected" : ""}>${T("Menor cantidad", "Least stock")}</option><option value="ub" ${st.sort === "ub" ? "selected" : ""}>${T("Por ubicación", "By location")}</option></select>
  <div class="sp"></div><span class="small muted">${rows.length} ${T("artículos", "items")} · ${fmtN(rows.reduce((s, p) => s + Math.max(0, qty(p)), 0))} ${T("unidades", "units")}</span><button class="btn sm" data-csv>${ic("dl", 15)} CSV</button></div>
  <div class="toolbar" style="margin-top:-6px">${can("consume") ? `<button class="btn" data-mvn="consumo">${ic("wrench", 15)} ${T("Consumo taller", "Shop use")}</button>` : ""}${can("sell") ? `<button class="btn" data-mvn="venta">${ic("tag", 15)} ${T("Venta", "Sale")}</button>` : ""}${can("receive") ? `<button class="btn" data-mvn="entrada">${ic("dl", 15)} ${T("Entrada", "Receive")}</button>` : ""}${can("transfer") ? `<button class="btn" data-mvn="traslado">${ic("swap", 15)} ${T("Traslado", "Transfer")}</button>` : ""}${can("adjust") ? `<button class="btn" data-mvn="ajuste">${T("Ajuste / conteo", "Adjust / count")}</button>` : ""}<div class="sp"></div>${can("editCatalog") ? `<button class="btn pri" data-newp>${ic("plus", 15)} ${T("Artículo", "Item")}</button>` : ""}</div>`;
  if (!rows.length)
    h += `<div class="card empty">${T("Sin artículos con estos filtros.", "No items with these filters.")}</div>`;
  else {
    let lastCat = null;
    const nc = 4 + locs.length + 3 + (showCost ? 1 : 0);
    h += `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Artículo", "Item")}</th><th>${T("Tipo", "Type")}</th><th>${T("Aplicación", "Fitment")}</th><th>${T("Ubicación", "Location")}</th>${locs.map((l) => `<th class="num">${sedeN(l)}</th>`).join("")}<th>${T("Estado", "Condition")}</th><th class="num">${T("Precio venta", "Sale price")}</th><th class="num">${T("Desc. máx", "Max disc.")}</th>${showCost ? `<th class="num">${T("Costo", "Cost")}</th>` : ""}</tr></thead><tbody>`;
    for (const p of rows) {
      if (st.sort === "cat" && p.cat !== lastCat) {
        lastCat = p.cat;
        const cr = rows.filter((x) => x.cat === p.cat);
        h += `<tr style="cursor:default"><td colspan="${nc}" style="background:#f6f6f6;font:700 13px var(--fd);letter-spacing:.3px;text-transform:uppercase">${esc(p.cat || T("Sin categoría", "Uncategorized"))} <span class="muted small" style="text-transform:none;font-family:var(--fb);font-weight:500">· ${cr.length} ${T("artículos", "items")} · ${fmtN(cr.reduce((s, x) => s + Math.max(0, qty(x)), 0))} ${T("unidades", "units")}</span></td></tr>`;
      }
      h += `<tr data-pid="${p.id}"><td><b>${esc(p.desc)}</b><div class="small muted">${esc([p.code, p.subcat, p.brand, p.unit && p.unit !== "Unidad" ? p.unit : ""].filter(Boolean).join(" · "))}</div></td><td><span class="pill">${esc(K[p.kind] || p.kind || "")}</span></td><td class="small">${esc((p.app || []).join(", "))}</td><td class="small">${esc(ub(p))}</td>${locs
        .map((l) => {
          const q = invStock(p, l),
            mn = num((p.min || {})[l]);
          return `<td class="num" ${isSuper() ? `data-eq="${p.id}|${l}" title="${T("Clic para corregir la existencia", "Click to fix stock")}" style="cursor:pointer"` : ""}>${q <= 0 && !mn && !(p.ubicacion || {})[l] ? `<span class="muted">0</span>` : `<b class="${(mn > 0 && q <= mn) || q <= 0 ? "r" : ""}">${fmtN(q)}</b>`}</td>`;
        })
        .join(
          "",
        )}<td>${p.condicion === "Usado" ? `<span class="pill amber">${T("Usado", "Used")}</span>` : `<span class="pill green">${T("Nuevo", "New")}</span>`}</td><td class="num">${p.price ? money(p.price) : ""}</td><td class="num">${p.maxDisc ? p.maxDisc + "%" : ""}</td>${showCost ? `<td class="num">${inv.cost[p.id] != null ? money(inv.cost[p.id]) : ""}</td>` : ""}</tr>`;
    }
    h += "</tbody></table></div>";
  }
  el.innerHTML = h;
  const qi = $("[data-q]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    viewInventario(el).then(() => {
      const n = $("[data-q]", el);
      if (n) {
        n.focus();
        n.setSelectionRange(n.value.length, n.value.length);
      }
    });
  }, 300);
  el.onchange = (e) => {
    const t = e.target;
    for (const k of ["kind", "cat", "ub", "cond", "sort"])
      if (t.matches(`[data-${k}]`)) {
        st[k] = t.value;
        if (k === "kind") st.cat = "";
        return viewInventario(el);
      }
  };
  el.onclick = (e) => {
    const t = e.target.closest("[data-tab]");
    if (t) {
      st.tab = t.dataset.tab;
      viewInventario(el);
      return;
    }
    const fk = e.target.closest("[data-fk]");
    if (fk) {
      st.kind = st.kind === fk.dataset.fk ? "" : fk.dataset.fk;
      st.cat = "";
      return viewInventario(el);
    }
    const sk = e.target.closest("[data-stk]");
    if (sk) {
      st.stk = st.stk === sk.dataset.stk ? "" : sk.dataset.stk;
      return viewInventario(el);
    }
    if (e.target.closest("[data-clr]")) {
      Object.assign(st, {
        kind: "",
        cat: "",
        ub: "",
        cond: "",
        stk: "",
        q: "",
      });
      return viewInventario(el);
    }
    if (e.target.closest("[data-csv]"))
      return csvExport(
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
            csv: (r) => ub(r.data),
          },
          {
            k: "condicion",
            l: ["Estado", "Condition"],
            csv: (r) => r.data.condicion || "Nuevo",
          },
          ...locs.map((l) => ({
            k: "q" + l,
            l: [sedeN(l), sedeN(l)],
            csv: (r) => invStock(r.data, l),
          })),
          { k: "unit", l: ["Unidad", "Unit"] },
          { k: "price", l: ["Precio venta", "Sale price"] },
          { k: "maxDisc", l: ["Desc. máx %", "Max disc %"] },
          ...(showCost
            ? [
                {
                  k: "cost",
                  l: ["Costo", "Cost"],
                  csv: (r) => inv.cost[r.data.id] ?? "",
                },
              ]
            : []),
          { k: "notes", l: ["Notas", "Notes"] },
        ],
        rows.map((p) => ({ data: p })),
      );
    const eq = e.target.closest("[data-eq]");
    if (eq) {
      const [pid, l] = eq.dataset.eq.split("|");
      return invFixStock(invProd(pid), l, () => viewInventario(el));
    }
    const b = e.target.closest("[data-mvn]");
    if (b) return invMoveForm(b.dataset.mvn, null, () => viewInventario(el));
    if (e.target.closest("[data-newp]"))
      return invProductForm(null, () => viewInventario(el));
    const r = e.target.closest("[data-pid]");
    if (r) invProductDetail(invProd(r.dataset.pid), () => viewInventario(el));
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installInventarioVista() {
  Object.assign(EN, { Usado: "Used" });
}

export { KIND, viewInventario, installInventarioVista };
