import { ROUTES } from "../../app/routes.js";
import { render } from "../../app/shell.js";
import { bySede, load, saveRec } from "../../core/data.js";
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
  mIn,
  money,
  norm,
  num,
  plateH,
  r2,
  toast,
  today,
} from "../../core/utils.js";
import { danoTotal } from "../../domain/estados.js";
import { TOL, nextDue, sumL } from "../../domain/pagos.js";
import { PARTE_FIN } from "./partes.js";
import { viewPrestamos } from "../prestamos/vista.js";
import { espWa } from "../reservas/lista-espera.js";
import { rcPrompt } from "../revcore/datos.js";
import { pagoComprobante } from "../../services/comprobante-pagos.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { csvExport } from "../../ui/list.js";
import { confirmBox } from "../../ui/modal.js";
import { MS_KEYS, msIs, msOpt } from "../../ui/multi-select.js";

/* ===== Daños de motos · pestaña de responsabilidades (rediseño) ===== */
const dnSaldo = (d) => r2(Math.max(0, danoTotal(d) - sumL(d.pagos)));

function dnEstado(d) {
  const tot = danoTotal(d),
    p = sumL(d.pagos),
    s = dnSaldo(d),
    td = today();
  const lastPay =
    (d.pagos || [])
      .map((x) => x.fecha || "")
      .filter(Boolean)
      .sort()
      .pop() || "";
  const n = tot > 0 ? nextDue(d, tot) : null;
  if (d.estadoManual === "Cobro jurídico")
    return {
      k: "ret",
      l: T("Cobro jurídico", "Legal collection"),
      c: "#8b0d12",
      n,
      why: T("En cobro jurídico", "Legal collection"),
    };
  if (
    ["Condonado", "Incobrable / castigado", "Cancelado"].includes(
      d.estadoManual,
    )
  )
    return { k: "pag", l: tr(d.estadoManual), c: "#6b6b73", cerr: 1 };
  if (tot <= 0 && !(d.items || []).length)
    return {
      k: "proc",
      l: T("Por liquidar", "To settle"),
      c: "#6743f7",
      why: T("Sin conceptos a cobrar", "No charges yet"),
    };
  if (s <= TOL && tot > 0)
    return { k: "pag", l: T("Pagado", "Paid"), c: "#147645" };
  if (tot <= 0)
    return {
      k: "pag",
      l: T("Sin saldo a cargo", "Nothing due"),
      c: "#147645",
    };
  if (n && n.fecha && n.fecha < td)
    return {
      k: "ret",
      l: T("Atrasado", "Overdue"),
      c: "#d3121b",
      n,
      dias: diffD(n.fecha, td),
      why: T("Cuota vencida", "Installment overdue"),
    };
  const comp =
    (d.gestiones || [])
      .map((g) => g.compromiso || "")
      .filter(Boolean)
      .sort()
      .pop() || "";
  if (comp && comp < td && (!lastPay || lastPay < comp))
    return {
      k: "ret",
      l: T("Atrasado", "Overdue"),
      c: "#d3121b",
      n: { fecha: comp, valor: s },
      dias: diffD(comp, td),
      why: T("Compromiso de pago incumplido", "Broken payment promise"),
    };
  const plan = num(d.cuotas) > 0 || !!d.fInicio || d.acuerdoFirmado === "Sí";
  if (p > 0 || plan)
    return {
      k: "cur",
      l:
        p > 0
          ? T("Cobro normal · al día", "On track")
          : T("Cobro normal · con acuerdo", "Agreement in place"),
      c: "#2463ce",
      n,
      sinPlan: !(n && n.fecha),
    };
  return {
    k: "proc",
    l: T("En proceso de cobro", "Collection started"),
    c: "#955b00",
    n,
    dias: d.fecha ? diffD(d.fecha, td) : 0,
  };
}

