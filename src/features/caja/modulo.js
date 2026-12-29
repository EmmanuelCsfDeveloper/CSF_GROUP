import { load } from "../../core/data.js";
import { EN, T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { $, esc, money, num, sedeN, toast, today } from "../../core/utils.js";
import { confirmBox } from "../../ui/modal.js";

/* ================= CAJAS MENORES ================= */
const CAJA_CLASES = [
  "Fondeo inicial",
  "Reposición",
  "Devolución / reintegro",
  "Otro ingreso",
  "Transporte",
  "Mensajería",
  "Aseo/Cafetería",
  "Papelería",
  "Alimentación",
  "Repuestos",
  "Mantenimiento",
  "Combustible",
  "Trámites",
  "Otros",
];

const CAJA_ING = [
  "Fondeo inicial",
  "Reposición",
  "Devolución / reintegro",
  "Otro ingreso",
];

const CAJA_CLASE_GASTO = {
  Transporte: "Transporte",
  "Aseo/Cafetería": "Aseo/Cafetería",
  Papelería: "Papelería",
  Repuestos: "Repuestos",
  "Servicio/Mantenimiento": "Mantenimiento",
  Reparación: "Mantenimiento",
  Combustible: "Combustible",
  Trámites: "Trámites",
};

const cajaById = (id) =>
  id ? (S.cache.cajas || []).find((c) => c.id === id) : null;

function cajaOpts() {
  return (S.cache.cajas || [])
    .filter((c) => c.data.activa !== "No")
    .sort((a, b) =>
      (a.sede + a.data.nombre).localeCompare(b.sede + b.data.nombre),
    )
    .map((c) => [
      c.id,
      `${c.data.nombre} · ${sedeN(c.sede)}${c.data.privada === "Sí" ? " 🔒" : ""}`,
    ]);
}

const cajaSig = (r) =>
  r.data.tipo === "Ingreso" ? num(r.data.valor) : -num(r.data.valor);

function cajaSaldo(id, until) {
  return (S.cache.caja || [])
    .filter(
      (r) => r.data.cajaId === id && (!until || String(r.data.fecha) < until),
    )
    .reduce((s, r) => s + cajaSig(r), 0);
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installCajaModulo() {
  Object.assign(EN, {
    "Fondeo inicial": "Initial funding",
    Reposición: "Replenishment",
    "Devolución / reintegro": "Refund / return",
    "Otro ingreso": "Other income",
    Mensajería: "Courier",
    Papelería: "Stationery",
    Alimentación: "Meals",
    Sede: "Location",
    Gerencia: "Management",
    Otra: "Other",
  });

  MODS.caja = {
    one: ["Movimiento de caja menor", "Petty cash entry"],
    sede: false,
    sedeFrom: (d) => {
      const c = cajaById(d.cajaId);
      return c ? c.sede : null;
    },
    monthKey: "fecha",
    sort: "fecha",
    needStaff: true,
    prepare: async () => {
      await Promise.all([load("cajas"), load("caja")]);
    },
    fields: [
      {
        k: "cajaId",
        l: ["Caja menor", "Petty cash box"],
        t: "sel",
        req: 1,
        opts: () => cajaOpts(),
        w: 3,
      },
      {
        k: "fecha",
        l: ["Fecha", "Date"],
        t: "date",
        req: 1,
        def: today,
        w: 1,
      },
      {
        k: "tipo",
        l: ["Tipo", "Type"],
        t: "sel",
        opts: () => [
          ["Egreso", T("Egreso (gasto / salida)", "Expense (cash out)")],
          [
            "Ingreso",
            T(
              "Ingreso (fondeo / reposición)",
              "Income (funding / replenishment)",
            ),
          ],
        ],
        req: 1,
        def: "Egreso",
        w: 2,
      },
      { k: "valor", l: ["Valor", "Amount"], t: "money", req: 1, w: 2 },
      {
        k: "clase",
        l: ["Clasificación", "Category"],
        t: "sel",
        opts: CAJA_CLASES,
        w: 2,
      },
      { k: "concepto", l: ["Concepto", "Concept"], req: 1, w: 2 },
      {
        k: "tercero",
        l: ["Proveedor / quien recibe", "Supplier / payee"],
        w: 2,
      },
      {
        k: "nfactura",
        l: ["N.º factura / recibo", "Invoice / receipt no."],
        w: 2,
      },
      {
        k: "responsable",
        l: ["Responsable (entrega / recibe)", "Person responsible"],
        t: "staff",
        def: () => S.me.email,
        w: 2,
      },
      {
        k: "justificacion",
        l: ["Justificación", "Justification"],
        t: "textarea",
        w: 6,
      },
    ],
    onChange: (d, form) => {
      const c = cajaById(d.cajaId);
      let box = $("[data-cjinfo]", form);
      if (!box) {
        box = document.createElement("div");
        box.className = "f w6";
        box.dataset.cjinfo = 1;
        $('[data-wrap="fecha"]', form).parentNode.insertBefore(
          box,
          $('[data-wrap="fecha"]', form),
        );
      }
      if (!c) {
        box.innerHTML = "";
        return;
      }
      const s = cajaSaldo(c.id);
      box.innerHTML = `<div class="notice ${d.tipo === "Egreso" && num(d.valor) > s ? "red" : "blue"}">${ic("cash")}<div>${T("Saldo disponible en", "Available balance in")} <b>${esc(c.data.nombre)}</b>: <b>${money(s)}</b>${num(c.data.capital) ? ` ${T("de un capital de", "of a capital of")} ${money(c.data.capital)}` : ""}${d.tipo === "Egreso" && num(d.valor) > s ? `. ${T("Este gasto supera el saldo.", "This expense exceeds the balance.")}` : ""}</div></div>`;
    },
    beforeSave: async (d, rec) => {
      const c = cajaById(d.cajaId);
      if (!c) {
        toast(T("Selecciona la caja menor", "Choose the petty cash box"), 1);
        return false;
      }
      if (!d.clase) d.clase = d.tipo === "Ingreso" ? "Reposición" : "Otros";
      if (d.tipo === "Egreso") {
        const s =
          cajaSaldo(c.id) +
          (rec && rec.data.cajaId === c.id ? cajaSig(rec) * -1 : 0);
        if (
          num(d.valor) > s &&
          !(await confirmBox(
            T(
              `El gasto (${money(d.valor)}) supera el saldo de la caja (${money(s)}). ¿Registrarlo de todas formas?`,
              `The expense (${money(d.valor)}) exceeds the box balance (${money(s)}). Record anyway?`,
            ),
          ))
        )
          return false;
      }
      return d;
    },
    title1: (d) => {
      const c = cajaById(d.cajaId);
      return (
        (d.tipo === "Ingreso"
          ? T("Ingreso", "Income")
          : T("Egreso", "Expense")) + (c ? " · " + c.data.nombre : "")
      );
    },
  };

  MODS.cajas = {
    one: ["Caja menor", "Petty cash box"],
    sede: false,
    sedeFrom: (d) => d.sedeC,
    needStaff: true,
    files: false,
    fields: [
      {
        k: "nombre",
        l: ["Nombre de la caja", "Box name"],
        req: 1,
        w: 3,
        hint: [
          "Ej. Caja menor recepción Medellín",
          "e.g. Medellín front desk petty cash",
        ],
      },
      {
        k: "sedeC",
        l: ["Sede", "Location"],
        t: "sel",
        opts: [
          ["MED", "Medellín"],
          ["BOG", "Bogotá"],
        ],
        req: 1,
        def: () => (S.sede !== "ALL" ? S.sede : "MED"),
        w: 1,
      },
      {
        k: "tipo",
        l: ["Tipo", "Type"],
        t: "sel",
        opts: ["Sede", "Empleado", "Gerencia", "Otra"],
        def: "Sede",
        w: 2,
      },
      {
        k: "responsable",
        l: ["Responsable / custodio", "Custodian"],
        t: "staff",
        w: 3,
      },
      {
        k: "capital",
        l: ["Capital asignado (fondo fijo)", "Assigned capital (fixed fund)"],
        t: "money",
        req: 1,
        w: 2,
      },
      {
        k: "umbral",
        l: ["Alertar con saldo bajo (%)", "Low-balance alert (%)"],
        t: "num",
        def: 20,
        w: 1,
      },
      {
        sec: ["Acceso", "Access"],
        k: "privada",
        l: ["¿Quién puede verla?", "Who can see it?"],
        t: "sel",
        opts: () => [
          [
            "No",
            T(
              "Personal autorizado (según la lista de abajo)",
              "Authorized staff (per list below)",
            ),
          ],
          ["Sí", T("Solo super administradores", "Super admins only")],
        ],
        def: "No",
        w: 4,
      },
      { k: "activa", l: ["Activa", "Active"], t: "bool", def: "Sí", w: 2 },
      {
        k: "acceso",
        l: [
          "Empleados con acceso (si la dejas vacía, la ve todo el personal con permiso de cajas de esa sede)",
          "Staff with access (if empty, all staff with petty cash permission at that location)",
        ],
        t: "list",
        cols: [
          {
            k: "email",
            l: ["Empleado", "Employee"],
            t: "sel",
            opts: () =>
              S.staff.filter((s) => s.active).map((s) => [s.email, s.name]),
          },
        ],
        addL: ["Agregar empleado", "Add employee"],
        show: (d) => d.privada !== "Sí",
      },
      { k: "obs", l: ["Observaciones", "Notes"], t: "textarea", w: 6 },
    ],
    beforeSave: async (d) => {
      d.usuarios =
        d.privada === "Sí"
          ? []
          : (d.acceso || []).map((x) => x.email).filter(Boolean);
      return d;
    },
  };
}

export {
  CAJA_CLASES,
  CAJA_ING,
  CAJA_CLASE_GASTO,
  cajaById,
  cajaOpts,
  cajaSig,
  cajaSaldo,
  installCajaModulo,
};
