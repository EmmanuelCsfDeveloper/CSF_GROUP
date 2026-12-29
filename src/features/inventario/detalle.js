import { staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { can, isSuper } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  errMsg,
  esc,
  fd,
  fdt,
  money,
  plateH,
  sedeN,
} from "../../core/utils.js";
import { invFixStock } from "./correccion-existencias.js";
import { invLoad, invProd, invStock } from "./datos.js";
import { invProductForm } from "./formularios.js";
import { KIND } from "./vista.js";
import { closeDrawer, drawer } from "../../ui/modal.js";

async function invProductDetail(p, done) {
  const { data: mv, error } = await SB.from("movements")
    .select("*")
    .eq("product_id", p.id)
    .order("at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const b = document.createElement("div");
  b.innerHTML = `<div class="kv"><div><label>${T("Código", "Code")}</label><span>${esc(p.code || p.id)}</span></div><div><label>${T("Tipo", "Type")}</label><span>${esc(KIND()[p.kind] || p.kind)}</span></div><div><label>${T("Categoría", "Category")}</label><span>${esc([p.cat, p.subcat].filter(Boolean).join(" / "))}</span></div><div><label>${T("Marca", "Brand")}</label><span>${esc(p.brand || "")}</span></div><div><label>Medellín</label><span><b style="font-size:16px">${invStock(p, "MED")}</b>${isSuper() ? ` <button class="btn sm ghost" data-fx="MED" style="padding:2px 6px">${ic("edit", 13)} ${T("Corregir", "Fix")}</button>` : ""}</span></div><div><label>Bogotá</label><span><b style="font-size:16px">${invStock(p, "BOG")}</b>${isSuper() ? ` <button class="btn sm ghost" data-fx="BOG" style="padding:2px 6px">${ic("edit", 13)} ${T("Corregir", "Fix")}</button>` : ""}</span></div><div><label>${T("Precio venta", "Sale price")}</label><span>${money(p.price)}</span></div>${can("viewCost") ? `<div><label>${T("Costo", "Cost")}</label><span>${S.inv.cost[p.id] != null ? money(S.inv.cost[p.id]) : "—"}</span></div>` : ""}<div><label>${T("Ubicación", "Location")}</label><span>${esc(
    Object.entries(p.ubicacion || {})
      .map(([k, v]) => sedeN(k) + ": " + v)
      .join(" · ") || "—",
  )}</span></div><div><label>${T("Estado", "Condition")}</label><span>${esc(tr(p.condicion || "Nuevo"))}</span></div><div><label>${T("Unidad", "Unit")}</label><span>${esc(p.unit || "Unidad")}</span></div><div style="grid-column:1/-1"><label>${T("Aplicación", "Fitment")}</label><span>${esc((p.app || []).join(", ") || "—")}</span></div>${p.notes ? `<div style="grid-column:1/-1"><label>${T("Notas", "Notes")}</label><span>${esc(p.notes)}</span></div>` : ""}</div>
  <div class="sec"><h3>${T("Movimientos recientes", "Recent movements")}</h3>${movTable(mv || [])}</div>`;
  drawer(
    esc(p.desc),
    b,
    can("editCatalog")
      ? `<button class="btn sm" data-ed>${ic("edit", 15)} ${T("Editar", "Edit")}</button>`
      : "",
  );
  const e = $("[data-ed]");
  if (e)
    e.onclick = () => {
      closeDrawer();
      invProductForm(p, done);
    };
  b.querySelectorAll("[data-fx]").forEach(
    (x) =>
      (x.onclick = () =>
        invFixStock(p, x.dataset.fx, () => {
          closeDrawer();
          S.inv.stale = true;
          invLoad(true).then(() => {
            if (done) done();
            invProductDetail(invProd(p.id), done);
          });
        })),
  );
}

function movTable(mv) {
  if (!mv.length)
    return `<p class="muted small">${T("Sin movimientos", "No movements")}</p>`;
  const TY = {
    consumo: ["Consumo", "Shop use", "amber"],
    venta: ["Venta", "Sale", "green"],
    entrada: ["Entrada", "Receipt", "blue"],
    traslado: ["Traslado", "Transfer", ""],
    ajuste: ["Ajuste", "Adjustment", ""],
    reporte: ["Reporte", "Report", "red"],
  };
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Tipo", "Type")}</th><th>${T("Artículo", "Item")}</th><th>${T("Sede", "Loc.")}</th><th class="num">${T("Cant.", "Qty")}</th><th>${T("Detalle", "Detail")}</th><th>${T("Usuario", "User")}</th></tr></thead><tbody>${mv
    .map((m) => {
      const t = TY[m.type] || [m.type, m.type, ""];
      const d = m.data || {};
      return `<tr style="cursor:default;${m.void ? "opacity:.45;text-decoration:line-through" : ""}"><td class="nw">${fdt(m.at)}</td><td><span class="pill ${t[2]}">${T(t[0], t[1])}</span></td><td>${esc(d.pdesc || m.product_id || "")}</td><td>${esc(m.loc)}${m.to_loc ? " → " + esc(m.to_loc) : ""}</td><td class="num">${m.qty}</td><td class="small">${d.plate ? plateH(d.plate) + " " : ""}${esc([d.fecha ? T("Fecha real ", "Actual date ") + fd(d.fecha) : "", d.customer, d.total ? money(d.total) : "", d.supplier, d.reason, d.note, d.subject].filter(Boolean).join(" · "))}</td><td class="small">${esc(staffName(m.staff_email))}</td></tr>`;
    })
    .join("")}</tbody></table></div>`;
}

async function invMovs(el) {
  el.innerHTML = '<div class="spin"></div>';
  let q = SB.from("movements")
    .select("*")
    .order("at", { ascending: false })
    .limit(400);
  if (S.sede !== "ALL") q = q.or(`loc.eq.${S.sede},to_loc.eq.${S.sede}`);
  const { data, error } = await q;
  if (error) {
    el.innerHTML = `<div class="notice red">${esc(errMsg(error))}</div>`;
    return;
  }
  el.innerHTML = movTable(data || []);
}

export { invProductDetail, movTable, invMovs };
