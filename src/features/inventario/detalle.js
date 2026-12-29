import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { can, isSuper } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import { $, errMsg, esc, fmtN, money, num, sedeN } from "../../core/utils.js";
import { invFixStock } from "./correccion-existencias.js";
import { invLoad, invProd, invStock } from "./datos.js";
import { KIND, estadoSede, lugar, minimo } from "./filtros.js";
import { invMoveForm, invProductForm } from "./formularios.js";
import { movTable } from "./movimientos.js";
import { botonesMov, estadoH, ponerEstilos } from "./piezas.js";
import { closeDrawer, drawer } from "../../ui/modal.js";

function invProductDetail(p, done) {
  ponerEstilos();
  const cx = { locs: ["MED", "BOG"], stock: invStock };
  const sede = (l) => {
    const mn = minimo(p, l);
    return `<div><div class="l">${sedeN(l)}</div><div class="v">${fmtN(invStock(p, l))} ${estadoH(estadoSede(p, l, cx))}</div><div class="s">${[mn ? `${T("Mínimo", "Minimum")} ${fmtN(mn)}` : T("Sin mínimo", "No minimum"), esc(lugar(p, l) || T("Sin ubicación", "No location"))].join(" · ")}</div>${isSuper() ? `<button type="button" class="btn sm" data-fx="${l}">${ic("edit", 13)} ${T("Corregir", "Fix")}</button>` : ""}</div>`;
  };
  const dato = (l, v, ancho) =>
    v
      ? `<div ${ancho ? 'style="grid-column:1/-1"' : ""}><label>${l}</label><span>${v}</span></div>`
      : "";
  const costo = S.inv.cost[p.id];
  const acciones = botonesMov(p);
  const b = document.createElement("div");
  b.innerHTML = `<div class="iv-sd">${cx.locs.map(sede).join("")}</div>
  ${acciones ? `<div class="iv-acc">${acciones}</div>` : ""}
  <div class="kv">${dato(T("Precio de venta", "Sale price"), p.price ? money(p.price) + (num(p.maxDisc) ? ` <small class="muted">${T("desc. máx", "max disc.")} ${esc(p.maxDisc)}%</small>` : "") : "—")}${can("viewCost") ? dato(T("Costo", "Cost"), costo != null ? money(costo) : "—") : ""}${dato(T("Código", "Code"), esc(p.code || p.id))}${dato(T("Tipo", "Type"), esc(KIND()[p.kind] || p.kind))}${dato(T("Categoría", "Category"), esc([p.cat, p.subcat].filter(Boolean).join(" / ")))}${dato(T("Marca", "Brand"), esc(p.brand))}${dato(T("Estado", "Condition"), esc(tr(p.condicion || "Nuevo")))}${dato(T("Unidad", "Unit"), esc(p.unit || "Unidad"))}${dato(T("Aplicación", "Fitment"), esc((p.app || []).join(", ")), 1)}${dato(T("Notas", "Notes"), esc(p.notes), 1)}</div>
  <div class="sec"><h3>${T("Movimientos recientes", "Recent movements")}</h3><div data-mvs><div class="spin"></div></div></div>`;
  drawer(
    esc(p.desc),
    b,
    can("editCatalog")
      ? `<button class="btn sm" data-ed>${ic("edit", 15)} ${T("Editar", "Edit")}</button>`
      : "",
  );
  const ed = $(".drawer [data-ed]");
  if (ed)
    ed.onclick = () => {
      closeDrawer();
      invProductForm(p, done);
    };
  /* Tras un movimiento la ficha se vuelve a abrir con las existencias nuevas */
  const reabrir = async () => {
    closeDrawer();
    await invLoad(true);
    if (done) await done();
    const nuevo = invProd(p.id);
    if (nuevo) invProductDetail(nuevo, done);
  };
  b.onclick = (e) => {
    const fx = e.target.closest("[data-fx]");
    if (fx) return invFixStock(p, fx.dataset.fx, reabrir);
    const mv = e.target.closest("[data-mvn]");
    if (mv) invMoveForm(mv.dataset.mvn, p, reabrir);
  };
  SB.from("movements")
    .select("*")
    .eq("product_id", p.id)
    .order("at", { ascending: false })
    .limit(100)
    .then(({ data, error }) => {
      $("[data-mvs]", b).innerHTML = error
        ? `<div class="notice red">${ic("alert")}<div>${esc(errMsg(error))}</div></div>`
        : movTable(data || []);
    });
}

export { invProductDetail };