async function dnAbono(r) {
  const d = r.data,
    e = dnEstado(d),
    s = dnSaldo(d);
  const sug =
    e.n && e.n.valor
      ? Math.min(e.n.valor, s)
      : num(d.valorCuota)
        ? Math.min(num(d.valorCuota), s)
        : s;
  const x = await rcPrompt(
    T("Registrar abono · ", "Record payment · ") + (d.responsable || ""),
    [
      {
        k: "info",
        l: T("Saldo actual", "Current balance"),
        v:
          money(s) +
          ` · ${esc(d.placa || "")}` +
          (e.n && e.n.fecha
            ? ` · ${T("próximo cobro", "next due")} ${fd(e.n.fecha)}`
            : ""),
      },
      {
        k: "v",
        l: T("Valor del abono", "Amount"),
        t: "money",
        v: mIn(sug),
      },
      { k: "f", l: T("Fecha", "Date"), t: "date", v: today() },
      {
        k: "m",
        l: T("Medio", "Method"),
        t: "sel",
        o: [
          "Efectivo",
          "Transferencia",
          "Tarjeta",
          "Descuento de depósito",
          "Descuento nómina",
          "Otro",
        ],
        v: d.medioCobro === "Efectivo" ? "Efectivo" : "Transferencia",
      },
      { k: "rc", l: T("N.º recibo / soporte", "Receipt no.") },
      { k: "n", l: T("Nota", "Note") },
    ],
    T("Registrar abono", "Record payment"),
  );
  if (!x) return;
  const v = num(x.v);
  if (v <= 0) return toast(T("Indica el valor del abono", "Enter amount"), 1);
  if (
    v > s + 0.5 &&
    !(await confirmBox(
      T(
        "El abono supera el saldo pendiente. ¿Registrarlo de todas formas?",
        "Exceeds balance. Continue?",
      ),
    ))
  )
    return;
  const pagos = (d.pagos || []).concat({
    fecha: x.f || today(),
    valor: v,
    medio: x.m,
    recibo: x.rc || "",
    nota: x.n || "",
  });
  await saveRec("danos", r, Object.assign({}, d, { pagos }), r.sede, r.ref);
  toast(
    dnSaldo(Object.assign({}, d, { pagos })) <= TOL
      ? T("Abono registrado · daño saldado", "Paid off")
      : T("Abono registrado", "Payment recorded"),
  );
  render();
}

async function dnGestion(r) {
  const d = r.data;
  const x = await rcPrompt(
    T("Registrar gestión de cobro · ", "Log follow-up · ") +
      (d.responsable || ""),
    [
      { k: "f", l: T("Fecha", "Date"), t: "date", v: today() },
      {
        k: "m",
        l: T("Medio", "Channel"),
        t: "sel",
        o: [
          "Llamada",
          "WhatsApp",
          "Correo",
          "Visita",
          "Carta / notificación",
          "Otro",
        ],
        v: "WhatsApp",
      },
      { k: "r", l: T("Resultado / lo acordado", "Outcome") },
      {
        k: "c",
        l: T("Fecha compromiso de pago (opcional)", "Promise date (optional)"),
        t: "date",
      },
    ],
    T("Guardar gestión", "Save"),
  );
  if (!x) return;
  if (!x.r && !x.c)
    return toast(
      T(
        "Escribe el resultado o la fecha de compromiso",
        "Enter outcome or promise date",
      ),
      1,
    );
  await saveRec(
    "danos",
    r,
    Object.assign({}, d, {
      gestiones: (d.gestiones || []).concat({
        fecha: x.f || today(),
        medio: x.m,
        resultado: x.r || "",
        compromiso: x.c || "",
      }),
    }),
    r.sede,
    r.ref,
  );
  toast(T("Gestión registrada", "Follow-up saved"));
  render();
}

