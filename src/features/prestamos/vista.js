import { render } from "../../app/shell.js";
import { load, saveRec } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  addD,
  debounce,
  diffD,
  esc,
  fd,
  fmtN,
  mIn,
  money,
  norm,
  num,
  r2,
  toast,
  today,
} from "../../core/utils.js";
import { nextDue, sumL } from "../../domain/pagos.js";
import { espWa } from "../reservas/lista-espera.js";
import { rcPrompt } from "../revcore/datos.js";
import { pagoComprobante } from "../../services/comprobante-pagos.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { csvExport } from "../../ui/list.js";
import { confirmBox } from "../../ui/modal.js";
import { MS_KEYS, msIs, msOpt } from "../../ui/multi-select.js";

/* ===================== PRÉSTAMOS · vista de gestión ===================== */
const prSaldo = (d) => r2(num(d.total) - sumL(d.pagos));

function prEstado(d) {
  const s = prSaldo(d);
  if (s <= 0.5) return { k: "pag", l: T("Pagado", "Paid"), c: "#1a9b5a" };
  const n = nextDue(d, d.total);
  if (n && n.fecha && n.fecha < today())
    return {
      k: "ret",
      l: T("En retraso", "Overdue"),
      c: "#d3121b",
      n,
      dias: diffD(n.fecha, today()),
    };
  if (!n || !n.fecha)
    return {
      k: "cur",
      l: T("En curso · sin plan de cuotas", "In progress · no plan"),
      c: "#e08a00",
      n,
      sinPlan: 1,
    };
  return {
    k: "cur",
    l: T("En curso · al día", "In progress · on time"),
    c: "#2f6fdb",
    n,
  };
}

async function prPago(r) {
  const d = r.data,
    e = prEstado(d);
  const sug =
    e.n && e.n.valor
      ? Math.min(e.n.valor, prSaldo(d))
      : num(d.valorCuota) || prSaldo(d);
  const x = await rcPrompt(
    T("Registrar pago · ", "Record payment · ") + d.responsable,
    [
      {
        k: "info",
        l: T("Saldo actual", "Current balance"),
        v:
          money(prSaldo(d)) +
          (e.n && e.n.fecha
            ? ` · ${T("cuota", "installment")} ${e.n.n || ""} ${T("vence", "due")} ${fd(e.n.fecha)}`
            : ""),
      },
      {
        k: "v",
        l: T("Valor pagado", "Amount paid"),
        t: "money",
        v: mIn(sug),
      },
      { k: "f", l: T("Fecha", "Date"), t: "date", v: today() },
      {
        k: "m",
        l: T("Medio", "Method"),
        t: "sel",
        o: ["Efectivo", "Transferencia", "Tarjeta", "Descuento nómina", "Otro"],
        v: "Descuento nómina",
      },
      { k: "n", l: T("Nota", "Note") },
    ],
    T("Registrar pago", "Record payment"),
  );
  if (!x) return;
  const v = num(x.v);
  if (v <= 0) return toast(T("Indica el valor", "Enter amount"), 1);
  if (
    v > prSaldo(d) + 0.5 &&
    !(await confirmBox(
      T(
        "El pago supera el saldo pendiente. ¿Registrarlo de todas formas?",
        "Exceeds balance. Continue?",
      ),
    ))
  )
    return;
  await saveRec(
    "prestamos",
    r,
    Object.assign({}, d, {
      pagos: (d.pagos || []).concat({
        fecha: x.f || today(),
        valor: v,
        medio: x.m,
        nota: x.n,
      }),
    }),
    r.sede,
    r.ref,
  );
  toast(
    prSaldo(
      Object.assign({}, d, {
        pagos: (d.pagos || []).concat({ valor: v }),
      }),
    ) <= 0.5
      ? T("Pago registrado · préstamo saldado", "Paid off")
      : T("Pago registrado", "Payment recorded"),
  );
  render();
}

