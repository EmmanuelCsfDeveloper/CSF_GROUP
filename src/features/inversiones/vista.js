import { ROUTES } from "../../app/routes.js";
import { render } from "../../app/shell.js";
import { bySede, load, saveRec } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  debounce,
  diffD,
  esc,
  fd,
  money,
  norm,
  num,
  r2,
  toast,
  today,
} from "../../core/utils.js";
import { sumL } from "../../domain/pagos.js";
import { rcPrompt } from "../revcore/datos.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { csvExport } from "../../ui/list.js";
import { confirmBox } from "../../ui/modal.js";
import { MS_KEYS, msIs, msOpt } from "../../ui/multi-select.js";

/* ===== Inversiones y cotizaciones: vista por etapa (por aprobar, abonadas, en proceso, terminadas) ===== */
const invPag = (d) => sumL(d.anticipos),
  invSaldo = (d) => r2(Math.max(0, num(d.valor) - invPag(d)));

function invEtapa(d) {
  const p = invPag(d);
  if (d.estado === "Cancelada" || d.aprob === "Rechazada")
    return {
      k: "can",
      l:
        d.aprob === "Rechazada"
          ? T("Rechazada", "Rejected")
          : T("Cancelada", "Cancelled"),
      c: "#6b6b73",
    };
  if (d.estado === "Terminada")
    return { k: "ter", l: T("Terminada", "Finished"), c: "#147645" };
  if (d.estado === "En ejecución")
    return {
      k: "proc",
      l: T("En ejecución", "In progress"),
      c: "#955b00",
    };
  if (p > 0) return { k: "abo", l: T("Abonada", "Advance paid"), c: "#6743f7" };
  if (d.estado === "Aprobada" || d.aprob === "Aprobada")
    return {
      k: "proc",
      l: T("Aprobada · por iniciar", "Approved"),
      c: "#2463ce",
    };
  return {
    k: "cot",
    l: T("Cotizada · por aprobar", "Quoted"),
    c: "#965900",
  };
}

async function invAbono(r) {
  const d = r.data,
    s = invSaldo(d);
  const x = await rcPrompt(
    T("Registrar abono · ", "Record payment · ") + (d.titulo || ""),
    [
      {
        k: "info",
        l: T("Saldo por pagar", "Balance"),
        v: money(s) + (d.proveedor ? " · " + esc(d.proveedor) : ""),
      },
      { k: "v", l: T("Valor del abono", "Amount"), t: "money", v: "" },
      { k: "f", l: T("Fecha", "Date"), t: "date", v: today() },
      {
        k: "m",
        l: T("Medio", "Method"),
        t: "sel",
        o: ["Transferencia", "Efectivo", "Tarjeta", "Descuento nómina", "Otro"],
        v: "Transferencia",
      },
      { k: "n", l: T("Nota / soporte", "Note") },
    ],
    T("Registrar abono", "Save"),
  );
  if (!x) return;
  const v = num(x.v);
  if (v <= 0) return toast(T("Escribe el valor del abono", "Enter amount"), 1);
  if (
    v > s + 0.5 &&
    !(await confirmBox(
      T(
        "El abono supera el saldo por pagar. ¿Registrarlo de todas formas?",
        "Exceeds balance. Continue?",
      ),
    ))
  )
    return;
  await saveRec(
    "inversiones",
    r,
    Object.assign({}, d, {
      anticipos: (d.anticipos || []).concat({
        fecha: x.f || today(),
        valor: v,
        medio: x.m,
        nota: x.n || "",
      }),
    }),
    r.sede,
    r.ref,
  );
  toast(T("Abono registrado", "Payment recorded"));
  render();
}

