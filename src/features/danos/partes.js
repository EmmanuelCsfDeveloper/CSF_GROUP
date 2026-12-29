import { load } from "../../core/data.js";
import { EN, T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  diffD,
  esc,
  fd,
  money,
  num,
  plateH,
  today,
} from "../../core/utils.js";
import { dueBadge, pagosCols, statusPill, sumL } from "../../domain/pagos.js";
import { showDetail } from "../../ui/detail.js";
import { closeDrawer } from "../../ui/modal.js";

/* ================= PARTES ORDENADAS (pedidos a talleres / concesionarios) ================= */
const PARTE_EST = [
  "Cotizada",
  "Solicitada",
  "Separada con anticipo",
  "Pagada",
  "En tránsito",
  "Recibida parcial",
  "Recibida",
  "Instalada",
  "Cancelada",
];

const LINE_EST = [
  "Por solicitar",
  "Solicitada",
  "En importación",
  "En tránsito",
  "En desempaque",
  "En sede / taller",
  "Facturada y entregada",
  "Instalada",
  "No se necesita / cancelada",
];

const LINE_COL = {
  "Por solicitar": "red",
  Solicitada: "blue",
  "En importación": "blue",
  "En tránsito": "amber",
  "En desempaque": "amber",
  "En sede / taller": "green",
  "Facturada y entregada": "green",
  Instalada: "dark",
  "No se necesita / cancelada": "",
};

const LINE_DONE = [
    "Facturada y entregada",
    "Instalada",
    "No se necesita / cancelada",
  ],
  LINE_HERE = ["En sede / taller", "Facturada y entregada", "Instalada"],
  LINE_COMING = [
    "Solicitada",
    "En importación",
    "En tránsito",
    "En desempaque",
  ];

const lineEst = (l, d) =>
  l.estado ||
  (PARTE_FIN.includes(d.estado)
    ? d.estado === "Cancelada"
      ? "No se necesita / cancelada"
      : "Facturada y entregada"
    : d.estado === "Cotizada"
      ? "Por solicitar"
      : "Solicitada");

function parteAuto(d) {
  const ls = (d.lineas || []).filter((l) => l.estado);
  if (!ls.length) return d.estado;
  const act = ls.filter((l) => l.estado !== "No se necesita / cancelada");
  if (!act.length) return "Cancelada";
  if (act.every((l) => l.estado === "Instalada")) return "Instalada";
  if (act.every((l) => LINE_HERE.includes(l.estado))) return "Recibida";
  if (act.some((l) => LINE_HERE.includes(l.estado))) return "Recibida parcial";
  if (
    act.some((l) =>
      ["En tránsito", "En desempaque", "En importación"].includes(l.estado),
    )
  )
    return "En tránsito";
  if (act.every((l) => l.estado === "Por solicitar")) return "Cotizada";
  return [
    "Cotizada",
    "Recibida",
    "Recibida parcial",
    "Instalada",
    "Cancelada",
  ].includes(d.estado)
    ? "Solicitada"
    : d.estado;
}

const parteNext = (d) =>
  (d.lineas || [])
    .filter((l) => LINE_COMING.includes(lineEst(l, d)) && l.fEstimada)
    .map((l) => l.fEstimada)
    .sort()[0] ||
  (!PARTE_FIN.includes(d.estado) ? d.fEstimada : "") ||
  "";

const parteProg = (d) => {
  const ls = (d.lineas || []).filter(
    (l) => lineEst(l, d) !== "No se necesita / cancelada",
  );
  const u = ls.reduce((s, l) => s + (num(l.cant) || 1), 0),
    h = ls
      .filter((l) => LINE_HERE.includes(lineEst(l, d)))
      .reduce((s, l) => s + (num(l.cant) || 1), 0);
  return { u, h, pct: u ? Math.round((h / u) * 100) : 0 };
};

const PARTE_FIN = ["Recibida", "Instalada", "Cancelada"];

const PARTE_COL = {
  "Recibida parcial": "amber",
  Cotizada: "",
  Solicitada: "blue",
  "Separada con anticipo": "amber",
  Pagada: "amber",
  "En tránsito": "blue",
  Recibida: "green",
  Instalada: "green",
  Cancelada: "red",
};

const parteTotal = (d) =>
  (d.lineas || []).reduce((s, x) => s + num(x.cant || 1) * num(x.valorUnit), 0);

