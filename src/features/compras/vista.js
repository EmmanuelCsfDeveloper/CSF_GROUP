import { ROUTES } from "../../app/routes.js";
import { render } from "../../app/shell.js";
import { bySede, load, loadMotos, saveRec } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  addD,
  debounce,
  diffD,
  esc,
  fd,
  money,
  norm,
  num,
  plateH,
  plateN,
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

/* ===== Pedidos de motos: vista por etapa (negociación, separadas, pagadas sin recibir, recibidas) ===== */
const cpCant = (d) => num(d.cantidad) || 1,
  cpTot = (d) => r2(num(d.precioCsf) * cpCant(d)),
  cpPag = (d) => sumL(d.anticipos),
  cpSaldo = (d) => r2(Math.max(0, cpTot(d) - cpPag(d)));

function cpEtapa(d) {
  const e = d.estado || "En negociación";
  if (e === "Cancelada")
    return { k: "can", l: T("Cancelada", "Cancelled"), c: "#6b6b73" };
  if (e === "Recibida")
    return { k: "rec", l: T("Recibida", "Received"), c: "#1a9b5a" };
  if (e === "Pagada sin recibir")
    return {
      k: "pag",
      l: T("Pagada · por recibir", "Paid · awaiting delivery"),
      c: "#2f6fdb",
    };
  if (e === "Separada" || e === "En espera")
    return {
      k: "sep",
      l: tr(e),
      c: e === "Separada" ? "#7a5af8" : "#e08a00",
    };
  return {
    k: "neg",
    l: T("En negociación", "Negotiating"),
    c: "#b36a00",
  };
}

async function cpAbono(r) {
  const d = r.data,
    s = cpSaldo(d);
  const x = await rcPrompt(
    T("Registrar pago · ", "Record payment · ") +
      [d.referencia, d.empresa].filter(Boolean).join(" · "),
    [
      {
        k: "info",
        l: T("Saldo por pagar", "Balance"),
        v:
          money(s) +
          ` · ${cpCant(d)} ${cpCant(d) === 1 ? T("moto", "bike") : T("motos", "bikes")}`,
      },
      { k: "v", l: T("Valor del pago", "Amount"), t: "money", v: "" },
      { k: "f", l: T("Fecha", "Date"), t: "date", v: today() },
      {
        k: "m",
        l: T("Medio", "Method"),
        t: "sel",
        o: [
          "Transferencia",
          "Efectivo",
          "Tarjeta",
          "Crédito / financiación",
          "Otro",
        ],
        v: "Transferencia",
      },
      { k: "n", l: T("Nota / soporte", "Note") },
    ],
    T("Registrar pago", "Save"),
  );
  if (!x) return;
  const v = num(x.v);
  if (v <= 0) return toast(T("Escribe el valor del pago", "Enter amount"), 1);
  if (
    v > s + 0.5 &&
    !(await confirmBox(
      T(
        "El pago supera el saldo. ¿Registrarlo de todas formas?",
        "Exceeds balance. Continue?",
      ),
    ))
  )
    return;
  const nd = Object.assign({}, d, {
    anticipos: (d.anticipos || []).concat({
      fecha: x.f || today(),
      valor: v,
      medio: x.m,
      nota: x.n || "",
    }),
  });
  if (nd.estado === "En negociación") nd.estado = "Separada";
  await saveRec("compras", r, nd, r.sede, r.ref);
  toast(
    cpSaldo(nd) <= 0.5
      ? T("Pago registrado · pedido pagado por completo", "Fully paid")
      : T("Pago registrado", "Payment recorded"),
  );
  render();
}

