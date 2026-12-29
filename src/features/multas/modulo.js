import { MODS } from "../../core/registro.js";
import { esc, money, num, plateH } from "../../core/utils.js";
import { MULTA_MOTIVOS } from "../../domain/constantes.js";
import { MULTA_COL, multaStage } from "../../domain/estados.js";
import { statusPill } from "../../domain/pagos.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMultasModulo() {
  MODS.multas = {
    one: ["Fotomulta", "Traffic fine"],
    needMotos: true,
    statusKey: "etapa",
    statusFn: (d) => multaStage(d),
    sort: "fMulta",
    formSize: "lg",
    ref: (d) => d.placa,
    fields: [
      {
        sec: ["Fotomulta", "Fine"],
        k: "placa",
        l: ["Placa", "Plate"],
        t: "placa",
        req: 1,
        w: 1,
        all: 1,
      },
      {
        k: "fMulta",
        l: ["Fecha de la multa", "Fine date"],
        t: "date",
        req: 1,
        w: 1,
      },
      {
        k: "numero",
        l: ["N.º multa / comparendo", "Fine no."],
        req: 1,
        w: 2,
      },
      { k: "ciudad", l: ["Ciudad", "City"], w: 1 },
      {
        k: "infraccion",
        l: ["Tipo / infracción", "Violation"],
        w: 1,
        hint: ["Ej. VEL/70KM", "e.g. SPEED/70KM"],
      },
      {
        k: "valorReal",
        l: ["Tarifa real (tránsito)", "Actual fine amount"],
        t: "money",
        req: 1,
      },
      {
        k: "valorCobro",
        l: ["Cobro al cliente", "Charged to customer"],
        t: "money",
      },
      {
        k: "margen",
        l: ["Diferencia", "Difference"],
        t: "calc",
        calc: (d) => num(d.valorCobro) - num(d.valorProveedor || d.valorReal),
        fmt: money,
      },
      {
        sec: ["Infractor y contrato", "Offender & contract"],
        k: "cliente",
        l: ["Cliente infractor", "Customer"],
        w: 2,
      },
      { k: "doc", l: ["Documento", "ID"], w: 2 },
      { k: "cel", l: ["Teléfono", "Phone"], t: "tel", w: 2 },
      { k: "correo", l: ["Correo", "Email"], t: "email", w: 2 },
      {
        k: "contrato",
        l: ["Contrato de alquiler", "Rental contract"],
        w: 2,
      },
      { k: "empresa", l: ["Empresa propietaria", "Owner company"], w: 2 },
      {
        sec: ["Gestión con el cliente", "Customer follow-up"],
        k: "fContacto",
        l: ["Primer contacto", "First contact"],
        t: "date",
      },
      {
        k: "respuesta",
        l: ["Respuesta del cliente", "Customer response"],
        t: "sel",
        opts: [
          "Sin contactar",
          "No contesta",
          "Acepta pagar",
          "Pagará luego",
          "Se niega",
          "Pagó",
        ],
        def: "Sin contactar",
      },
      {
        k: "clientePago",
        l: ["¿Pagada por el cliente?", "Paid by customer?"],
        t: "bool",
        def: "No",
      },
      {
        k: "fPagoCliente",
        l: ["Fecha pago cliente", "Customer payment date"],
        t: "date",
        show: (d) => d.clientePago === "Sí",
      },
      {
        k: "formaPago",
        l: ["Forma de pago", "Payment method"],
        t: "sel",
        opts: ["Bold", "Efectivo", "Transferencia", "Depósito", "Otro"],
        show: (d) => d.clientePago === "Sí",
      },
      {
        k: "motivoNoPago",
        l: ["Situación / motivo de no pago", "Non-payment reason"],
        t: "sel",
        opts: MULTA_MOTIVOS,
        w: 2,
        show: (d) => d.clientePago !== "Sí",
      },
      {
        k: "proxContacto",
        l: ["Próximo contacto", "Next follow-up"],
        t: "date",
        w: 1,
        show: (d) => d.clientePago !== "Sí",
      },
      {
        k: "pagosFallidos",
        l: ["Intentos fallidos / notas de cobro", "Failed attempts / notes"],
        w: 3,
      },
      {
        sec: ["Proveedor de pago", "Payment provider"],
        k: "reportada",
        l: ["¿Reportada al proveedor?", "Reported to provider?"],
        t: "bool",
        def: "No",
      },
      { k: "proveedor", l: ["Proveedor", "Provider"], def: "Mateo" },
      {
        k: "fReporte",
        l: ["Fecha de reporte", "Report date"],
        t: "date",
      },
      {
        k: "valorProveedor",
        l: ["Valor pagado al proveedor", "Paid to provider"],
        t: "money",
      },
      {
        k: "fPagoProveedor",
        l: ["Fecha pago proveedor", "Provider payment date"],
        t: "date",
      },
      {
        k: "bajada",
        l: ["¿Bajada del sistema?", "Removed from system?"],
        t: "bool",
        def: "No",
      },
      {
        k: "fBajada",
        l: ["Fecha bajada", "Removal date"],
        t: "date",
        show: (d) => d.bajada === "Sí",
      },
      { k: "notas", l: ["Notas", "Notes"], t: "textarea", w: 6 },
    ],
    tabs: [
      {
        k: "act",
        l: ["En gestión", "Active"],
        fn: (d) => multaStage(d) !== "Cerrada",
      },
      {
        k: "base",
        l: ["Base de datos (cerradas)", "Archive (closed)"],
        fn: (d) => multaStage(d) === "Cerrada",
      },
      { k: "all", l: ["Todas", "All"], fn: () => true },
    ],
    statuses: [
      "Registrada",
      "Contactado",
      "Pagada por cliente",
      "Reportada",
      "Cerrada",
    ],
    cols: [
      { k: "fMulta", l: ["Fecha", "Date"], t: "date", nw: 1 },
      { k: "placa", l: ["Placa", "Plate"], t: "placa" },
      { k: "numero", l: ["N.º multa", "Fine no."] },
      { k: "cliente", l: ["Cliente", "Customer"] },
      { k: "contrato", l: ["Contrato", "Contract"] },
      { k: "valorReal", l: ["Tarifa", "Fine"], t: "money", sum: 1 },
      { k: "valorCobro", l: ["Cobro", "Charged"], t: "money", sum: 1 },
      {
        k: "etapa",
        l: ["Etapa", "Stage"],
        sv: (r) => multaStage(r.data),
        f: (r, d) => statusPill(multaStage(d), MULTA_COL),
      },
      { k: "respuesta", l: ["Respuesta", "Response"], t: "tr" },
    ],
    head: (r, d) =>
      `<div class="mhero" style="margin-bottom:14px">${plateH(d.placa)} <b>${esc(d.numero || "")}</b> ${statusPill(multaStage(d), MULTA_COL)}</div>`,
  };
}

export { installMultasModulo };
