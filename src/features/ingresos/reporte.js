import { saveRec } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { LOGO } from "../../core/logo.js";
import { S } from "../../core/state.js";
import {
  $,
  esc,
  fd,
  fdt,
  fmtN,
  money,
  num,
  plateN,
  r2,
  sedeN,
  toast,
  unaVez,
} from "../../core/utils.js";
import { ingBoldDesc, ingBoldParts, ingNeto } from "./bold-software.js";
import { modal } from "../../ui/modal.js";

function ingBulk(sel, cons, done) {
  if (!sel.length) return;
  const h = `<div class="notice blue">${ic("info")}<div>${T("Solo se cambia lo que modifiques; lo que dejes en “Sin cambio” conserva el dato de cada registro. Se actualizarán", "Only what you change is applied. Updating")} <b>${sel.length}</b> ${T("registros", "records")}.</div></div><form class="form">
  <div class="f w3"><label>${T("Tipo de ingreso", "Income type")}</label><select data-b="concepto"><option value="">${T("— Sin cambio —", "— No change —")}</option>${[...new Set(["Alquiler", "Horas extra", "Multa", "Daños", "Depósito afectado", "Venta accesorio", "Venta moto", "Otro"].concat(cons))].map((c) => `<option value="${esc(c)}">${esc(tr(c))}</option>`).join("")}</select></div><div class="f w3"><label>${T("Forma de pago", "Payment")}</label><select data-b="pago"><option value="">${T("— Sin cambio —", "— No change —")}</option>${["Bold", "Efectivo", "Transferencia", "Datáfono", "Otro"].map((c) => `<option>${c}</option>`).join("")}</select></div>
  <div class="f w3"><label>${T("Vendedor", "Seller")}</label><input data-b="vendedor" placeholder="${T("Sin cambio", "No change")}"></div><div class="f w3"><label>${T("Fecha", "Date")}</label><input type="date" data-b="fecha"></div>
  <div class="f w2"><label>${T("Placa", "Plate")}</label><input data-b="placa" placeholder="${T("Sin cambio", "No change")}" style="text-transform:uppercase"></div><div class="f w2"><label>${T("IVA %", "VAT %")}</label><input data-b="ivaPct" inputmode="numeric" placeholder="${T("Sin cambio", "No change")}"></div><div class="f w2"><label>${T("Sede", "Location")}</label><select data-b="sede"><option value="">${T("— Sin cambio —", "— No change —")}</option><option value="MED">Medellín</option><option value="BOG">Bogotá</option></select></div>
  <div class="f w6"><label>${T("Agregar nota a observaciones", "Append note")}</label><input data-b="nota"></div></form>`;
  const m = modal(
    T("Edición agrupada de ventas e ingresos", "Bulk edit sales & income"),
    h,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("check", 16)} ${T("Aplicar a", "Apply to")} ${sel.length}</button>`,
    },
  );
  $("[data-ok]", m).onclick = unaVez(async () => {
    const g = (k) => $(`[data-b="${k}"]`, m).value.trim();
    const ch = {};
    for (const k of ["concepto", "pago", "vendedor", "fecha"])
      if (g(k)) ch[k] = g(k);
    if (g("placa")) ch.placa = plateN(g("placa"));
    if (g("ivaPct") !== "") ch.ivaPct = num(g("ivaPct"));
    const sd = g("sede"),
      nota = g("nota");
    if (!Object.keys(ch).length && !sd && !nota)
      return toast(T("No hay cambios para aplicar", "No changes to apply"), 1);
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    let ok = 0,
      er = 0;
    for (const r of sel) {
      const d = Object.assign({}, r.data, ch);
      if ("ivaPct" in ch) {
        d.sinIva = r2(num(d.cantidad || 1) * num(d.precio));
        d.total = r2(d.sinIva * (1 + num(d.ivaPct) / 100));
      }
      if (nota) d.obs = [d.obs, nota].filter(Boolean).join(" · ");
      try {
        await saveRec("ingresos", r, d, sd || r.sede, d.placa || r.ref);
        ok++;
      } catch (_) {
        er++;
      }
    }
    m.remove();
    toast(
      `${ok} ${T("registros actualizados", "records updated")}${er ? ` · ${er} ${T("con error", "failed")}` : ""}`,
      !!er,
    );
    done && done();
  });
}

function ingReport(rows, perLabel, g) {
  const tbl = (title, arr, isPl) =>
    `<h3>${title}</h3><table><thead><tr><th>${T("Concepto", "Item")}</th><th class="n">${T("Registros", "Records")}</th><th class="n">${T("Valor", "Amount")}</th><th class="n">%</th></tr></thead><tbody>${arr.map(([k, x]) => `<tr><td>${esc(isPl ? k : tr(k))}</td><td class="n">${x.n}</td><td class="n">${money(x.v)}</td><td class="n">${Math.round((x.v / (arr.reduce((s, y) => s + y[1].v, 0) || 1)) * 100)}%</td></tr>`).join("")}</tbody></table>`;
  const T0 = rows.reduce((s, r) => s + g.tot(r.data), 0),
    P0 = rows.reduce((s, r) => s + g.pre(r.data), 0);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${T("Reporte de ventas e ingresos", "Sales & income report")} · ${esc(perLabel)}</title><style>body{font:12px/1.4 Barlow,Arial,sans-serif;color:#111;margin:24px}h1{font-size:22px;margin:0}h3{margin:18px 0 6px;font-size:14px;text-transform:uppercase;letter-spacing:.5px}.hd{display:flex;justify-content:space-between;align-items:center;background:#000;color:#fff;padding:14px 18px;border-radius:8px;border-bottom:4px solid #d3121b}.hd img{height:38px}.k{display:flex;gap:10px;margin:14px 0}.k div{flex:1;border:1px solid #ddd;border-radius:8px;padding:10px}.k b{display:block;font-size:18px}table{width:100%;border-collapse:collapse;margin-bottom:6px}th,td{border-bottom:1px solid #e5e5e5;padding:5px 6px;text-align:left}th{background:#f3f3f3;font-size:11px;text-transform:uppercase}.n{text-align:right;white-space:nowrap}.g{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px}@media print{body{margin:10mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>
  <div class="hd"><div><img src="${LOGO}"></div><div style="text-align:right"><h1>${T("Reporte de ventas e ingresos", "Sales & income report")}</h1><div>${esc(perLabel)} · ${esc(S.sede === "ALL" ? T("Todas las sedes", "All locations") : sedeN(S.sede))} · ${T("generado", "generated")} ${fdt(new Date().toISOString())}</div></div></div>
  <div class="k"><div>${T("Ventas totales", "Total sales")}<b>${money(T0)}</b></div><div>${T("Sin IVA", "Pre-VAT")}<b>${money(P0)}</b></div><div>IVA<b>${money(T0 - P0)}</b></div><div>${T("Transacciones", "Transactions")}<b>${fmtN(rows.length)}</b></div><div>${T("Ticket promedio", "Average ticket")}<b>${money(rows.length ? T0 / rows.length : 0)}</b></div></div>${g.net ? `<div class="k"><div>${T("Comisión / tarifa de Bold", "Bold fees")}<b>${money(rows.reduce((s, r) => s + ingBoldParts(r.data).com, 0))}</b></div><div>${T("Impuestos y retenciones de Bold", "Bold taxes")}<b>${money(rows.reduce((s, r) => s + ingBoldParts(r.data).imp, 0))}</b></div><div>${T("Total descontado", "Total deducted")}<b>${money(rows.reduce((s, r) => s + ingBoldDesc(r.data), 0))}</b></div><div>${T("Valor real disponible", "Net available")}<b style="color:#127a3a">${money(rows.reduce((s, r) => s + ingNeto(r.data), 0))}</b></div></div>` : ""}
  <div class="g"${g.sw ? ' style="grid-template-columns:1fr 1fr"' : ""}><div>${tbl(T("Por tipo de ingreso", "By income type"), g.byCon)}</div><div>${tbl(T("Por forma de pago", "By payment method"), g.byPago)}</div>${g.sw ? "" : `<div>${tbl(T("Motos que más generan", "Top earning bikes"), g.byPla.slice(0, 15), true)}</div>`}</div>
  <h3>${T("Detalle de registros", "Record detail")}</h3><table><thead><tr><th>${T("Fecha", "Date")}</th><th>ID</th><th>${T("Cliente", "Customer")}</th><th>${T("Tipo", "Type")}</th>${g.sw ? "" : `<th>${T("Placa", "Plate")}</th>`}<th>${T("Pago", "Payment")}</th><th>${T("Vendedor", "Seller")}</th><th class="n">${T("Sin IVA", "Pre-VAT")}</th><th class="n">${T("Total", "Total")}</th>${g.net ? `<th class="n">${T("Desc. Bold", "Bold fees")}</th><th class="n">${T("Disponible", "Available")}</th>` : ""}</tr></thead><tbody>${rows
    .map((r) => {
      const d = r.data;
      return `<tr><td>${fd(d.fecha)}</td><td>${esc(d.idVenta || "")}</td><td>${esc(d.cliente || "")}${d.doc ? " · " + esc(d.doc) : ""}</td><td>${esc(tr(d.concepto || ""))}</td>${g.sw ? "" : `<td>${esc(d.placa || d.ref || "")}</td>`}<td>${esc(d.pago || "")}</td><td>${esc(d.vendedor || "")}</td><td class="n">${money(g.pre(d))}</td><td class="n">${money(g.tot(d))}</td>${g.net ? `<td class="n">${money(ingBoldDesc(d))}</td><td class="n">${money(ingNeto(d))}</td>` : ""}</tr>`;
    })
    .join(
      "",
    )}</tbody><tfoot><tr><th colspan="${g.sw ? 6 : 7}">Total</th><th class="n">${money(P0)}</th><th class="n">${money(T0)}</th>${g.net ? `<th class="n">${money(rows.reduce((s, r) => s + ingBoldDesc(r.data), 0))}</th><th class="n">${money(rows.reduce((s, r) => s + ingNeto(r.data), 0))}</th>` : ""}</tr></tfoot></table>
  <script>setTimeout(()=>window.print(),500)<\/script></body></html>`;
  const w = window.open("", "_blank");
  if (!w)
    return toast(
      T(
        "Permite las ventanas emergentes para ver el reporte",
        "Allow pop-ups to view the report",
      ),
      1,
    );
  w.document.write(html);
  w.document.close();
}

export { ingBulk, ingReport };