async function cpPaso(r) {
  const d = r.data,
    e = cpEtapa(d);
  let ch = null,
    msg = "";
  if (e.k === "neg") {
    ch = { estado: "Separada" };
    msg = T(
      "¿Marcar el pedido como separado con el concesionario?",
      "Mark as reserved?",
    );
  } else if (e.k === "sep") {
    ch = { estado: "Pagada sin recibir" };
    msg =
      T(
        "¿Marcar como pagada y pendiente de recibir?",
        "Mark as paid, awaiting delivery?",
      ) +
      (cpSaldo(d) > 0.5
        ? `<br><span class="small r">${T("Aún tiene saldo de", "Balance still due:")} ${money(cpSaldo(d))}</span>`
        : "");
  } else if (e.k === "pag") {
    const x = await rcPrompt(
      T("Recibir pedido · ", "Receive order · ") + (d.referencia || ""),
      [
        {
          k: "info",
          l: T("Pedido", "Order"),
          v: `${cpCant(d)} × ${esc(d.referencia || "")} ${esc(d.color || "")} · ${esc(d.empresa || "")}`,
        },
        {
          k: "p",
          l: T("Placa asignada (opcional)", "Assigned plate (optional)"),
          v: d.placa || "",
        },
        {
          k: "f",
          l: T("Fecha de recibido", "Received on"),
          t: "date",
          v: today(),
        },
      ],
      T("Marcar como recibida", "Mark received"),
    );
    if (!x) return;
    await saveRec(
      "compras",
      r,
      Object.assign({}, d, {
        estado: "Recibida",
        placa: String(x.p || d.placa || "")
          .toUpperCase()
          .replace(/\s/g, ""),
        fRecibida: x.f || today(),
      }),
      r.sede,
      r.ref,
    );
    toast(
      T(
        "Pedido recibido. Desde su detalle puedes crear la moto en el inventario.",
        "Received.",
      ),
    );
    return render();
  }
  if (
    !ch ||
    !(await confirmBox(
      `<b>${esc([d.referencia, d.empresa].filter(Boolean).join(" · "))}</b><br>${msg}`,
    ))
  )
    return;
  await saveRec("compras", r, Object.assign({}, d, ch), r.sede, r.ref);
  toast(T("Estado actualizado", "Status updated"));
  render();
}

