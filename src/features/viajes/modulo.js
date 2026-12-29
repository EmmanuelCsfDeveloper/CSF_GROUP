import { EN, T } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { today } from "../../core/utils.js";
import { sumL } from "../../domain/pagos.js";

/* ================= VIAJES EMPRESARIALES ================= */
const VIAJE_CATS = [
  "Tiquetes aéreos",
  "Transporte terrestre",
  "Hospedaje",
  "Alimentación",
  "Transporte local",
  "Viáticos en efectivo",
  "Combustible y peajes",
  "Eventos / inscripciones",
  "Otros",
];

const VIAJE_EST = [
  "Planeado",
  "En curso",
  "Finalizado",
  "Distribuido",
  "Cancelado",
];

const VIAJE_COL = {
  Planeado: "blue",
  "En curso": "amber",
  Finalizado: "red",
  Distribuido: "green",
  Cancelado: "",
};

const GRUPO_EMP = [
  ["MED", "CSF Rentals Medellín"],
  ["BOG", "CSF Rentals Bogotá"],
  ["CSF Compraventa", "CSF Compraventa"],
  ["CSF Software", "CSF Software"],
  ["CSF Investment", "CSF Investment"],
  ["Revcore", "Revcore"],
  ["Otra", "Otra empresa / tercero"],
];

const VIAJE_PAGO = [
  "Anticipo del viaje",
  "Tarjeta empresarial",
  "Transferencia de la empresa",
  "Pagado por el empleado (reembolsar)",
  "Otro",
];

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installViajesModulo() {
  Object.assign(EN, {
    "Tiquetes aéreos": "Airfare",
    "Transporte terrestre": "Ground transport",
    Hospedaje: "Lodging",
    "Transporte local": "Local transport",
    "Viáticos en efectivo": "Cash per diem",
    "Combustible y peajes": "Fuel & tolls",
    "Eventos / inscripciones": "Events / registrations",
    Planeado: "Planned",
    Finalizado: "Finished",
    Distribuido: "Allocated",
    "Anticipo del viaje": "Trip advance",
    "Tarjeta empresarial": "Company card",
    "Transferencia de la empresa": "Company transfer",
    "Pagado por el empleado (reembolsar)": "Paid by employee (reimburse)",
    "Viajes y viáticos": "Travel & per diem",
  });

  MODS.viajes = {
    one: ["Viaje empresarial", "Business trip"],
    sede: false,
    needStaff: true,
    formSize: "lg",
    files: true,
    fields: [
      {
        sec: ["Información del viaje", "Trip information"],
        k: "nombre",
        l: ["Nombre del viaje", "Trip name"],
        req: 1,
        w: 3,
        hint: [
          "Ej. Feria de motos Bogotá octubre",
          "e.g. Bogotá motorcycle fair, October",
        ],
      },
      {
        k: "destino",
        l: ["Ciudad(es) de destino", "Destination city(ies)"],
        req: 1,
        w: 3,
      },
      {
        k: "fInicio",
        l: ["Fecha de salida", "Departure date"],
        t: "date",
        req: 1,
        def: today,
        w: 1,
      },
      {
        k: "fFin",
        l: ["Fecha de regreso", "Return date"],
        t: "date",
        w: 1,
      },
      {
        k: "estado",
        l: ["Estado", "Status"],
        t: "sel",
        opts: VIAJE_EST,
        def: "Planeado",
        req: 1,
        w: 2,
      },
      {
        k: "responsable",
        l: ["Responsable del viaje", "Trip lead"],
        t: "staff",
        def: () => S.me.email,
        w: 2,
      },
      {
        k: "motivo",
        l: ["Motivo / objetivo del viaje", "Purpose"],
        t: "textarea",
        w: 6,
      },
      {
        k: "viajeros",
        l: ["Viajeros", "Travelers"],
        t: "list",
        cols: [
          { k: "nombre", l: ["Nombre", "Name"] },
          { k: "cargo", l: ["Cargo", "Role"] },
          {
            k: "empresa",
            l: ["Empresa", "Company"],
            t: "sel",
            opts: () => GRUPO_EMP,
          },
        ],
        addL: ["Agregar viajero", "Add traveler"],
      },
      {
        sec: ["Presupuesto", "Budget"],
        k: "presupuesto",
        l: ["Presupuesto por concepto", "Budget by item"],
        t: "list",
        cols: [
          {
            k: "categoria",
            l: ["Concepto", "Item"],
            t: "sel",
            opts: VIAJE_CATS,
          },
          { k: "detalle", l: ["Detalle", "Detail"] },
          { k: "valor", l: ["Valor", "Amount"], t: "money", w: "160px" },
        ],
        total: (r) => sumL(r),
        addL: ["Agregar concepto", "Add item"],
      },
      {
        k: "anticipos",
        l: [
          "Anticipos entregados a los viajeros",
          "Advances given to travelers",
        ],
        t: "list",
        cols: [
          { k: "fecha", l: ["Fecha", "Date"], t: "date", w: "140px" },
          { k: "valor", l: ["Valor", "Amount"], t: "money" },
          { k: "a", l: ["Entregado a", "Given to"] },
          {
            k: "medio",
            l: ["Medio", "Method"],
            t: "sel",
            opts: ["Efectivo", "Transferencia", "Tarjeta", "Otro"],
          },
          { k: "nota", l: ["Nota", "Note"] },
        ],
        total: (r) => sumL(r),
        addL: ["Registrar anticipo", "Record advance"],
      },
      { k: "obs", l: ["Observaciones", "Notes"], t: "textarea", w: 6 },
    ],
  };

  MODS.viajegasto = {
    one: ["Gasto del viaje", "Trip expense"],
    sede: false,
    files: true,
    scan: true,
    fields: [
      {
        k: "fecha",
        l: ["Fecha del gasto", "Expense date"],
        t: "date",
        req: 1,
        def: today,
        w: 1,
      },
      {
        k: "categoria",
        l: ["Concepto", "Item"],
        t: "sel",
        opts: VIAJE_CATS,
        req: 1,
        w: 2,
      },
      { k: "valor", l: ["Valor", "Amount"], t: "money", req: 1, w: 2 },
      { k: "concepto", l: ["Descripción", "Description"], req: 1, w: 3 },
      { k: "proveedor", l: ["Proveedor", "Supplier"], w: 3, upper: 1 },
      {
        k: "nfactura",
        l: ["N.º factura / soporte", "Invoice / receipt no."],
        w: 2,
      },
      {
        k: "pagadoCon",
        l: ["¿Cómo se pagó?", "Paid with"],
        t: "sel",
        opts: VIAJE_PAGO,
        def: "Anticipo del viaje",
        w: 2,
      },
      { k: "viajero", l: ["Viajero", "Traveler"], w: 2 },
      { k: "obs", l: ["Observaciones", "Notes"], t: "textarea", w: 6 },
    ],
    title1: (d) =>
      T("Gasto del viaje", "Trip expense") +
      (d.concepto ? " · " + d.concepto : ""),
  };
}

export {
  VIAJE_CATS,
  VIAJE_EST,
  VIAJE_COL,
  GRUPO_EMP,
  VIAJE_PAGO,
  installViajesModulo,
};
