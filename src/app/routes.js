import { perezosa } from "./perezosas.js";
import { load, loadMotos, loadStaff } from "../core/data.js";
import { T } from "../core/i18n.js";
import { can, isSuper, lvl } from "../core/permissions.js";
import { MODS } from "../core/registro.js";
import { S } from "../core/state.js";
import { $ } from "../core/utils.js";
import { viewAlertas } from "../features/alertas/index.js";
import { viewClientes } from "../features/clientes/vista.js";
import { viewCompraventa } from "../features/compraventa/vista.js";
import { viewControl } from "../features/control/vista.js";
import { viewDanosTabs } from "../features/danos/vista.js";
import { viewGastosTabs } from "../features/gastos/pestanas.js";
import { viewIngresos } from "../features/ingresos/vista.js";
import { viewDash } from "../features/inicio/dashboard.js";
import { viewInventario } from "../features/inventario/vista.js";
import { viewMotos } from "../features/motos/vista.js";
import { viewMultas } from "../features/multas/vista.js";
import { viewPagos } from "../features/pagos/vista.js";
import { viewTareas } from "../features/tareas/index.js";
import { viewUsuarios } from "../features/usuarios/index.js";
import { listView } from "../ui/list.js";

/* ================= ROUTES / NAV ================= */
const anyInv = () =>
  ["consume", "sell", "receive", "transfer", "viewAll", "editCatalog"].some(
    can,
  ) || ["point", "super", "admin"].includes(S.me.role);

const LV = (mod, desc) => ({
  fn: (el) => {
    el.innerHTML = desc
      ? `<div class="page-h"><div><p>${desc()}</p></div></div><div data-l></div>`
      : "<div data-l></div>";
    const t = $("[data-l]", el);
    t.innerHTML = '<div class="spin"></div>';
    return Promise.all([
      load(mod),
      MODS[mod].needMotos ? loadMotos() : null,
      loadStaff(),
    ]).then(() => listView(mod, t, {}));
  },
  mods: [mod],
  show: () => lvl(mod) >= 1,
});