async function invPaso(r) {
  const d = r.data,
    e = invEtapa(d);
  let ch = null,
    msg = "";
  if (e.k === "cot") {
    ch = {
      aprob: "Aprobada",
      fAprob: d.fAprob || today(),
      estado: "Aprobada",
    };
    msg = T("¿Aprobar esta cotización?", "Approve this quote?");
  } else if (d.estado !== "En ejecución" && d.estado !== "Terminada") {
    ch = {
      estado: "En ejecución",
      aprob: d.aprob === "Pendiente" || !d.aprob ? "Aprobada" : d.aprob,
      fAprob: d.fAprob || today(),
      fInicio: d.fInicio || today(),
    };
    msg = T("¿Marcar como iniciada la obra o el pedido?", "Mark as started?");
  } else if (d.estado === "En ejecución") {
    ch = { estado: "Terminada", fFin: today() };
    msg =
      T("¿Marcar como terminada?", "Mark as finished?") +
      (invSaldo(d) > 0
        ? `<br><span class="small r">${T("Aún tiene saldo por pagar de", "Balance still due:")} ${money(invSaldo(d))}</span>`
        : "");
  }
  if (!ch || !(await confirmBox(`<b>${esc(d.titulo || "")}</b><br>${msg}`)))
    return;
  await saveRec("inversiones", r, Object.assign({}, d, ch), r.sede, r.ref);
  toast(T("Estado actualizado", "Status updated"));
  render();
}

