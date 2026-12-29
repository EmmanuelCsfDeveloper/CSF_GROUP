import { load } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { S } from "../../core/state.js";
import { $, esc, fmtN, money, monthName, num } from "../../core/utils.js";
import { gEmpInfo } from "../gastos/por-empresa.js";
import {
  BOLD_TARIFA,
  ingBoldAny,
  ingBoldParts,
  ingGross,
  ingNeto,
  pctTxt,
} from "./bold-software.js";
import { impMoney } from "./importador.js";
import { iEmp, iEmpCur } from "./por-empresa.js";
import { modal } from "../../ui/modal.js";

/* ===== Conciliación con el certificado mensual de Bold (pagos y retenciones) =====
   Bold certifica: base gravable, ReteRenta, ReteICA, ReteIVA y "comisiones bancarias pagadas a terceros".
   La comisión total que Bold descuenta en cada venta = comisiones a terceros (certificado) + comisión propia de Bold (Bold la factura aparte). */
async function ingBoldCert(emp) {
  emp = emp || iEmpCur();
  await load("ingresos").catch(() => []);
  const info = gEmpInfo(emp);
  const all = (S.cache.ingresos || []).filter(
    (r) => iEmp(r.data) === emp && ingBoldAny(r.data),
  );
  const months = [
    ...new Set(
      all.map((r) => String(r.data.fecha || "").slice(0, 7)).filter(Boolean),
    ),
  ]
    .sort()
    .reverse();
  const d0 = new Date();
  d0.setDate(1);
  d0.setMonth(d0.getMonth() - 1);
  const prev = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, "0")}`;
  const st = {
    ym: months.includes(prev) ? prev : months[0] || prev,
    c: {},
  };
  const m = modal(
    `${ic("file", 18)} ${T("Conciliar con el certificado de Bold", "Reconcile with Bold certificate")} · <span style="color:${info.c}">${esc(emp)}</span>`,
    `<div data-cb></div>`,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cerrar", "Close")}</button>`,
    },
  );
  m.querySelector(".modal").style.maxWidth = "980px";
  const B = $("[data-cb]", m);
  const inp = (k, ph) =>
    `<input data-ck="${k}" inputmode="decimal" placeholder="${ph || T("Valor del certificado", "Certificate value")}" value="${st.c[k] != null ? String(st.c[k]).replace(".", ",") : ""}" style="width:100%;text-align:right">`;
  const draw = () => {
    const rows = all.filter((r) =>
      String(r.data.fecha || "").startsWith(st.ym),
    );
    const P = rows.map((r) => ({
      r,
      p: ingBoldParts(r.data),
      g: ingGross(r.data),
    }));
    const base = P.reduce((s, x) => s + x.g, 0),
      com = P.reduce((s, x) => s + x.p.com, 0),
      imp = P.reduce((s, x) => s + x.p.imp, 0),
      net = rows.reduce((s, r) => s + ingNeto(r.data), 0);
    const R = BOLD_TARIFA,
      isR = emp === "CSF Rentals";
    const rr = isR
        ? P.reduce((s, x) => s + x.p.rr, 0)
        : (base * R.reteRenta) / 100,
      ri = isR ? P.reduce((s, x) => s + x.p.ri, 0) : (base * R.reteICA) / 100,
      rv = isR
        ? P.reduce((s, x) => s + x.p.rv, 0)
        : imp - rr - ri > Math.max(50, rows.length * 2)
          ? imp - rr - ri
          : 0;
    const c = st.c,
      has = (k) => c[k] != null && c[k] !== "";
    const ter = has("ter") ? num(c.ter) : null,
      propia = ter != null ? com - ter : null;
    const dif = (sys, k, tol) => {
      if (!has(k)) return '<td class="num muted">—</td><td></td>';
      const v = num(c[k]),
        d = sys - v,
        ok = Math.abs(d) <= (tol || Math.max(50, rows.length * 2));
      return `<td class="num nw" style="color:${ok ? "var(--green)" : "var(--red)"}">${Math.round(d) > 0 ? "+" : ""}${money(Math.round(d))}</td><td>${ok ? `<span class="pill" style="background:#16a34a1a;color:#127a3a">${T("Cuadra", "Matches")}</span>` : `<span class="pill" style="background:#dc26261a;color:#b91c1c">${T("Revisar", "Check")}</span>`}</td>`;
    };
    const pc = (v) =>
      base
        ? ` <span class="small muted">(${String(Math.round((v / base) * 10000) / 100).replace(".", ",")} %)</span>`
        : "";
    B.innerHTML = `<div class="notice" style="margin:0 0 12px;border-left:4px solid ${info.c};background:${info.c}0d">${ic("info")}<div>${T("Escribe los valores del certificado de Bold del mes y el sistema los compara con las ventas por Bold registradas.", "Type the values of the Bold certificate.")} <b>${T("Ojo", "Note")}:</b> ${T("el certificado solo trae, como gasto, las <b>comisiones bancarias pagadas a terceros</b>. La comisión total que Bold descuenta en cada venta también incluye la <b>comisión propia de Bold</b>, que Bold cobra con su factura electrónica, y por eso no aparece en el certificado.", "The certificate only lists third-party bank fees; Bold’s own fee is invoiced separately.")}</div></div>
    <div style="display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin-bottom:12px"><div class="f" style="max-width:220px;margin:0"><label>${T("Período gravable", "Tax period")}</label><select data-cym>${(months.length ? months : [st.ym]).map((x) => `<option value="${x}" ${x === st.ym ? "selected" : ""}>${monthName(x)}</option>`).join("")}</select></div><div class="small muted">${fmtN(rows.length)} ${T("ventas por Bold registradas en el mes", "Bold sales in the month")}</div></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Concepto", "Item")}</th><th class="num">${T("Sistema", "System")}</th><th style="width:190px">${T("Certificado Bold", "Bold certificate")}</th><th class="num">${T("Diferencia", "Difference")}</th><th></th></tr></thead><tbody>
      <tr style="cursor:default"><td><b>${T("Base gravable (ventas por Bold)", "Taxable base")}</b></td><td class="num nw"><b>${money(Math.round(base))}</b></td><td>${inp("base")}</td>${dif(base, "base", Math.max(50, rows.length))}</tr>
      <tr style="cursor:default"><td>${T("Retención en la fuente de Renta", "Income tax withholding")} (${pctTxt(R.reteRenta)})${isR ? "" : `<div class="small muted">${T("calculada sobre la base", "computed on the base")}</div>`}</td><td class="num nw">${money(Math.round(rr))}</td><td>${inp("rr")}</td>${dif(rr, "rr")}</tr>
      <tr style="cursor:default"><td>${T("Retención de Industria y Comercio (ReteICA)", "ICA withholding")} (${pctTxt(R.reteICA)})</td><td class="num nw">${money(Math.round(ri))}</td><td>${inp("ri")}</td>${dif(ri, "ri")}</tr>
      <tr style="cursor:default"><td>${T("Retención de IVA", "VAT withholding")}</td><td class="num nw">${money(Math.round(rv))}</td><td>${inp("rv")}</td>${dif(rv, "rv")}</tr>
      <tr style="cursor:default;background:#f7f7f8"><td><b>${T("Total retenciones registradas", "Total withholdings")}</b></td><td class="num nw"><b>${money(Math.round(imp))}</b>${pc(imp)}</td><td class="num nw">${has("rr") || has("ri") || has("rv") ? money(Math.round(num(c.rr) + num(c.ri) + num(c.rv))) : "—"}</td>${
        has("rr") || has("ri") || has("rv")
          ? (() => {
              const d = imp - (num(c.rr) + num(c.ri) + num(c.rv)),
                ok = Math.abs(d) <= Math.max(50, rows.length * 2);
              return `<td class="num nw" style="color:${ok ? "var(--green)" : "var(--red)"}">${Math.round(d) > 0 ? "+" : ""}${money(Math.round(d))}</td><td>${ok ? `<span class="pill" style="background:#16a34a1a;color:#127a3a">${T("Cuadra", "Matches")}</span>` : `<span class="pill" style="background:#dc26261a;color:#b91c1c">${T("Revisar", "Check")}</span>`}</td>`;
            })()
          : '<td class="num muted">—</td><td></td>'
      }</tr>
      <tr style="cursor:default"><td><b>${T("Comisión total descontada por Bold", "Total Bold fee")}</b><div class="small muted">${T("suma de la comisión de cada venta (tarifa + valor fijo)", "sum of each sale fee")}</div></td><td class="num nw"><b>${money(Math.round(com))}</b>${pc(com)}</td><td></td><td></td><td></td></tr>
      <tr style="cursor:default"><td style="padding-left:22px">${T("Comisiones bancarias pagadas a terceros", "Third-party bank fees")}<div class="small muted">${T("renglón “Gastos” del certificado", "“Gastos” line of the certificate")}</div></td><td class="num nw">${ter != null ? money(Math.round(ter)) : "—"}</td><td>${inp("ter")}</td><td></td><td></td></tr>
      <tr style="cursor:default"><td style="padding-left:22px">${T("Comisión propia de Bold", "Bold own fee")}<div class="small muted">${T("Bold la cobra con factura electrónica; no va en el certificado", "invoiced by Bold")}</div></td><td class="num nw">${propia != null ? `<b style="color:${propia < 0 ? "var(--red)" : "inherit"}">${money(Math.round(propia))}</b>${pc(propia)}` : "—"}</td><td class="small muted">${propia != null ? T("= comisión total − terceros", "= total − third-party") : T("Escribe el valor de terceros", "Enter third-party value")}</td><td></td><td></td></tr>
      <tr style="cursor:default;background:#f0fdf4"><td><b>${T("Valor real disponible (depositado por Bold)", "Net deposited by Bold")}</b></td><td class="num nw"><b style="color:var(--green)">${money(Math.round(net))}</b></td><td class="small muted">${T("Compáralo con lo que Bold te consignó del mes", "Compare with Bold payouts")}</td><td></td><td></td></tr>
    </tbody></table></div>
    ${propia != null && propia < 0 ? `<div class="notice red" style="margin-top:10px">${ic("alert")}<div>${T("Las comisiones a terceros del certificado superan la comisión registrada: revisa si faltan ventas del mes por cargar.", "Third-party fees exceed the recorded fee: some sales may be missing.")}</div></div>` : ""}
    ${has("base") && Math.abs(base - num(c.base)) > Math.max(50, rows.length) ? `<div class="notice red" style="margin-top:10px">${ic("alert")}<div>${num(c.base) > base ? T(`Bold certifica ${money(Math.round(num(c.base) - base))} más de ventas que las registradas en el sistema: faltan ventas por cargar en este mes.`, "Missing sales.") : T(`El sistema tiene ${money(Math.round(base - num(c.base)))} más de ventas que el certificado: puede haber ventas duplicadas o con fecha de otro mes.`, "Possible duplicates.")}</div></div>` : ""}`;
  };
  m.addEventListener("change", (e) => {
    if (e.target.matches("[data-cym]")) {
      st.ym = e.target.value;
      st.c = {};
      draw();
    }
  });
  m.addEventListener("input", (e) => {
    const t = e.target;
    if (!t.matches("[data-ck]")) return;
    const v = impMoney(t.value);
    st.c[t.dataset.ck] = v == null ? "" : v;
    const pos = t.selectionStart,
      k = t.dataset.ck;
    draw();
    const n = $(`[data-ck="${k}"]`, B);
    if (n) {
      n.focus();
      try {
        n.setSelectionRange(pos, pos);
      } catch (_) {}
    }
  });
  draw();
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosConciliacionBold() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-bcert]");
    if (b) {
      e.preventDefault();
      ingBoldCert(iEmpCur());
    }
  });
}

export { ingBoldCert, installIngresosConciliacionBold };