const ROUTES = {
  inicio: {
    t: ["Inicio", "Home"],
    icon: "home",
    g: 0,
    fn: viewDash,
    mods: [
      "motos",
      "reservas",
      "gastos",
      "ingresos",
      "multas",
      "depositos",
      "control",
      "taller",
      "danos",
      "tareas",
    ],
    show: () => true,
  },
  alertas: {
    t: ["Alertas", "Alerts"],
    icon: "bolt",
    g: 0,
    fn: viewAlertas,
    show: () => true,
    cnt: 1,
  },
  tareas: {
    t: ["Tareas y calendario", "Tasks & calendar"],
    icon: "cal",
    g: 0,
    fn: viewTareas,
    mods: ["tareas"],
    show: () => lvl("tareas") >= 1,
  },
  clientes: {
    t: ["Clientes", "Customers"],
    icon: "users",
    g: 1,
    fn: viewClientes,
    mods: ["clientes"],
    show: () => lvl("clientes") >= 1,
  },
  reservas: {
    t: ["Reservas", "Bookings"],
    icon: "key",
    g: 1,
    fn: perezosa(() => import("../features/reservas/vista.js"), "viewReservas"),
    mods: ["reservas"],
    show: () => lvl("reservas") >= 1,
  },
  depositos: Object.assign(
    LV("depositos", () =>
      T(
        "Depósitos de clientes. Al registrar uno se genera la constancia para enviarle al cliente.",
        "Customer deposits. Each new one generates a receipt to send to the customer.",
      ),
    ),
    { t: ["Depósitos", "Deposits"], icon: "hand", g: 1 },
  ),
  motos: {
    t: ["Motos", "Motorcycles"],
    icon: "bike",
    g: 1,
    fn: viewMotos,
    mods: ["motos"],
    show: () => lvl("motos") >= 1,
  },
  control: {
    t: ["Control de motos", "Service tickets"],
    icon: "clip",
    g: 1,
    fn: viewControl,
    mods: ["control"],
    show: () => lvl("control") >= 1,
  },
  taller: {
    t: ["Taller interno", "Internal shop"],
    icon: "wrench",
    g: 1,
    fn: perezosa(() => import("../features/taller/vista.js"), "viewTaller"),
    mods: ["taller"],
    show: () => lvl("taller") >= 1,
  },
  multas: {
    t: ["Fotomultas", "Traffic fines"],
    icon: "ticket",
    g: 1,
    fn: viewMultas,
    mods: ["multas"],
    show: () => lvl("multas") >= 1,
  },
  danos: {
    t: ["Daños de motos", "Damages"],
    icon: "alert",
    g: 1,
    fn: viewDanosTabs,
    mods: ["danos", "partes"],
    show: () => lvl("danos") >= 1,
  },
  inventario: {
    t: ["Inventario general", "General inventory"],
    icon: "box",
    g: 2,
    fn: viewInventario,
    mods: ["inventario"],
    show: anyInv,
  },
  compraventa: {
    t: ["Compraventa", "Dealership"],
    icon: "tag",
    g: 2,
    fn: viewCompraventa,
    mods: ["cventa"],
    show: () => lvl("compraventa") >= 1,
  },
  revcore: {
    t: ["Revcore", "Revcore"],
    icon: "star",
    g: 2,
    fn: perezosa(() => import("../features/revcore/vista.js"), "viewRevcore"),
    mods: ["revcore"],
    show: () => lvl("revcore") >= 1,
  },
  gastosLV: Object.assign(
    LV("gastos", () =>
      T(
        "Compras y pagos del día a día. Si el gasto aplica a una moto, escribe la placa y pasa solo a su hoja de vida. Los repuestos comprados pueden entrar directo al inventario.",
        "Daily purchases and payments. If it applies to a bike, enter the plate and it flows into its service record. Purchased parts can go straight into inventory.",
      ),
    ),
    { t: ["Gastos y costos", "Expenses"], icon: "cash", g: -1 },
  ),
  gastos: {
    t: ["Gastos y costos", "Expenses"],
    icon: "cash",
    g: 3,
    fn: viewGastosTabs,
    mods: ["gastos", "viajes", "viajegasto"],
    show: () => lvl("gastos") >= 1 || lvl("viajes") >= 1,
  },
  ingresos: {
    t: ["Ventas e ingresos", "Sales & income"],
    icon: "money",
    g: 3,
    fn: viewIngresos,
    mods: ["ingresos"],
    show: () => lvl("ingresos") >= 1,
  },
  caja: {
    t: ["Cajas menores", "Petty cash"],
    icon: "cash",
    g: 3,
    fn: perezosa(() => import("../features/caja/vista.js"), "viewCaja"),
    mods: ["caja", "cajas"],
    show: () => lvl("caja") >= 1,
  },
  pagos: {
    t: ["Pagos mensuales", "Monthly payments"],
    icon: "repeat",
    g: 3,
    fn: viewPagos,
    mods: ["pagos"],
    show: () => lvl("pagos") >= 1,
  },
  prestamos: Object.assign(
    LV("prestamos", () =>
      T(
        "Préstamos a empleados y externos. Solo visible para el super administrador; no afecta los informes financieros.",
        "Loans to employees and third parties. Super admin only; does not affect financial reports.",
      ),
    ),
    { t: ["Préstamos", "Loans"], icon: "hand", g: 3 },
  ),
  inversiones: Object.assign(LV("inversiones"), {
    t: ["Inversiones y cotizaciones", "Investments & quotes"],
    icon: "build",
    g: 3,
  }),
  compras: Object.assign(LV("compras"), {
    t: ["Pedidos de motos", "Motorcycle orders"],
    icon: "truck",
    g: 3,
  }),
  inasistencias: Object.assign(LV("inasistencias"), {
    t: ["Inasistencias", "Absences"],
    icon: "user",
    g: 3,
  }),
  reportes: {
    t: ["Reportes financieros", "Financial reports"],
    icon: "chart",
    g: 3,
    fn: perezosa(() => import("../features/reportes/vista.js"), "viewReportes"),
    mods: ["gastos", "ingresos", "caja", "cventa", "fin_ajuste"],
    show: () => isSuper(),
  },
  usuarios: {
    t: ["Usuarios y permisos", "Users & permissions"],
    icon: "users",
    g: 4,
    fn: viewUsuarios,
    show: () => can("manageUsers"),
  },
  config: {
    t: ["Configuración", "Settings"],
    icon: "cog",
    g: 4,
    fn: perezosa(
      () => import("../features/configuracion/index.js"),
      "viewConfig",
    ),
    show: () => isSuper(),
  },
  importar: {
    t: ["Importar datos", "Import data"],
    icon: "upload",
    g: 4,
    fn: perezosa(
      () => import("../features/importador/vista.js"),
      "viewImportar",
    ),
    show: () => isSuper(),
  },
};

const GASTOS_LIST_FN = (el) => ROUTES.gastosLV.fn(el);

export { anyInv, LV, ROUTES, GASTOS_LIST_FN };
