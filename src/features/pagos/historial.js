import { load, saveRec, staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  curYM,
  errMsg,
  esc,
  fd,
  iso,
  mIn,
  money,
  moneyFmt,
  monthName,
  num,
  pad,
  pd,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { dueBadge } from "../../domain/pagos.js";
import { computeAlerts } from "../alertas/index.js";
import { viewPagos } from "./vista.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { confirmBox, modal } from "../../ui/modal.js";

/* ================= PAGOS MENSUALES ================= */
async function viewPagosOld(el) {
  const ps = await load("pagos");
  const st = S.params.pg || (S.params.pg = { ym: curYM() });
  const ym = st.ym;
  const last = new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();
  const rows = ps
    .filter((r) => r.data.activo !== "No")
    .map((r) => {
      const d = r.data;
      const due = ym + "-" + pad(Math.min(num(d.dia) || 1, last));
      const p = (d.paid || {})[ym];
      return {
        r,
        d,
        due,
        p,
        st: p ? "Pagado" : due < today() ? "Vencido" : "Pendiente",
      };
    })
    .sort((a, b) => a.due.localeCompare(b.due));
  const tot = rows.reduce((s, x) => s + num(x.d.valor), 0),
    paid = rows
      .filter((x) => x.p)
      .reduce((s, x) => s + num(x.p.valor || x.d.valor), 0);
  let h = `<div class="toolbar"><button class="btn sm" data-m="-1">‹</button><input type="month" data-ym value="${ym}"><button class="btn sm" data-m="1">›</button><div class="sp"></div><button class="btn pri" data-new>${ic("plus", 16)} ${T("Nuevo pago mensual", "New monthly payment")}</button></div>
  <div class="grid k3" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("Total del mes", "Month total")}</div><div class="v">${money(tot)}</div></div><div class="card kpi"><div class="l">${T("Pagado", "Paid")}</div><div class="v">${money(paid)}</div><div class="s">${rows.filter((x) => x.p).length} / ${rows.length}</div></div><div class="card kpi hot"><div class="l">${T("Pendiente", "Pending")}</div><div class="v">${money(tot - paid)}</div><div class="s">${rows.filter((x) => x.st === "Vencido").length} ${T("vencidos", "overdue")}</div></div></div>`;
  if (!rows.length)
    h += `<div class="card empty"><h3>${T("Sin pagos registrados", "No payments yet")}</h3>${T("Agrega alquileres, servicios, internet, salarios, seguros y todo lo que se paga cada mes.", "Add rent, utilities, internet, salaries, insurance and anything paid monthly.")}</div>`;
  else {
    h += `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Vence", "Due")}</th><th>${T("Empresa", "Payee")}</th><th>${T("Concepto", "Category")}</th><th>${T("Referencia de pago", "Reference")}</th><th>${T("Medio", "Via")}</th><th class="num">${T("Valor", "Amount")}</th><th>${T("Estado", "Status")}</th><th></th></tr></thead><tbody>`;
    for (const x of rows)
      h += `<tr data-id="${x.r.id}"><td class="nw">${fd(x.due)}</td><td><b>${esc(x.d.empresa)}</b><div class="small muted">${esc(x.d.detalle || "")}</div></td><td>${esc(tr(x.d.concepto))}</td><td class="small">${esc(x.d.referencia)}${x.d.documento ? `<div class="muted">${esc(x.d.documento)}</div>` : ""}</td><td class="small">${esc(tr(x.d.medio || ""))}</td><td class="num">${money(x.p ? x.p.valor || x.d.valor : x.d.valor)}</td><td>${x.p ? `<span class="pill green">${T("Pagado", "Paid")} ${fd(x.p.fecha)}</span>` : x.st === "Vencido" ? `<span class="pill red">${T("Vencido", "Overdue")}</span>` : dueBadge(x.due)}</td><td class="nw">${x.p ? `<button class="btn sm ghost" data-unpay="${x.r.id}">${T("Deshacer", "Undo")}</button>` : `<button class="btn sm dark" data-pay="${x.r.id}">${T("Marcar pagado", "Mark paid")}</button>`}</td></tr>`;
    h += "</tbody></table></div>";
  }
  el.innerHTML = h;
  el.onchange = (e) => {
    if (e.target.matches("[data-ym]")) {
      st.ym = e.target.value || curYM();
      viewPagos(el);
    }
  };
  el.onclick = async (e) => {
    const m = e.target.closest("[data-m]");
    if (m) {
      const d = pd(ym + "-01");
      d.setMonth(d.getMonth() + +m.dataset.m);
      st.ym = iso(d).slice(0, 7);
      viewPagos(el);
      return;
    }
    if (e.target.closest("[data-new]")) return openForm("pagos", null);
    const p = e.target.closest("[data-pay]");
    if (p) {
      const r = ps.find((x) => x.id === p.dataset.pay);
      const mm = modal(
        T("Registrar pago · ", "Record payment · ") + esc(r.data.empresa),
        `<form class="form"><div class="f w3"><label>${T("Fecha de pago", "Payment date")}</label><input type="date" data-f value="${today()}"></div><div class="f w3"><label>${T("Valor pagado", "Amount paid")}</label><input data-v data-money value="${mIn(num(r.data.valor))}"></div><div class="f w6"><label>${T("Comprobante / nota", "Receipt / note")}</label><input data-n></div></form>`,
        {
          size: "sm",
          foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Guardar", "Save")}</button>`,
        },
      );
      mm.addEventListener("input", (e2) => {
        if (e2.target.matches("[data-money]")) {
          moneyFmt(e2.target, e2);
        }
      });
      $("[data-ok]", mm).onclick = unaVez(async () => {
        const d = Object.assign({}, r.data);
        d.paid = Object.assign({}, d.paid || {});
        d.paid[ym] = {
          fecha: $("[data-f]", mm).value,
          valor: num($("[data-v]", mm).value),
          nota: $("[data-n]", mm).value,
          by: S.me.email,
        };
        try {
          await saveRec("pagos", r, d, null, null);
          mm.remove();
          toast(T("Pago registrado", "Payment recorded"));
          viewPagos(el);
          computeAlerts();
        } catch (err) {
          toast(errMsg(err), 1);
        }
      });
      return;
    }
    const u = e.target.closest("[data-unpay]");
    if (u) {
      const r = ps.find((x) => x.id === u.dataset.unpay);
      if (
        !(await confirmBox(
          T(
            "¿Marcar como no pagado este mes?",
            "Mark as unpaid for this month?",
          ),
        ))
      )
        return;
      const d = Object.assign({}, r.data);
      d.paid = Object.assign({}, d.paid);
      delete d.paid[ym];
      await saveRec("pagos", r, d, null, null);
      viewPagos(el);
      computeAlerts();
      return;
    }
    const trr = e.target.closest("tr[data-id]");
    if (trr) {
      showDetail(
        "pagos",
        ps.find((x) => x.id === trr.dataset.id),
      );
    }
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installPagosHistorial() {
  MODS.pagos.detail = (rec, el, d) => {
    const ent = Object.entries(d.paid || {})
      .sort()
      .reverse();
    el.innerHTML = `<div class="sec"><h3>${T("Historial de pagos", "Payment history")}</h3>${ent.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Mes", "Month")}</th><th>${T("Fecha", "Date")}</th><th class="num">${T("Valor", "Amount")}</th><th>${T("Nota", "Note")}</th><th>${T("Registró", "By")}</th></tr></thead><tbody>${ent.map(([m, p]) => `<tr style="cursor:default"><td style="text-transform:capitalize">${monthName(m)}</td><td>${fd(p.fecha)}</td><td class="num">${money(p.valor)}</td><td>${esc(p.nota || "")}</td><td class="small">${esc(staffName(p.by))}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted small">${T("Sin pagos registrados.", "No payments yet.")}</p>`}</div>`;
  };
}

export { viewPagosOld, installPagosHistorial };