async function viewPrestamos(el) {
  el.innerHTML = '<div class="spin"></div>';
  const all = await load("prestamos");
  const st = S.params.pres || (S.params.pres = { tab: "cur", q: "", tipo: "" });
  const td = today();
  const can = lvl("prestamos") >= 2 || isSuper();
  const R = all.map((r) => ({
    r,
    e: prEstado(r.data),
    s: prSaldo(r.data),
    p: sumL(r.data.pagos),
  }));
  const cur = R.filter((x) => x.e.k === "cur"),
    ret = R.filter((x) => x.e.k === "ret"),
    pag = R.filter((x) => x.e.k === "pag");
  const tot = (a) => a.reduce((s, x) => s + num(x.r.data.total), 0),
    sal = (a) => a.reduce((s, x) => s + x.s, 0),
    pg = (a) => a.reduce((s, x) => s + x.p, 0);
  const sem = R.filter(
    (x) =>
      x.e.k === "cur" && x.e.n && x.e.n.fecha && x.e.n.fecha <= addD(td, 7),
  );
  const sinPlan = cur.filter((x) => x.e.sinPlan);
  const q = norm(st.q);
  const base =
    st.tab === "cur"
      ? cur
      : st.tab === "ret"
        ? ret
        : st.tab === "pag"
          ? pag
          : R;
  const rows = base
    .filter(
      (x) =>
        (!q ||
          norm(
            [x.r.data.responsable, x.r.data.referencia, x.r.data.doc].join(" "),
          ).includes(q)) &&
        msIs(st.tipo, x.r.data.tipo || ""),
    )
    .sort((a, b) =>
      st.tab === "ret"
        ? (b.e.dias || 0) - (a.e.dias || 0)
        : String((a.e.n && a.e.n.fecha) || "9999").localeCompare(
            String((b.e.n && b.e.n.fecha) || "9999"),
          ) || b.s - a.s,
    );
  let h = `<div class="ctw"><div class="hero"><h2>${T("Préstamos y compromisos", "Loans")}</h2><p>${T("Préstamos a empleados y externos: plan de cuotas, pagos recibidos, saldos y cobro. Solo visible para la administración; no afecta los informes financieros.", "Loans to staff and third parties.")}</p><div class="hact">${can ? `<button class="btn pri" data-new>${ic("plus", 16)} ${T("Nuevo préstamo", "New loan")}</button>` : ""}<span style="flex:1"></span><span class="small" style="color:#c9c9cf;align-self:center">${T("Saldo por cobrar", "Outstanding")} <b style="color:#fff">${money(sal(R))}</b></span></div></div>
   ${ret.length || sem.length ? `<div class="card pad" style="margin-bottom:10px;border-left:4px solid #d3121b;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><b style="font:800 14px var(--fd)">${T("Para atender", "To follow up")}</b>${ret.length ? `<span class="pill" style="background:#d3121b1a;color:#d3121b;border-color:#d3121b55;cursor:pointer" data-tab="ret">${ret.length} ${T("en retraso", "overdue")} · ${money(sal(ret))}</span>` : ""}${sem.length ? `<span class="pill" style="background:#e08a001a;color:#b36a00;border-color:#e08a0055">${sem.length} ${T("cuotas vencen en los próximos 7 días", "due within 7 days")}</span>` : ""}${sinPlan.length ? `<span class="pill">${sinPlan.length} ${T("sin plan de cuotas", "without plan")}</span>` : ""}</div>` : ""}
   <div class="kp">${[
     [T("Total prestado", "Total lent"), money(tot(R)), "#0b0b0b"],
     [T("Recaudado", "Collected"), money(pg(R)), "#1a9b5a"],
     [T("Saldo por cobrar", "Outstanding"), money(sal(R)), "#2f6fdb"],
     [
       T("En retraso", "Overdue"),
       `${ret.length} · ${money(sal(ret))}`,
       "#d3121b",
     ],
     [T("En curso", "In progress"), cur.length, "#e08a00"],
     [T("Pagados", "Paid"), pag.length, "#1a9b5a"],
   ]
     .map(
       ([l, n, c]) =>
         `<div><div class="n" style="color:${c};font-size:${String(n).length > 9 ? "18px" : "24px"}">${n}</div><div class="l"><span class="dot" style="background:${c}"></span>${l}</div></div>`,
     )
     .join("")}</div>
   <div class="nav">${[
     ["cur", T("En curso", "In progress"), cur.length],
     ["ret", T("En retraso", "Overdue"), ret.length],
     ["pag", T("Pagados", "Paid"), pag.length],
     ["todos", T("Todos", "All"), R.length],
   ]
     .map(
       ([k, l, n]) =>
         `<button data-tab="${k}" class="${st.tab === k ? "on" : ""}">${l} <span class="muted" style="font-weight:600">${n}</span></button>`,
     )
     .join("")}</div>
   <div class="toolbar"><div class="search">${ic("search")}<input data-pq placeholder="${T("Responsable, referencia, documento…", "Borrower, purpose, ID…")}" value="${esc(st.q)}"></div><select data-ptipo><option value="">${T("Todos los tipos", "All types")}</option>${msOpt(st.tipo)}${["Empleado", "Externo"].map((t) => `<option ${st.tipo === t ? "selected" : ""}>${t}</option>`).join("")}</select><div class="sp"></div><button class="btn sm" data-pcsv>${ic("dl", 15)} CSV</button></div>`;
  h += rows.length
    ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Responsable", "Borrower")}</th><th>${T("Referencia", "Purpose")}</th><th>${T("Fecha", "Date")}</th><th class="num">${T("Total", "Total")}</th><th>${T("Pagado", "Paid")}</th><th class="num">${T("Saldo", "Balance")}</th><th>${T("Próxima cuota", "Next installment")}</th><th>${T("Estado", "Status")}</th><th></th></tr></thead><tbody>${rows
        .map((x) => {
          const d = x.r.data,
            pct = num(d.total)
              ? Math.min(100, Math.round((x.p / num(d.total)) * 100))
              : 0;
          return `<tr data-id="${x.r.id}"><td><b>${esc(d.responsable)}</b><div class="small muted">${esc(d.tipo || "")}${d.doc ? " · " + esc(d.doc) : ""}</div></td><td class="small">${esc(d.referencia || "")}${d.cuotas ? `<div class="muted">${fmtN(d.cuotas)} ${T("cuotas", "installments")} ${d.valorCuota ? "× " + money(d.valorCuota) : ""} · ${esc(tr(d.periodicidad || ""))}</div>` : ""}</td><td class="nw">${fd(d.fecha)}</td><td class="num">${money(d.total)}</td><td style="min-width:130px"><div class="small">${money(x.p)} · ${pct}%</div><div style="height:6px;background:#eee;border-radius:3px"><div style="height:6px;width:${pct}%;background:#1a9b5a;border-radius:3px"></div></div></td><td class="num b">${money(x.s)}</td><td class="nw small">${x.e.k === "pag" ? "—" : x.e.n && x.e.n.fecha ? `${fd(x.e.n.fecha)} · <b>${money(Math.min(x.e.n.valor || 0, x.s))}</b>${x.e.k === "ret" ? `<div class="r b">${x.e.dias} ${T("días de retraso", "days late")}</div>` : ""}` : `<span class="muted">${T("Sin plan", "No plan")}</span>`}</td><td><span class="pill" style="background:${x.e.c}1a;color:${x.e.c};border-color:${x.e.c}55">${esc(x.e.l)}</span></td><td class="nw">${can && x.e.k !== "pag" ? `<button class="btn sm pri" data-ppay="${x.r.id}" title="${T("Registrar pago de cuota", "Record installment payment")}">${ic("plus", 13)} ${T("Pago", "Pay")}</button>` : ""} <button class="btn sm ghost" data-pcomp2="${x.r.id}" title="${T("Comprobante de pagos para el cliente", "Payment receipt")}">${ic("file", 13)} ${T("Comprobante", "Receipt")}</button>${x.r.data.cel ? ` <a class="btn sm ghost" target="_blank" rel="noopener" href="${espWa(x.r.data.cel, `Hola ${String(d.responsable || "").split(" ")[0]}, te recordamos el saldo de tu préstamo (${d.referencia || ""}): ${money(x.s)}.${x.e.n && x.e.n.fecha ? ` Próxima cuota: ${money(Math.min(x.e.n.valor || 0, x.s))} el ${fd(x.e.n.fecha)}.` : ""}`)}" data-stop>WhatsApp</a>` : ""}</td></tr>`;
        })
        .join(
          "",
        )}</tbody><tfoot><tr><td colspan="3">${rows.length} ${T("préstamos", "loans")}</td><td class="num">${money(tot(rows))}</td><td>${money(pg(rows))}</td><td class="num">${money(sal(rows))}</td><td colspan="3"></td></tr></tfoot></table></div>`
    : `<div class="card empty"><h3>${T("No hay préstamos en esta vista", "No loans here")}</h3></div>`;
  el.innerHTML = h + "</div>";
  const re = () => viewPrestamos(el);
  const qi = $("[data-pq]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    re().then(() => {
      const n = $("[data-pq]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 300);
  el.onchange = (e) => {
    if (e.target.matches("[data-ptipo]")) {
      st.tipo = e.target.value;
      re();
    }
  };
  el.onclick = (e) => {
    const q2 = (s) => e.target.closest(s);
    if (q2("[data-stop]")) return;
    const tb = q2("[data-tab]");
    if (tb) {
      st.tab = tb.dataset.tab;
      return re();
    }
    if (q2("[data-new]")) return openForm("prestamos", null);
    const pp = q2("[data-ppay]");
    if (pp) {
      e.stopPropagation();
      return prPago(all.find((r) => r.id === pp.dataset.ppay));
    }
    const pc2 = q2("[data-pcomp2]");
    if (pc2) {
      e.stopPropagation();
      return pagoComprobante(
        "prestamos",
        all.find((r) => r.id === pc2.dataset.pcomp2),
      );
    }
    if (q2("[data-pcsv]"))
      return csvExport(
        "prestamos",
        [
          { k: "fecha", l: ["Fecha", "Date"] },
          { k: "responsable", l: ["Responsable", "Borrower"] },
          { k: "tipo", l: ["Tipo", "Type"] },
          { k: "doc", l: ["Documento", "ID"] },
          { k: "referencia", l: ["Referencia", "Purpose"] },
          { k: "total", l: ["Total", "Total"] },
          {
            k: "_p",
            l: ["Pagado", "Paid"],
            csv: (r) => sumL(r.data.pagos),
          },
          {
            k: "_s",
            l: ["Saldo", "Balance"],
            csv: (r) => prSaldo(r.data),
          },
          {
            k: "_e",
            l: ["Estado", "Status"],
            csv: (r) => prEstado(r.data).l,
          },
          {
            k: "_n",
            l: ["Próxima cuota", "Next due"],
            csv: (r) => {
              const n = prEstado(r.data).n;
              return n && n.fecha ? n.fecha : "";
            },
          },
        ],
        rows.map((x) => x.r),
      );
    const trr = q2("tr[data-id]");
    if (trr)
      showDetail(
        "prestamos",
        all.find((r) => r.id === trr.dataset.id),
      );
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installPrestamosVista() {
  MS_KEYS.push("ptipo");
}

export { prSaldo, prEstado, prPago, viewPrestamos, installPrestamosVista };