async function viewInversiones(el) {
  el.innerHTML = '<div class="spin"></div>';
  await load("inversiones");
  const all = bySede(S.cache.inversiones || []);
  const can = lvl("inversiones") >= 2;
  const td = today(),
    yr = td.slice(0, 4);
  const R = all.map((r) => ({
    r,
    e: invEtapa(r.data),
    v: num(r.data.valor),
    p: invPag(r.data),
    s: invSaldo(r.data),
  }));
  const G = (k) => R.filter((x) => x.e.k === k);
  const cot = G("cot"),
    abo = G("abo"),
    proc = G("proc"),
    ter = G("ter"),
    can0 = G("can");
  const st = S.params.inv2 || (S.params.inv2 = { q: "", cat: "", anio: "" });
  if (!st.tab)
    st.tab = proc.length
      ? "proc"
      : abo.length
        ? "abo"
        : cot.length
          ? "cot"
          : "todos";
  const sum = (a, f) => a.reduce((s, x) => s + x[f], 0);
  const act = R.filter((x) => ["abo", "proc", "ter"].includes(x.e.k));
  const atr = proc.filter(
      (x) =>
        x.r.data.estado === "En ejecución" &&
        x.r.data.fFin &&
        x.r.data.fFin < td,
    ),
    terS = ter.filter((x) => x.s > 0.5),
    vie = cot.filter((x) => x.r.data.fCotiz && diffD(x.r.data.fCotiz, td) > 30);
  const q = norm(st.q);
  const base = st.tab === "todos" ? R : G(st.tab);
  const rows = base
    .filter((x) => {
      const d = x.r.data;
      return (
        (!q ||
          norm(
            [d.titulo, d.proveedor, d.encargado, d.categoria, d.desc].join(" "),
          ).includes(q)) &&
        msIs(st.cat, d.categoria || "") &&
        msIs(st.anio, String(d.fCotiz || "").slice(0, 4))
      );
    })
    .sort((a, b) =>
      st.tab === "ter"
        ? String(b.r.data.fFin || "").localeCompare(String(a.r.data.fFin || ""))
        : String(b.r.data.fCotiz || "").localeCompare(
            String(a.r.data.fCotiz || ""),
          ),
    );
  const cats = [
      ...new Set(all.map((r) => r.data.categoria).filter(Boolean)),
    ].sort(),
    anios = [
      ...new Set(
        all.map((r) => String(r.data.fCotiz || "").slice(0, 4)).filter(Boolean),
      ),
    ]
      .sort()
      .reverse();
  const P = (c, txt, tab) =>
    `<span class="pill" style="background:${c}1a;color:${c};border-color:${c}55;cursor:pointer" data-tab="${tab}">${txt}</span>`;
  const desc = {
    cot: T(
      "Cotizaciones recibidas que aún no se han aprobado ni abonado.",
      "Quotes awaiting approval.",
    ),
    abo: T(
      "Aprobadas con anticipo o abono entregado al proveedor, pendientes de iniciar la obra o el pedido.",
      "Advance paid, not started yet.",
    ),
    proc: T(
      "Obras y pedidos aprobados por iniciar o en ejecución.",
      "Approved or in progress.",
    ),
    ter: T(
      "Obras y pedidos terminados; revisa si queda saldo por pagar al proveedor.",
      "Finished works and orders.",
    ),
    can: T(
      "Cotizaciones rechazadas y obras canceladas.",
      "Rejected or cancelled.",
    ),
    todos: T(
      "Todas las inversiones y cotizaciones registradas.",
      "All investments and quotes.",
    ),
  };
  let h = `<div class="ctw"><div class="hero"><h2>${T("Inversiones y cotizaciones", "Investments & quotes")}</h2><p>${T("Mejoras locativas, obras, mobiliario y equipos de la empresa: desde la cotización hasta la entrega, con los abonos al proveedor y el saldo pendiente.", "Premises works, furniture and equipment from quote to delivery.")}</p><div class="hact">${can ? `<button class="btn pri" data-new>${ic("plus", 16)} ${T("Nueva cotización / inversión", "New quote / investment")}</button>` : ""}<span style="flex:1"></span><span class="small" style="color:#c9c9cf;align-self:center">${T("Saldo por pagar", "Balance due")} <b style="color:#fff">${money(sum(act, "s"))}</b></span></div></div>
   ${atr.length || terS.length || vie.length ? `<div class="card pad" style="margin-bottom:12px;border-left:4px solid #d3121b;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><b style="font:800 14px var(--fd)">${T("Para atender", "To follow up")}</b>${atr.length ? P("#d3121b", `${T("En ejecución con fecha de fin vencida", "Past end date")}: ${atr.length}`, "proc") : ""}${terS.length ? P("#965900", `${T("Terminadas con saldo por pagar", "Finished with balance")}: ${terS.length} · ${money(sum(terS, "s"))}`, "ter") : ""}${vie.length ? P("#6b6b73", `${T("Cotizaciones sin decisión hace más de 30 días", "Quotes older than 30 days")}: ${vie.length}`, "cot") : ""}</div>` : ""}
   <div class="kp">${[
     [
       T("Inversión aprobada", "Approved investment"),
       money(sum(act, "v")),
       "#0b0b0b",
       `${act.length} ${T("obras y pedidos", "items")}`,
     ],
     [
       T("Pagado a proveedores", "Paid to suppliers"),
       money(sum(act, "p")),
       "#147645",
       act.length
         ? Math.round((sum(act, "p") / Math.max(1, sum(act, "v"))) * 100) +
           "% " +
           T("del total", "of total")
         : "",
     ],
     [
       T("Saldo por pagar", "Balance due"),
       money(sum(act, "s")),
       "#d3121b",
       `${act.filter((x) => x.s > 0.5).length} ${T("con saldo", "with balance")}`,
     ],
     [
       T("En proceso", "In progress"),
       proc.length + abo.length,
       "#955b00",
       money(sum(proc, "v") + sum(abo, "v")),
     ],
     [
       T("Terminadas en ", "Finished in ") + yr,
       ter.filter((x) => String(x.r.data.fFin || "").startsWith(yr)).length,
       "#147645",
       money(
         sum(
           ter.filter((x) => String(x.r.data.fFin || "").startsWith(yr)),
           "v",
         ),
       ),
     ],
     [
       T("Por aprobar", "Awaiting approval"),
       cot.length,
       "#965900",
       money(sum(cot, "v")),
     ],
   ]
     .map(
       ([l, n, c, s]) =>
         `<div><div class="n" style="color:${c};font-size:${String(n).length > 10 ? "18px" : "22px"}">${n}</div><div class="l"><span class="dot" style="background:${c}"></span>${l}</div><div class="small muted" style="margin-top:2px">${s}</div></div>`,
     )
     .join("")}</div>
   <div class="nav">${[
     ["proc", T("En proceso", "In progress"), proc.length, "#955b00"],
     ["abo", T("Abonadas", "Advance paid"), abo.length, "#6743f7"],
     ["cot", T("Por aprobar", "Awaiting approval"), cot.length, "#965900"],
     ["ter", T("Terminadas", "Finished"), ter.length, "#147645"],
     ["can", T("Canceladas", "Cancelled"), can0.length, "#6b6b73"],
     ["todos", T("Todas", "All"), R.length, ""],
   ]
     .map(
       ([k, l, n, c]) =>
         `<button data-tab="${k}" class="${st.tab === k ? "on" : ""}">${c ? `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${c};margin-right:6px"></span>` : ""}${l} <span class="muted" style="font-weight:600">${n}</span></button>`,
     )
     .join("")}</div>
   <p class="small muted" style="margin:0 0 10px">${desc[st.tab] || ""}</p>
   <div class="toolbar"><div class="search">${ic("search")}<input data-iq placeholder="${T("Obra, proveedor, encargado…", "Work, supplier, owner…")}" value="${esc(st.q)}"></div><select data-icat><option value="">${T("Todas las categorías", "All categories")}</option>${msOpt(st.cat)}${cats.map((c) => `<option value="${esc(c)}">${esc(tr(c))}</option>`).join("")}</select><select data-ianio><option value="">${T("Todos los años", "All years")}</option>${msOpt(st.anio)}${anios.map((a) => `<option>${a}</option>`).join("")}</select><div class="sp"></div><button class="btn sm" data-icsv>${ic("dl", 15)} CSV</button></div>`;
  const nextL = (x) => {
    const d = x.r.data;
    if (x.e.k === "cot") return T("Aprobar", "Approve");
    if (x.e.k === "can" || d.estado === "Terminada") return "";
    if (d.estado === "En ejecución") return T("Terminar", "Finish");
    return T("Iniciar", "Start");
  };
  h += rows.length
    ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Obra / pedido", "Work / order")}</th><th>${T("Fechas", "Dates")}</th><th class="num">${T("Valor", "Amount")}</th><th>${T("Pagado", "Paid")}</th><th class="num">${T("Saldo", "Balance")}</th><th>${T("Estado", "Status")}</th><th></th></tr></thead><tbody>${rows
        .map((x) => {
          const d = x.r.data,
            pct = x.v ? Math.min(100, Math.round((x.p / x.v) * 100)) : 0,
            ab = (d.anticipos || []).length;
          const fin = d.fFin
            ? d.estado === "Terminada"
              ? `${T("Terminó", "Ended")} ${fd(d.fFin)}`
              : `${T("Fin", "End")} ${fd(d.fFin)}${d.fFin < td && d.estado === "En ejecución" ? ` <span class="r b">· ${diffD(d.fFin, td)} ${T("días de retraso", "days late")}</span>` : ""}`
            : "";
          const nl = can ? nextL(x) : "";
          return `<tr data-id="${x.r.id}"><td style="max-width:320px"><b>${esc(d.titulo || "—")}</b><div class="small muted">${esc(tr(d.categoria || ""))}${d.proveedor ? " · " + esc(d.proveedor) : ""}${d.encargado ? " · " + T("Encargado", "Owner") + ": " + esc(d.encargado) : ""}</div>${d.desc ? `<div class="small muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(String(d.desc).slice(0, 90))}</div>` : ""}</td><td class="small nw">${T("Cotización", "Quote")} ${fd(d.fCotiz)}${d.fInicio ? `<div>${T("Inicio", "Start")} ${fd(d.fInicio)}</div>` : ""}${fin ? `<div>${fin}</div>` : ""}</td><td class="num nw">${money(x.v)}${num(d.ivaPct) ? `<div class="small muted">IVA ${num(d.ivaPct)}%</div>` : ""}</td><td style="min-width:140px"><div class="small">${money(x.p)} · ${pct}%</div><div style="height:6px;background:#eee;border-radius:3px"><div style="height:6px;width:${pct}%;background:${pct >= 100 ? "#147645" : "#6743f7"};border-radius:3px"></div></div><div class="small muted" style="margin-top:2px">${ab} ${ab === 1 ? T("abono", "payment") : T("abonos", "payments")}</div></td><td class="num b nw ${x.s > 0.5 ? "" : "muted"}">${money(x.s)}</td><td><span class="pill" style="background:${x.e.c}1a;color:${x.e.c};border-color:${x.e.c}55">${esc(x.e.l)}</span></td><td><div style="display:flex;flex-direction:column;gap:5px;min-width:96px">${can && x.s > 0.5 && x.e.k !== "can" ? `<button class="btn sm pri" data-iab="${x.r.id}">${ic("plus", 13)} ${T("Abono", "Payment")}</button>` : ""}${nl ? `<button class="btn sm" data-ipaso="${x.r.id}">${nl} →</button>` : ""}</div></td></tr>`;
        })
        .join(
          "",
        )}</tbody><tfoot><tr><td colspan="2">${rows.length} ${rows.length === 1 ? T("registro", "record") : T("registros", "records")}</td><td class="num nw">${money(sum(rows, "v"))}</td><td class="nw">${money(sum(rows, "p"))}</td><td class="num nw">${money(sum(rows, "s"))}</td><td colspan="2"></td></tr></tfoot></table></div>`
    : `<div class="card empty"><h3>${T("No hay registros en esta vista", "Nothing here")}</h3>${can && st.tab === "cot" ? `<p><button class="btn pri" data-new>${ic("plus", 16)} ${T("Registrar cotización", "New quote")}</button></p>` : ""}</div>`;
  el.innerHTML = h + "</div>";
  const re = () => viewInversiones(el);
  const qi = $("[data-iq]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    re().then(() => {
      const n = $("[data-iq]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 300);
  el.onchange = (e) => {
    if (e.target.matches("[data-icat]")) {
      st.cat = e.target.value;
      re();
    } else if (e.target.matches("[data-ianio]")) {
      st.anio = e.target.value;
      re();
    }
  };
  el.onclick = (e) => {
    const c = (s) => e.target.closest(s);
    const tb = c("[data-tab]");
    if (tb) {
      st.tab = tb.dataset.tab;
      return re();
    }
    if (c("[data-new]")) return openForm("inversiones", null);
    const ab = c("[data-iab]");
    if (ab) {
      e.stopPropagation();
      return invAbono(all.find((r) => r.id === ab.dataset.iab));
    }
    const ps = c("[data-ipaso]");
    if (ps) {
      e.stopPropagation();
      return invPaso(all.find((r) => r.id === ps.dataset.ipaso));
    }
    if (c("[data-icsv]"))
      return csvExport(
        "inversiones",
        [
          { k: "fCotiz", l: ["Fecha cotización", "Quote date"] },
          { k: "titulo", l: ["Descripción", "Description"] },
          { k: "categoria", l: ["Categoría", "Category"] },
          { k: "proveedor", l: ["Proveedor", "Supplier"] },
          { k: "encargado", l: ["Encargado", "Owner"] },
          { k: "valor", l: ["Valor", "Amount"] },
          { k: "_p", l: ["Pagado", "Paid"], csv: (r) => invPag(r.data) },
          {
            k: "_s",
            l: ["Saldo", "Balance"],
            csv: (r) => invSaldo(r.data),
          },
          {
            k: "_e",
            l: ["Etapa", "Stage"],
            csv: (r) => invEtapa(r.data).l,
          },
          { k: "estado", l: ["Estado", "Status"] },
          { k: "aprob", l: ["Aprobación", "Approval"] },
          { k: "fInicio", l: ["Inicio", "Start"] },
          { k: "fFin", l: ["Fin", "End"] },
        ],
        rows.map((x) => x.r),
      );
    const trr = c("tr[data-id]");
    if (trr)
      showDetail(
        "inversiones",
        all.find((r) => r.id === trr.dataset.id),
      );
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installInversionesVista() {
  if (ROUTES.inversiones) ROUTES.inversiones.fn = viewInversiones;

  MS_KEYS.push("icat", "ianio");
}

export {
  invPag,
  invSaldo,
  invEtapa,
  invAbono,
  invPaso,
  viewInversiones,
  installInversionesVista,
};