async function viewDanosRes(el) {
  el.innerHTML = '<div class="spin"></div>';
  await load("danos");
  const all = bySede(S.cache.danos || []);
  const st =
    S.params.dres ||
    (S.params.dres = { tab: "cur", q: "", tipo: "", anio: "" });
  const td = today();
  const can = lvl("danos") >= 2 || isSuper();
  const R = all.map((r) => {
    const e = dnEstado(r.data);
    return {
      r,
      e,
      t: danoTotal(r.data),
      s: e.cerr ? 0 : dnSaldo(r.data),
      p: sumL(r.data.pagos),
    };
  });
  const G = (k) => R.filter((x) => x.e.k === k);
  const proc = G("proc"),
    cur = G("cur"),
    ret = G("ret"),
    pag = G("pag");
  const tot = (a) => a.reduce((s, x) => s + x.t, 0),
    sal = (a) => a.reduce((s, x) => s + x.s, 0),
    pg = (a) => a.reduce((s, x) => s + x.p, 0);
  const sem = cur.filter(
    (x) =>
      x.e.n && x.e.n.fecha && x.e.n.fecha >= td && x.e.n.fecha <= addD(td, 7),
  );
  const viejos = proc.filter((x) => x.e.dias > 30);
  const ym = td.slice(0, 7),
    mesAb = R.reduce(
      (s, x) =>
        s +
        (x.r.data.pagos || [])
          .filter((p) => String(p.fecha || "").slice(0, 7) === ym)
          .reduce((a, p) => a + num(p.valor), 0),
      0,
    );
  const anios = [
    ...new Set(
      R.map((x) => String(x.r.data.fecha || "").slice(0, 4)).filter(Boolean),
    ),
  ]
    .sort()
    .reverse();
  const q = norm(st.q);
  const base = st.tab === "todos" ? R : G(st.tab);
  const rows = base
    .filter((x) => {
      const d = x.r.data;
      return (
        (!q ||
          norm(
            [
              d.responsable,
              d.doc,
              d.placa,
              d.otrasPlacas,
              d.contrato,
              d.cel,
              (d.items || []).map((i) => i.parte).join(" "),
            ].join(" "),
          ).includes(q)) &&
        msIs(st.tipo, d.tipoResp || "") &&
        msIs(st.anio, String(d.fecha || "").slice(0, 4))
      );
    })
    .sort((a, b) =>
      st.tab === "ret"
        ? (b.e.dias || 0) - (a.e.dias || 0)
        : st.tab === "pag"
          ? String(b.r.data.fecha || "").localeCompare(
              String(a.r.data.fecha || ""),
            )
          : String((a.e.n && a.e.n.fecha) || "9999").localeCompare(
              String((b.e.n && b.e.n.fecha) || "9999"),
            ) || b.s - a.s,
    );
  const P = (c, txt, tab) =>
    `<span class="pill" style="background:${c}1a;color:${c};border-color:${c}55${tab ? ";cursor:pointer" : ""}" ${tab ? `data-tab="${tab}"` : ""}>${txt}</span>`;
  const tabDesc = {
    proc: T(
      "Daños registrados que aún no tienen acuerdo de pago ni abonos: hay que contactar al responsable y definir cómo pagará.",
      "Recorded damages with no agreement or payments yet.",
    ),
    cur: T(
      "Daños con acuerdo de pago o abonos recibidos, al día con sus cuotas y compromisos.",
      "Damages with an agreement or payments, on schedule.",
    ),
    ret: T(
      "Cuotas vencidas, compromisos de pago incumplidos o en cobro jurídico. Ordenados por días de retraso.",
      "Overdue installments, broken promises or legal collection.",
    ),
    pag: T(
      "Daños saldados por completo, y los cerrados como condonados, incobrables o cancelados.",
      "Fully paid or closed damages.",
    ),
    todos: T(
      "Todas las responsabilidades por daños registradas.",
      "All damage liabilities.",
    ),
  };
  let h = `<div class="ctw"><div class="hero"><h2>${T("Responsabilidades por daños", "Damage liabilities")}</h2><p>${T("Daños a motos cobrados a clientes, empleados o terceros: conceptos, seguro, acuerdo de pago, abonos y gestión de cobro.", "Damages charged to customers, staff or third parties.")}</p><div class="hact">${can ? `<button class="btn pri" data-new>${ic("plus", 16)} ${T("Registrar daño", "New damage")}</button>` : ""}<span style="flex:1"></span><span class="small" style="color:#c9c9cf;align-self:center">${T("Saldo por cobrar", "Outstanding")} <b style="color:#fff">${money(sal(R))}</b></span></div></div>
   ${ret.length || sem.length || viejos.length ? `<div class="card pad" style="margin-bottom:10px;border-left:4px solid #d3121b;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><b style="font:800 14px var(--fd)">${T("Para atender", "To follow up")}</b>${ret.length ? P("#d3121b", `${ret.length} ${T("atrasados", "overdue")} · ${money(sal(ret))}`, "ret") : ""}${sem.length ? P("#965900", `${sem.length} ${T("cobros vencen en los próximos 7 días", "due within 7 days")}`, "cur") : ""}${viejos.length ? P("#955b00", `${viejos.length} ${T("en proceso hace más de 30 días sin abonos", "in process 30+ days, no payments")}`, "proc") : ""}</div>` : ""}
   <div class="kp">${[
     [T("Total a cobrar", "Total due"), money(tot(R)), "#0b0b0b"],
     [T("Recaudado", "Collected"), money(pg(R)), "#147645"],
     [T("Saldo por cobrar", "Outstanding"), money(sal(R)), "#2463ce"],
     [
       T("Atrasados", "Overdue"),
       `${ret.length} · ${money(sal(ret))}`,
       "#d3121b",
     ],
     [T("Abonos este mes", "Paid this month"), money(mesAb), "#147645"],
     [T("Pagados / cerrados", "Paid / closed"), pag.length, "#6b6b73"],
   ]
     .map(
       ([l, n, c]) =>
         `<div><div class="n" style="color:${c};font-size:${String(n).length > 9 ? "18px" : "24px"}">${n}</div><div class="l"><span class="dot" style="background:${c}"></span>${l}</div></div>`,
     )
     .join("")}</div>
   <div class="nav">${[
     [
       "proc",
       T("En proceso de cobro", "Collection started"),
       proc.length,
       "#955b00",
     ],
     ["cur", T("Cobro normal", "On track"), cur.length, "#2463ce"],
     ["ret", T("Atrasados", "Overdue"), ret.length, "#d3121b"],
     ["pag", T("Pagados", "Paid"), pag.length, "#147645"],
     ["todos", T("Todos", "All"), R.length, ""],
   ]
     .map(
       ([k, l, n, c]) =>
         `<button data-tab="${k}" class="${st.tab === k ? "on" : ""}">${c ? `<span class="dot" style="background:${c};margin-right:5px"></span>` : ""}${l} <span class="muted" style="font-weight:600">${n}</span></button>`,
     )
     .join("")}</div>
   <p class="small muted" style="margin:0 0 10px">${tabDesc[st.tab] || ""}</p>
   <div class="toolbar"><div class="search">${ic("search")}<input data-dq placeholder="${T("Responsable, placa, documento, contrato, parte…", "Party, plate, ID, contract, part…")}" value="${esc(st.q)}"></div><select data-dtipo><option value="">${T("Todos los responsables", "All parties")}</option>${msOpt(st.tipo)}${["Cliente / arrendatario", "Empleado", "Tercero", "Aseguradora", "Otro"].map((t) => `<option ${st.tipo === t ? "selected" : ""}>${t}</option>`).join("")}</select><select data-danio><option value="">${T("Todos los años", "All years")}</option>${msOpt(st.anio)}${anios.map((a) => `<option ${st.anio === a ? "selected" : ""}>${a}</option>`).join("")}</select><div class="sp"></div><button class="btn sm" data-dcsv>${ic("dl", 15)} CSV</button></div>`;
  const partesOf = (id) => {
    const ps = (S.cache.partes || []).filter((p) => p.data.danoId === id);
    if (!ps.length) return "";
    const pend = ps.filter((p) => !PARTE_FIN.includes(p.data.estado)).length;
    return `<div style="margin-top:3px"><span class="pill ${pend ? "amber" : "green"}" style="font-size:10.5px">${T("Partes", "Parts")} ${ps.length}${pend ? " · " + pend + " " + T("pend.", "pend.") : " ✓"}</span></div>`;
  };
  h += rows.length
    ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Responsable", "Party")}</th><th>${T("Moto y daño", "Bike & damage")}</th><th>${T("Fecha", "Date")}</th><th class="num">${T("Total a cobrar", "Total due")}</th><th>${T("Abonado", "Paid")}</th><th class="num">${T("Saldo", "Balance")}</th><th>${T("Próximo cobro", "Next due")}</th><th>${T("Estado", "Status")}</th><th></th></tr></thead><tbody>${rows
        .map((x) => {
          const d = x.r.data,
            pct = x.t ? Math.min(100, Math.round((x.p / x.t) * 100)) : 0,
            its = (d.items || []).filter((i) => i.parte || i.tipo),
            last = (d.pagos || [])
              .map((p) => p.fecha || "")
              .filter(Boolean)
              .sort()
              .pop();
          const prox =
            x.e.k === "pag"
              ? "—"
              : x.e.n && x.e.n.fecha
                ? `${fd(x.e.n.fecha)} · <b>${money(Math.min(x.e.n.valor || x.s, x.s))}</b>${x.e.k === "ret" && x.e.dias ? `<div class="r b">${x.e.dias} ${T("días de retraso", "days late")}</div>` : ""}`
                : x.e.k === "proc"
                  ? `<span class="muted">${T("Sin acuerdo", "No agreement")}${x.e.dias ? ` · ${x.e.dias} ${T("días", "days")}` : ""}</span>`
                  : `<span class="muted">${T("Sin plan de cuotas", "No plan")}</span>`;
          const wa =
            d.cel && x.s > TOL
              ? `<a class="btn sm ghost" target="_blank" rel="noopener" href="${espWa(d.cel, `Hola ${String(d.responsable || "").split(" ")[0]}, te escribimos de CSF por el daño de la moto ${d.placa || ""}${d.fecha ? " (" + fd(d.fecha) + ")" : ""}. Saldo pendiente: ${money(x.s)}.${x.e.n && x.e.n.fecha ? ` Próximo pago: ${money(Math.min(x.e.n.valor || x.s, x.s))} el ${fd(x.e.n.fecha)}.` : ""} Quedamos atentos.`)}" data-stop>WhatsApp</a>`
              : "";
          return `<tr data-id="${x.r.id}"><td><b>${esc(d.responsable || "—")}</b><div class="small muted">${esc(d.tipoResp || "")}${d.doc ? " · " + esc(d.doc) : ""}</div>${d.cel ? `<div class="small muted">${esc(d.cel)}</div>` : ""}</td><td class="small" style="max-width:260px">${d.placa ? plateH(d.placa) : ""}${d.contrato ? ` <span class="muted">· ${esc(d.contrato)}</span>` : ""}<div class="muted" style="margin-top:3px">${
            its.length
              ? esc(
                  its
                    .slice(0, 3)
                    .map((i) => i.parte || i.tipo)
                    .join(", "),
                ) + (its.length > 3 ? ` +${its.length - 3}` : "")
              : esc(String(d.descEvento || "").slice(0, 70))
          }</div>${d.seguroAplica === "Sí" ? `<div class="muted">${T("Seguro", "Insurance")}: ${money(d.seguroCubre)}</div>` : ""}${partesOf(x.r.id)}</td><td class="nw">${fd(d.fecha)}</td><td class="num">${money(x.t)}</td><td style="min-width:130px"><div class="small">${money(x.p)} · ${pct}%</div><div style="height:6px;background:#eee;border-radius:3px"><div style="height:6px;width:${pct}%;background:#147645;border-radius:3px"></div></div><div class="small muted" style="margin-top:2px">${(d.pagos || []).length} ${T("abonos", "payments")}${last ? " · " + T("último", "last") + " " + fd(last) : ""}</div></td><td class="num b">${money(x.s)}</td><td class="nw small">${prox}</td><td><span class="pill" style="background:${x.e.c}1a;color:${x.e.c};border-color:${x.e.c}55">${esc(x.e.l)}</span>${x.e.why && x.e.k === "ret" ? `<div class="small muted" style="margin-top:3px">${esc(x.e.why)}</div>` : ""}</td><td><div style="display:flex;flex-direction:column;gap:5px;align-items:stretch;min-width:104px">${can && x.s > TOL && !x.e.cerr ? `<button class="btn sm pri" data-dpay="${x.r.id}" title="${T("Registrar abono a este daño", "Record payment")}">${ic("plus", 13)} ${T("Abono", "Payment")}</button><button class="btn sm" data-dges="${x.r.id}" title="${T("Registrar contacto o compromiso de pago", "Log follow-up")}">${T("Gestión", "Follow-up")}</button>` : ""}${wa}<button class="btn sm ghost" data-dcomp="${x.r.id}" title="${T("Comprobante de pagos para el cliente", "Payment receipt")}">${ic("file", 13)} ${T("Comprobante", "Receipt")}</button></div></td></tr>`;
        })
        .join(
          "",
        )}</tbody><tfoot><tr><td colspan="3">${rows.length} ${T("daños", "damages")}</td><td class="num">${money(tot(rows))}</td><td>${money(pg(rows))}</td><td class="num">${money(sal(rows))}</td><td colspan="3"></td></tr></tfoot></table></div>`
    : `<div class="card empty"><h3>${T("No hay daños en esta vista", "No damages here")}</h3></div>`;
  el.innerHTML = h + "</div>";
  const re = () => viewDanosRes(el);
  const qi = $("[data-dq]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    re().then(() => {
      const n = $("[data-dq]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 300);
  el.onchange = (e) => {
    if (e.target.matches("[data-dtipo]")) {
      st.tipo = e.target.value;
      re();
    } else if (e.target.matches("[data-danio]")) {
      st.anio = e.target.value;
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
    if (q2("[data-new]")) return openForm("danos", null);
    const pp = q2("[data-dpay]");
    if (pp) {
      e.stopPropagation();
      return dnAbono(all.find((r) => r.id === pp.dataset.dpay));
    }
    const gg = q2("[data-dges]");
    if (gg) {
      e.stopPropagation();
      return dnGestion(all.find((r) => r.id === gg.dataset.dges));
    }
    const dc = q2("[data-dcomp]");
    if (dc) {
      e.stopPropagation();
      return pagoComprobante(
        "danos",
        all.find((r) => r.id === dc.dataset.dcomp),
      );
    }
    if (q2("[data-dcsv]"))
      return csvExport(
        "danos",
        [
          { k: "fecha", l: ["Fecha", "Date"] },
          { k: "responsable", l: ["Responsable", "Party"] },
          { k: "tipoResp", l: ["Tipo", "Type"] },
          { k: "doc", l: ["Documento", "ID"] },
          { k: "cel", l: ["Teléfono", "Phone"] },
          { k: "placa", l: ["Placa", "Plate"] },
          { k: "contrato", l: ["Contrato", "Contract"] },
          {
            k: "_t",
            l: ["Total a cobrar", "Total due"],
            csv: (r) => danoTotal(r.data),
          },
          {
            k: "_p",
            l: ["Abonado", "Paid"],
            csv: (r) => sumL(r.data.pagos),
          },
          {
            k: "_s",
            l: ["Saldo", "Balance"],
            csv: (r) => dnSaldo(r.data),
          },
          {
            k: "_e",
            l: ["Estado", "Status"],
            csv: (r) => dnEstado(r.data).l,
          },
          {
            k: "_n",
            l: ["Próximo cobro", "Next due"],
            csv: (r) => {
              const n = dnEstado(r.data).n;
              return n && n.fecha ? n.fecha : "";
            },
          },
        ],
        rows.map((x) => x.r),
      );
    const trr = q2("tr[data-id]");
    if (trr)
      showDetail(
        "danos",
        all.find((r) => r.id === trr.dataset.id),
      );
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installDanosResponsabilidades() {
  MS_KEYS.push("dtipo", "danio");

  (function () {
    if (ROUTES.prestamos) ROUTES.prestamos.fn = viewPrestamos;
  })();
}

export {
  dnSaldo,
  dnEstado,
  dnAbono,
  dnGestion,
  viewDanosRes,
  installDanosResponsabilidades,
};