const danoOpts = () =>
  (S.cache.danos || [])
    .slice()
    .sort((a, b) => String(b.data.fecha).localeCompare(String(a.data.fecha)))
    .map((r) => [
      r.id,
      `${r.data.responsable} · ${r.data.placa || ""} · ${fd(r.data.fecha)}`,
    ]);

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installDanosPartes() {
  Object.assign(EN, {
    "Recibida parcial": "Partially received",
    "Por solicitar": "To order",
    "En importación": "Importing",
    "En desempaque": "Unpacking",
    "En sede / taller": "At shop",
    "Facturada y entregada": "Invoiced & delivered",
    "No se necesita / cancelada": "Not needed / cancelled",
    Cotizada: "Quoted",
    Solicitada: "Ordered",
    "Separada con anticipo": "Reserved with deposit",
    Pagada: "Paid",
    "En tránsito": "In transit",
    Recibida: "Received",
    Instalada: "Installed",
    "Cliente responsable": "Responsible party",
    Seguro: "Insurance",
    Compartido: "Shared",
    "Cobro jurídico": "Legal collection",
    Condonado: "Waived",
    "Incobrable / castigado": "Uncollectible",
    "Cliente / arrendatario": "Customer / renter",
    Tercero: "Third party",
    Aseguradora: "Insurer",
    Repuesto: "Part",
    "Mano de obra": "Labor",
    "Pintura / latonería": "Paint / bodywork",
    Grúa: "Tow",
    "Días sin operar (lucro cesante)": "Downtime (lost income)",
    Llamada: "Call",
    Visita: "Visit",
    "Carta / notificación": "Letter / notice",
  });

  MODS.partes = {
    one: ["Orden de partes", "Parts order"],
    needMotos: true,
    needStaff: true,
    formSize: "lg",
    ref: (d) => d.placa,
    statusKey: "estado",
    sort: "fSolicitud",
    prepare: async () => {
      await load("danos");
    },
    fields: [
      {
        sec: ["Orden", "Order"],
        k: "danoId",
        l: ["Daño asociado (opcional)", "Related damage (optional)"],
        t: "sel",
        opts: () => danoOpts(),
        w: 3,
      },
      { k: "placa", l: ["Placa", "Plate"], t: "placa", w: 1, all: 1 },
      {
        k: "fSolicitud",
        l: ["Fecha de solicitud", "Order date"],
        t: "date",
        def: today,
        w: 2,
      },
      {
        k: "proveedor",
        l: ["Taller / concesionario oficial", "Official shop / dealer"],
        req: 1,
        w: 3,
        upper: 1,
      },
      {
        k: "contacto",
        l: ["Contacto (nombre / teléfono)", "Contact"],
        w: 3,
      },
      {
        k: "nOrden",
        l: ["N.º orden / cotización (CRB)", "Order / quote no."],
        w: 1,
      },
      {
        k: "pedidoImp",
        l: ["ID pedido importación", "Import order ID"],
        w: 1,
      },
      {
        k: "responsableOrden",
        l: ["Responsable de la orden (CSF)", "Order owner (CSF)"],
        t: "staff",
        def: () => S.me.email,
        w: 2,
      },
      {
        k: "quienPaga",
        l: ["¿Quién paga las partes?", "Who pays?"],
        t: "sel",
        opts: ["Cliente responsable", "CSF", "Seguro", "Compartido"],
        def: "Cliente responsable",
        w: 2,
      },
      {
        k: "lineas",
        l: [
          "Partes solicitadas (cada parte con su propio estado)",
          "Parts ordered (each with its own status)",
        ],
        t: "list",
        req: 1,
        cols: [
          { k: "referencia", l: ["Referencia", "Part no."], w: "150px" },
          { k: "parte", l: ["Descripción", "Description"] },
          { k: "cant", l: ["Cant.", "Qty"], t: "num", w: "60px" },
          {
            k: "estado",
            l: ["Estado", "Status"],
            t: "sel",
            opts: LINE_EST,
            w: "165px",
          },
          {
            k: "fEstimada",
            l: ["Llega aprox.", "ETA"],
            t: "date",
            w: "135px",
          },
          { k: "factura", l: ["Factura", "Invoice"], w: "115px" },
          {
            k: "valorUnit",
            l: ["Valor unit.", "Unit price"],
            t: "money",
            w: "115px",
          },
        ],
        newRow: () => ({ estado: "Solicitada", cant: 1 }),
        total: (r) =>
          r.reduce((s, x) => s + num(x.cant || 1) * num(x.valorUnit), 0),
        addL: ["Agregar parte", "Add part"],
      },
      {
        sec: ["Estado y entrega", "Status & delivery"],
        k: "estado",
        l: ["Estado", "Status"],
        t: "sel",
        opts: PARTE_EST,
        def: "Solicitada",
        req: 1,
        w: 2,
      },
      {
        k: "fEstimada",
        l: ["Fecha estimada de entrega", "Expected delivery"],
        t: "date",
        w: 2,
      },
      {
        k: "diasEntrega",
        l: ["Tiempo de entrega", "Lead time"],
        t: "calc",
        calc: (d) =>
          d.fSolicitud && d.fEstimada
            ? diffD(d.fSolicitud, d.fEstimada) + " " + T("días", "days")
            : "",
        w: 2,
      },
      {
        k: "fRecibida",
        l: ["Fecha de recibido", "Received on"],
        t: "date",
        w: 2,
      },
      {
        k: "fInstalada",
        l: ["Fecha de instalación", "Installed on"],
        t: "date",
        w: 2,
      },
      { k: "garantia", l: ["Garantía", "Warranty"], w: 2 },
      {
        sec: ["Pagos al proveedor", "Supplier payments"],
        k: "totalOrden",
        l: ["Total de la orden", "Order total"],
        t: "calc",
        calc: (d) => parteTotal(d),
        fmt: money,
        w: 2,
      },
      {
        k: "saldoOrden",
        l: ["Saldo por pagar", "Balance due"],
        t: "calc",
        calc: (d) => parteTotal(d) - sumL(d.anticipos),
        fmt: money,
        w: 2,
      },
      {
        k: "anticipos",
        l: [
          "Anticipos y pagos al proveedor",
          "Deposits & payments to supplier",
        ],
        t: "list",
        cols: pagosCols,
        total: (r) => sumL(r),
        addL: ["Registrar anticipo / pago", "Record deposit / payment"],
      },
      { k: "obs", l: ["Novedades", "Notes"], t: "textarea", w: 6 },
    ],
    onChange: (d, form) => {
      const dn = (S.cache.danos || []).find((x) => x.id === d.danoId);
      const pl = $('[data-k="placa"]', form);
      if (dn && pl && !pl.value) {
        pl.value = dn.data.placa || "";
      }
    },
    beforeSave: async (d) => {
      (d.lineas || []).forEach((l) => {
        if (!l.estado) l.estado = "Solicitada";
        if (!l.cant) l.cant = 1;
      });
      d.estado = parteAuto(d);
      if (d.estado === "Recibida" && !d.fRecibida) d.fRecibida = today();
      if (d.estado === "Instalada") {
        if (!d.fRecibida) d.fRecibida = today();
        if (!d.fInstalada) d.fInstalada = today();
      }
      if (
        d.estado === "Solicitada" &&
        sumL(d.anticipos) > 0 &&
        sumL(d.anticipos) < parteTotal(d)
      )
        d.estado = "Separada con anticipo";
      return d;
    },
    tabs: [
      {
        k: "pend",
        l: ["Pendientes", "Pending"],
        fn: (d) => !PARTE_FIN.includes(d.estado),
      },
      {
        k: "fin",
        l: ["Recibidas / instaladas", "Received / installed"],
        fn: (d) => ["Recibida", "Instalada"].includes(d.estado),
      },
      { k: "all", l: ["Todas", "All"], fn: () => true },
    ],
    cols: [
      { k: "fSolicitud", l: ["Solicitada", "Ordered"], t: "date", nw: 1 },
      { k: "placa", l: ["Placa", "Plate"], t: "placa" },
      {
        k: "lineas",
        l: ["Partes", "Parts"],
        f: (r, d) => {
          const l = d.lineas || [];
          const p = parteProg(d);
          return `<b>${esc(l[0] ? l[0].parte : "")}</b>${l.length > 1 ? ` <span class="muted small">+${l.length - 1}</span>` : ""}<div style="display:flex;align-items:center;gap:6px;margin-top:4px"><div class="bar ${p.pct >= 100 ? "ok" : ""}" style="width:90px"><i style="width:${p.pct}%"></i></div><span class="small muted">${p.h}/${p.u}</span></div>`;
        },
      },
      {
        k: "proveedor",
        l: ["Taller / concesionario", "Shop / dealer"],
        f: (r, d) =>
          `${esc(d.proveedor || "")}${d.nOrden ? `<div class="small muted">${esc(d.nOrden)}</div>` : ""}`,
      },
      {
        k: "danoId",
        l: ["Responsable del daño", "Damage party"],
        f: (r, d) => {
          const dn = (S.cache.danos || []).find((x) => x.id === d.danoId);
          return dn
            ? esc(dn.data.responsable)
            : `<span class="muted small">${esc(tr(d.quienPaga || ""))}</span>`;
        },
      },
      {
        k: "total",
        l: ["Total", "Total"],
        t: "money",
        sv: (r) => parteTotal(r.data),
        f: (r, d) => money(parteTotal(d)),
        sum: 1,
      },
      {
        k: "pagado",
        l: ["Pagado", "Paid"],
        t: "money",
        sv: (r) => sumL(r.data.anticipos),
        f: (r, d) => money(sumL(d.anticipos)),
        sum: 1,
      },
      {
        k: "saldo",
        l: ["Saldo", "Balance"],
        t: "money",
        sv: (r) => parteTotal(r.data) - sumL(r.data.anticipos),
        f: (r, d) => `<b>${money(parteTotal(d) - sumL(d.anticipos))}</b>`,
        sum: 1,
      },
      {
        k: "fEstimada",
        l: ["Próxima llegada", "Next arrival"],
        sv: (r) => parteNext(r.data) || "9",
        f: (r, d) => {
          const n = parteNext(d);
          return PARTE_FIN.includes(d.estado)
            ? d.fRecibida
              ? `<span class="small">${fd(d.fRecibida)}</span>`
              : ""
            : n
              ? dueBadge(n)
              : `<span class="muted small">${T("Sin fecha", "No date")}</span>`;
        },
      },
      {
        k: "estado",
        l: ["Estado", "Status"],
        f: (r, d) => statusPill(d.estado, PARTE_COL),
      },
      { k: "responsableOrden", l: ["Responsable", "Owner"], t: "staff" },
    ],
    head: (r, d) => {
      const dn = (S.cache.danos || []).find((x) => x.id === d.danoId);
      return `<div class="mhero" style="margin-bottom:12px">${plateH(d.placa)} ${statusPill(d.estado, PARTE_COL)} <b>${esc(d.proveedor || "")}</b>${dn ? ` <span class="pill">${T("Daño de", "Damage by")} ${esc(dn.data.responsable)}</span>` : ""}</div>`;
    },
    detail: async (rec, el, d, top) => {
      const p = parteProg(d);
      if (top)
        top.innerHTML = `<div class="card pad" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><b>${T("Avance de la orden", "Order progress")}: ${p.h} ${T("de", "of")} ${p.u} ${T("unidades en sede", "units on site")}</b><span class="small muted">${LINE_EST.map(
          (e) => {
            const n = (d.lineas || []).filter(
              (l) => lineEst(l, d) === e,
            ).length;
            return n ? `${tr(e)}: <b>${n}</b>` : "";
          },
        )
          .filter(Boolean)
          .join(
            " · ",
          )}</span></div><div class="bar ${p.pct >= 100 ? "ok" : ""}" style="margin-top:8px;height:8px"><i style="width:${p.pct}%"></i></div></div>`;
      const dn = (S.cache.danos || []).find((x) => x.id === d.danoId);
      el.innerHTML = dn
        ? `<div class="sec"><button class="btn" data-gd>${ic("alert", 15)} ${T("Ver el daño asociado", "Open related damage")}</button></div>`
        : "";
      const b = $("[data-gd]", el);
      if (b)
        b.onclick = () => {
          closeDrawer();
          showDetail("danos", dn);
        };
    },
  };
}

export {
  PARTE_EST,
  LINE_EST,
  LINE_COL,
  LINE_DONE,
  LINE_HERE,
  LINE_COMING,
  lineEst,
  parteAuto,
  parteNext,
  parteProg,
  PARTE_FIN,
  PARTE_COL,
  parteTotal,
  danoOpts,
  installDanosPartes,
};
