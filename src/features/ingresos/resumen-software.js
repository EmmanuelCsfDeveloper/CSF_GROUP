import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { esc, fmtN, money, num } from "../../core/utils.js";
import {
  BOLD_TARIFA,
  ingBoldAny,
  ingBoldDesc,
  ingBoldOn,
  ingBoldParts,
  ingGross,
  ingIsSW,
  ingNeto,
  pctTxt,
} from "./bold-software.js";
import { iEmpCur } from "./por-empresa.js";

/* Tarjeta de resumen del cobro para CSF Software (bruto, descuentos de Bold, neto disponible) */
function ingSwNetCard(rows, label) {
  const P = rows.map((r) => ingBoldParts(r.data));
  const g = rows.reduce((s, r) => s + ingGross(r.data), 0),
    com = P.reduce((s, p) => s + p.com, 0),
    imp = P.reduce((s, p) => s + p.imp, 0),
    ds = com + imp,
    n = rows.reduce((s, r) => s + ingNeto(r.data), 0);
  const RNT =
    rows.some((r) => !ingIsSW(r.data)) ||
    (typeof iEmpCur === "function" && iEmpCur() === "CSF Rentals");
  const bold = rows.filter((r) => ingBoldAny(r.data)),
    gb = bold.reduce((s, r) => s + ingGross(r.data), 0),
    pc = gb ? Math.round((ds / gb) * 10000) / 100 : 0,
    sinDesc = rows.filter(
      (r) => ingBoldOn(r.data) && !ingBoldDesc(r.data),
    ).length,
    est = P.filter((p) => p.est).length;
  const rr = P.reduce((s, p) => s + p.rr, 0),
    ri = P.reduce((s, p) => s + p.ri, 0),
    rv = P.reduce((s, p) => s + p.rv, 0);
  const iva = rows.reduce((s, r) => {
      const d = r.data;
      return (
        s +
        (num(d.ivaPct) > 0
          ? ingGross(d) - ingGross(d) / (1 + num(d.ivaPct) / 100)
          : 0)
      );
    }, 0),
    conIva = rows.filter((r) => num(r.data.ivaPct) > 0).length;
  const box = (l, v, s, c) =>
    `<div style="flex:1;min-width:150px;padding:10px 12px;border:1px solid var(--b);border-radius:10px;background:#fff"><div class="small muted">${l}</div><div style="font:800 20px var(--fd);${c ? `color:${c}` : ""}">${v}</div>${s ? `<div class="small muted">${s}</div>` : ""}</div>`;
  const R = BOLD_TARIFA;
  return `<div class="card pad" style="margin-bottom:12px;border-left:4px solid ${RNT ? "#d3121b" : "#2463ce"}"><div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px;margin-bottom:10px"><h3 style="margin:0">${T("Valor real disponible", "Net available")}</h3><span class="small muted">${esc(label || "")} · ${T("ventas cobradas menos lo que descuenta Bold", "sales minus Bold deductions")}</span></div>
  <div style="display:flex;gap:10px;flex-wrap:wrap">${box(T("Cobrado a clientes", "Charged to customers"), money(g), `${fmtN(rows.length)} ${rows.length === 1 ? T("venta", "sale") : T("ventas", "sales")} · ${fmtN(bold.length)} ${T("por Bold", "via Bold")} (${money(gb)})`)}${box(RNT ? T("Tarifa de Bold", "Bold fee") : T("Comisión de Bold", "Bold fees"), money(com), RNT ? `${pctTxt(R.pct)} + ${money(R.fijo)} ${T("por venta", "per sale")}` : "", com ? "var(--red)" : "")}${box(RNT ? T("Retenciones de ley", "Withholdings") : T("Impuestos descontados por Bold", "Taxes withheld by Bold"), money(imp), RNT ? `ReteRenta ${money(rr)} · ReteICA ${money(ri)}${rv ? ` · ReteIVA ${money(rv)}` : ""}` : "", imp ? "var(--red)" : "")}${box(T("Total descontado", "Total deducted"), money(ds), gb ? `${pctTxt(pc)} ${T("de lo cobrado por Bold", "of Bold sales")}` : T("Sin ventas por Bold", "No Bold sales"), ds ? "var(--red)" : "")}${box(T("Disponible", "Available"), money(n), T("Lo que realmente queda", "What you actually keep"), "var(--green)")}</div>
  ${RNT ? `<div class="small muted" style="margin-top:8px">${T("Bold descuenta automáticamente", "Bold deducts automatically")}: ${T("tarifa", "fee")} ${pctTxt(R.pct)} + ${money(R.fijo)} ${T("sobre el total cobrado", "on the total")} · ReteRenta ${pctTxt(R.reteRenta)} ${T("y", "and")} ReteICA ${pctTxt(R.reteICA)} ${T("también sobre el total cobrado", "also on the total")} · ReteIVA ${pctTxt(R.reteIVA)}. ${T("IVA de las ventas", "VAT on sales")}: ${money(iva)} (${fmtN(conIva)} ${T("con IVA", "with VAT")}).${est ? ` <span title="${T("Ventas registradas antes de esta actualización", "Sales recorded before this update")}">${fmtN(est)} ${est === 1 ? T("venta por Bold anterior a esta actualización se calcula", "earlier Bold sale is estimated") : T("ventas por Bold anteriores a esta actualización se calculan", "earlier Bold sales are estimated")} ${T("con la tarifa vigente (marcadas con *).", "with the current fee (marked *).")}</span>` : ""}</div>` : ""}
  ${sinDesc ? `<div class="small" style="margin-top:8px;color:#a15c00">${ic("alert", 14)} ${sinDesc} ${sinDesc === 1 ? T("venta por Bold no tiene descuentos registrados", "Bold sale has no deductions entered") : T("ventas por Bold no tienen descuentos registrados", "Bold sales have no deductions entered")}. ${sinDesc === 1 ? T("Edítala para agregar la comisión y los impuestos y ver el valor real.", "Edit it to add fees and taxes.") : T("Edítalas para agregar la comisión y los impuestos y ver el valor real.", "Edit them to add fees and taxes.")}</div>` : ""}</div>`;
}

export { ingSwNetCard };