async function viewCompras(el) {
  el.innerHTML = '<div class="spin"></div>';
  await Promise.all([load("compras"), loadMotos().catch(() => null)]);
  const all = bySede(S.cache.compras || []);
  const can = lvl("compras") >= 2;
  const td = today(),
    yr = td.slice(0, 4);
  const R = all.map((r) => ({
    r,
    e: cpEtapa(r.data),
    v: cpTot(r.data),
    p: cpPag(r.data),
    s: cpSaldo(r.data),
    n: cpCant(r.data),
  }));
  const G = (k) => R.filter((x) => x.e.k === k);
  const neg = G("neg"),
    sep = G("sep"),
    pag = G("pag"),
    rec = G("rec"),
    can0 = G("can");
  const st = S.params.cp2 || (S.params.cp2 = { q: "", emp: "", anio: "" });
  if (!st.tab)
    st.tab = sep.length
      ? "sep"
      : pag.length
        ? "pag"
        : neg.length
          ? "neg"
          : "todos";
  const sum = (a, f) => a.reduce((s, x) => s + x[f], 0);
  const act = R.filter((x) => ["neg", "sep", "pag"].includes(x.e.k)),
    firm = R.filter((x) => ["sep", "pag", "rec"].includes(x.e.k));
  const venc = R.filter(
      (x) =>
        ["sep", "pag"].includes(x.e.k) &&
        x.r.data.fEntrega &&
        x.r.data.fEntrega < td,
    ),
    pron = R.filter(
      (x) =>
        ["sep", "pag"].includes(x.e.k) &&
        x.r.data.fEntrega &&
        x.r.data.fEntrega >= td &&
        x.r.data.fEntrega <= addD(td, 7),
    ),
    recS = rec.filter((x) => x.s > 0.5);
  const motoBy = (p) =>
    p && (S.cache.motos || []).find((m) => plateN(m.data.placa) === plateN(p));
  const sinCrear = rec.filter((x) => !motoBy(x.r.data.placa));
  const ahorro = firm.reduce(
    (s, x) =>
      s +
      Math.max(0, num(x.r.data.precioPublico) - num(x.r.data.precioCsf)) * x.n,
    0,
  );
  const q = norm(st.q);
  const base = st.tab === "todos" ? R : G(st.tab);
  const rows = base
    .filter((x) => {
      const d = x.r.data;
      return (
        (!q ||
          norm(
            [d.empresa, d.referencia, d.color, d.placa, d.obs].join(" "),
          ).includes(q)) &&
        msIs(st.emp, d.empresa || "") &&
        msIs(st.anio, String(d.fPedido || "").slice(0, 4))
      );
    })
    .sort((a, b) =>
      ["sep", "pag"].includes(st.tab)
        ? String(a.r.data.fEntrega || "9999").localeCompare(
            String(b.r.data.fEntrega || "9999"),
          )
        : String(b.r.data.fPedido || "").localeCompare(
            String(a.r.data.fPedido || ""),
          ),
    );
  const emps = [
      ...new Set(all.map((r) => r.data.empresa).filter(Boolean)),
    ].sort(),
    anios = [
      ...new Set(
        all
          .map((r) => String(r.data.fPedido || "").slice(0, 4))
          .filter(Boolean),
      ),
    ]
      .sort()
      .reverse();
  const P = (c, txt, tab) =>
    `<span class="pill" style="background:${c}1a;color:${c};border-color:${c}55;cursor:pointer" data-tab="${tab}">${txt}</span>`;
  const desc = {
    neg: T(
      "Pedidos en conversación con el concesionario, aún sin separar ni abonar.",
      "Negotiating, no deposit yet.",
    ),
    sep: T(
      "Motos separadas o en espera con el concesionario, con abonos o pendientes de completar el pago.",
      "Reserved or on hold.",
    ),
    pag: T(
      "Pedidos pagados que el concesionario aún no ha entregado.",
      "Paid, awaiting delivery.",
    ),
    rec: T(
      "Motos ya recibidas; desde el detalle puedes crearlas en el inventario de motos.",
      "Received bikes.",
    ),
    can: T("Pedidos cancelados.", "Cancelled orders."),
    todos: T(
      "Todos los pedidos de motos registrados.",
      "All motorcycle orders.",
    ),
  };
  let h = `<div class="ctw"><div class="hero"><h2>${T("Pedidos de motos", "Motorcycle orders")}</h2><p>${T("Compras de motos nuevas a concesionarios y marcas: negociación, separación, pagos, entrega y alta en el inventario de la flota.", "New bike purchases: negotiation, deposits, delivery and fleet registration.")}</p><div class="hact">${can ? `<button class="btn pri" data-new>${ic("plus", 16)} ${T("Nuevo pedido", "New order")}</button>` : ""}<span style="flex:1"></span><span class="small" style="color:#c9c9cf;align-self:center">${T("Motos por recibir", "Bikes to receive")} <b style="color:#fff">${sum(
    R.filter((x) => ["sep", "pag"].includes(x.e.k)),
    "n",
  )}</b> · ${T("saldo por pagar", "balance due")} <b style="color:#fff">${money(
    sum(
      R.filter((x) => !["can", "neg"].includes(x.e.k)),
      "s",
    ),
  )}</b></span></div></div>
   ${venc.length || pron.length || recS.length || sinCrear.length ? `<div class="card pad" style="margin-bottom:12px;border-left:4px solid #d3121b;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><b style="font:800 14px var(--fd)">${T("Para atender", "To follow up")}</b>${venc.length ? P("#d3121b", `${T("Entrega vencida", "Delivery overdue")}: ${venc.length}`, "pag") : ""}${pron.length ? P("#b36a00", `${T("Llegan en los próximos 7 días", "Arriving within 7 days")}: ${pron.length}`, "sep") : ""}${recS.length ? P("#7a5af8", `${T("Recibidas con saldo por pagar", "Received with balance")}: ${recS.length} · ${money(sum(recS, "s"))}`, "rec") : ""}${sinCrear.length ? P("#2f6fdb", `${T("Recibidas sin crear en Motos", "Received, not in fleet")}: ${sinCrear.length}`, "rec") : ""}</div>` : ""}
   <div class="kp">${[
     [
       T("Compras en firme", "Committed purchases"),
       money(sum(firm, "v")),
       "#0b0b0b",
       `${sum(firm, "n")} ${T("motos", "bikes")}`,
     ],
     [
       T("Pagado", "Paid"),
       money(sum(firm, "p")),
       "#1a9b5a",
       sum(firm, "v")
         ? Math.round((sum(firm, "p") / sum(firm, "v")) * 100) +
           "% " +
           T("del total", "of total")
         : "",
     ],
     [
       T("Saldo por pagar", "Balance due"),
       money(
         sum(
           R.filter((x) => x.e.k !== "can" && x.e.k !== "neg"),
           "s",
         ),
       ),
       "#d3121b",
       `${R.filter((x) => !["can", "neg"].includes(x.e.k) && x.s > 0.5).length} ${T("pedidos con saldo", "orders with balance")}`,
     ],
     [
       T("Motos por recibir", "Bikes to receive"),
       sum(
         R.filter((x) => ["sep", "pag"].includes(x.e.k)),
         "n",
       ),
       "#2f6fdb",
       `${sep.length + pag.length} ${T("pedidos", "orders")}`,
     ],
     [
       T("Recibidas en ", "Received in ") + yr,
       sum(
         rec.filter((x) =>
           String(
             x.r.data.fRecibida || x.r.data.fEntrega || x.r.data.fPedido || "",
           ).startsWith(yr),
         ),
         "n",
       ),
       "#1a9b5a",
       money(
         sum(
           rec.filter((x) =>
             String(
               x.r.data.fRecibida ||
                 x.r.data.fEntrega ||
                 x.r.data.fPedido ||
                 "",
             ).startsWith(yr),
           ),
           "v",
         ),
       ),
     ],
     [
       T("Ahorro vs. precio público", "Savings vs list price"),
       money(ahorro),
       "#7a5af8",
       T("Compras en firme", "Committed purchases"),
     ],
   ]
     .map(
       ([l, n, c, s]) =>
         `<div><div class="n" style="color:${c};font-size:${String(n).length > 10 ? "18px" : "22px"}">${n}</div><div class="l"><span class="dot" style="background:${c}"></span>${l}</div><div class="small muted" style="margin-top:2px">${s}</div></div>`,
     )
     .join("")}</div>
   <div class="nav">${[
     ["neg", T("En negociación", "Negotiating"), neg.length, "#b36a00"],
     [
       "sep",
       T("Separadas / en espera", "Reserved / on hold"),
       sep.length,
       "#7a5af8",
     ],
     [
       "pag",
       T("Pagadas por recibir", "Paid · to receive"),
       pag.length,
       "#2f6fdb",
     ],
     ["rec", T("Recibidas", "Received"), rec.length, "#1a9b5a"],
     ["can", T("Canceladas", "Cancelled"), can0.length, "#6b6b73"],
     ["todos", T("Todos", "All"), R.length, ""],
   ]
     .map(
       ([k, l, n, c]) =>
         `<button data-tab="${k}" class="${st.tab === k ? "on" : ""}">${c ? `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${c};margin-right:6px"></span>` : ""}${l} <span class="muted" style="font-weight:600">${n}</span></button>`,
     )
     .join("")}</div>
   <p class="small muted" style="margin:0 0 10px">${desc[st.tab] || ""}</p>
   <div class="toolbar"><div class="search">${ic("search")}<input data-cq placeholder="${T("Referencia, concesionario, color, placa…", "Model, dealer, color, plate…")}" value="${esc(st.q)}"></div><select data-cemp><option value="">${T("Todos los concesionarios", "All dealers")}</option>${msOpt(st.emp)}${emps.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}</select><select data-canio><option value="">${T("Todos los años", "All years")}</option>${msOpt(st.anio)}${anios.map((a) => `<option>${a}</option>`).join("")}</select><div class="sp"></div><button class="btn sm" data-ccsv>${ic("dl", 15)} CSV</button></div>`;
  const nextL = (x) =>
    x.e.k === "neg"
      ? T("Separar", "Reserve")
      : x.e.k === "sep"
        ? T("Pagada", "Paid")
        : x.e.k === "pag"
          ? T("Recibir", "Receive")
          : "";
  h += rows.length
    ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Moto y concesionario", "Bike & dealer")}</th><th>${T("Fechas", "Dates")}</th><th class="num">${T("Valor", "Amount")}</th><th>${T("Pagado", "Paid")}</th><th class="num">${T("Saldo", "Balance")}</th><th>${T("Estado", "Status")}</th><th></th></tr></thead><tbody>${rows
        .map((x) => {
          const d = x.r.data,
            pct = x.v ? Math.min(100, Math.round((x.p / x.v) * 100)) : 0,
            ab = (d.anticipos || []).length,
            mo = motoBy(d.placa),
            pub = num(d.precioPublico),
            nl = can ? nextL(x) : "";
          const ent = d.fEntrega
            ? x.e.k === "rec"
              ? `${T("Recibida", "Received")} ${fd(d.fRecibida || d.fEntrega)}`
              : `${T("Entrega", "Delivery")} ${fd(d.fEntrega)}${["sep", "pag"].includes(x.e.k) && d.fEntrega < td ? ` <span class="r b">· ${diffD(d.fEntrega, td)} ${T("días de retraso", "days late")}</span>` : ["sep", "pag"].includes(x.e.k) ? ` <span class="muted">· ${T("en", "in")} ${diffD(td, d.fEntrega)} ${T("días", "days")}</span>` : ""}`
            : x.e.k === "rec" && d.fRecibida
              ? `${T("Recibida", "Received")} ${fd(d.fRecibida)}`
              : "";
          return `<tr data-id="${x.r.id}"><td style="max-width:320px"><b>${x.n > 1 ? x.n + " × " : ""}${esc(d.referencia || "—")}</b>${d.color ? ` <span class="small muted">· ${esc(d.color)}</span>` : ""}<div class="small muted">${esc(d.empresa || "")}${d.docsPaga ? " · " + T("Matrícula/SOAT", "Registration") + ": " + esc(d.docsPaga) : ""}</div>${d.placa ? `<div style="margin-top:3px">${plateH(d.placa)} ${x.e.k === "rec" ? (mo ? `<span class="pill green" style="font-size:10.5px">${T("En Motos", "In fleet")} ✓</span>` : `<span class="pill" style="font-size:10.5px;background:#2f6fdb1a;color:#2f6fdb;border-color:#2f6fdb55">${T("Sin crear en Motos", "Not in fleet")}</span>`) : ""}</div>` : ""}</td><td class="small nw">${T("Pedido", "Ordered")} ${fd(d.fPedido)}${ent ? `<div>${ent}</div>` : ""}</td><td class="num nw">${money(x.v)}${x.n > 1 ? `<div class="small muted">${money(num(d.precioCsf))} ${T("c/u", "each")}</div>` : ""}${pub > num(d.precioCsf) ? `<div class="small muted" title="${T("Precio público", "List price")}"><s>${money(pub * x.n)}</s></div>` : ""}</td><td style="min-width:140px"><div class="small">${money(x.p)} · ${pct}%</div><div style="height:6px;background:#eee;border-radius:3px"><div style="height:6px;width:${pct}%;background:${pct >= 100 ? "#1a9b5a" : "#7a5af8"};border-radius:3px"></div></div><div class="small muted" style="margin-top:2px">${ab} ${ab === 1 ? T("pago", "payment") : T("pagos", "payments")}</div></td><td class="num b nw ${x.s > 0.5 ? "" : "muted"}">${money(x.s)}</td><td><span class="pill" style="background:${x.e.c}1a;color:${x.e.c};border-color:${x.e.c}55">${esc(x.e.l)}</span></td><td><div style="display:flex;flex-direction:column;gap:5px;min-width:100px">${can && x.s > 0.5 && x.e.k !== "can" ? `<button class="btn sm pri" data-cab="${x.r.id}">${ic("plus", 13)} ${T("Pago", "Payment")}</button>` : ""}${nl ? `<button class="btn sm" data-cpaso="${x.r.id}">${nl} →</button>` : ""}${x.e.k === "rec" && !mo && lvl("motos") >= 2 ? `<button class="btn sm dark" data-cmk="${x.r.id}">${ic("bike", 13)} ${T("Crear moto", "Add bike")}</button>` : ""}</div></td></tr>`;
        })
        .join(
          "",
        )}</tbody><tfoot><tr><td colspan="2">${rows.length} ${rows.length === 1 ? T("pedido", "order") : T("pedidos", "orders")} · ${sum(rows, "n")} ${T("motos", "bikes")}</td><td class="num nw">${money(sum(rows, "v"))}</td><td class="nw">${money(sum(rows, "p"))}</td><td class="num nw">${money(sum(rows, "s"))}</td><td colspan="2"></td></tr></tfoot></table></div>`
    : `<div class="card empty"><h3>${T("No hay pedidos en esta vista", "No orders here")}</h3>${can ? `<p><button class="btn pri" data-new>${ic("plus", 16)} ${T("Nuevo pedido", "New order")}</button></p>` : ""}</div>`;
  el.innerHTML = h + "</div>";
  const re = () => viewCompras(el);
  const qi = $("[data-cq]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    re().then(() => {
      const n = $("[data-cq]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 300);
  el.onchange = (e) => {
    if (e.target.matches("[data-cemp]")) {
      st.emp = e.target.value;
      re();
    } else if (e.target.matches("[data-canio]")) {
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
    if (c("[data-new]")) return openForm("compras", null);
    const ab = c("[data-cab]");
    if (ab) {
      e.stopPropagation();
      return cpAbono(all.find((r) => r.id === ab.dataset.cab));
    }
    const ps = c("[data-cpaso]");
    if (ps) {
      e.stopPropagation();
      return cpPaso(all.find((r) => r.id === ps.dataset.cpaso));
    }
    const mk = c("[data-cmk]");
    if (mk) {
      e.stopPropagation();
      const d = all.find((r) => r.id === mk.dataset.cmk).data;
      return openForm("motos", null, {
        preset: {
          placa: d.placa || "",
          marca: d.empresa || "",
          modelo: d.referencia || "",
          color: d.color || "",
          fechaCompra: d.fRecibida || today(),
          estado: "Disponible",
          uso: "Flota alquiler",
        },
      });
    }
    if (c("[data-ccsv]"))
      return csvExport(
        "compras",
        [
          { k: "fPedido", l: ["Fecha pedido", "Ordered"] },
          { k: "empresa", l: ["Concesionario", "Dealer"] },
          { k: "referencia", l: ["Referencia", "Model"] },
          { k: "color", l: ["Color", "Color"] },
          { k: "cantidad", l: ["Cantidad", "Qty"] },
          { k: "precioPublico", l: ["Precio público", "List price"] },
          { k: "precioCsf", l: ["Precio CSF", "CSF price"] },
          { k: "_t", l: ["Total", "Total"], csv: (r) => cpTot(r.data) },
          { k: "_p", l: ["Pagado", "Paid"], csv: (r) => cpPag(r.data) },
          {
            k: "_s",
            l: ["Saldo", "Balance"],
            csv: (r) => cpSaldo(r.data),
          },
          { k: "estado", l: ["Estado", "Status"] },
          { k: "fEntrega", l: ["Entrega estimada", "Delivery"] },
          { k: "placa", l: ["Placa", "Plate"] },
        ],
        rows.map((x) => x.r),
      );
    const trr = c("tr[data-id]");
    if (trr)
      showDetail(
        "compras",
        all.find((r) => r.id === trr.dataset.id),
      );
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installComprasVista() {
  if (ROUTES.compras) ROUTES.compras.fn = viewCompras;

  MS_KEYS.push("cemp", "canio");
}

export {
  cpCant,
  cpTot,
  cpPag,
  cpSaldo,
  cpEtapa,
  cpAbono,
  cpPaso,
  viewCompras,
  installComprasVista,
};
