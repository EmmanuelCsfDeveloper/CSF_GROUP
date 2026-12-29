import { MODS } from "../../core/registro.js";
import { money, num, today } from "../../core/utils.js";
import { pagosCols, statusPill, sumL } from "../../domain/pagos.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installInversionesModulo() {
  MODS.inversiones = {
    one: ["Inversión / cotización", "Investment / quote"],
    statusKey: "estado",
    formSize: "lg",
    fields: [
      { k: "titulo", l: ["Descripción corta", "Title"], req: 1, w: 4 },
      {
        k: "categoria",
        l: ["Categoría", "Category"],
        t: "sel",
        opts: [
          "Mobiliario",
          "Locativa/Obra",
          "Reparación",
          "Equipos",
          "Tecnología",
          "Otro",
        ],
        req: 1,
      },
      {
        k: "proveedor",
        l: ["Proveedor / contratista", "Supplier"],
        w: 2,
      },
      {
        k: "valor",
        l: ["Valor cotizado", "Quoted amount"],
        t: "money",
        req: 1,
      },
      {
        k: "fCotiz",
        l: ["Fecha de cotización", "Quote date"],
        t: "date",
        def: today,
      },
      {
        k: "aprob",
        l: ["Aprobación", "Approval"],
        t: "sel",
        opts: ["Pendiente", "Aprobada", "Rechazada"],
        def: "Pendiente",
      },
      {
        k: "fAprob",
        l: ["Fecha de aprobación", "Approval date"],
        t: "date",
      },
      {
        k: "estado",
        l: ["Estado", "Status"],
        t: "sel",
        opts: [
          "Cotizada",
          "Aprobada",
          "En ejecución",
          "Terminada",
          "Cancelada",
        ],
        def: "Cotizada",
      },
      { k: "fInicio", l: ["Inicio de obra", "Start date"], t: "date" },
      { k: "fFin", l: ["Fin estimado / real", "End date"], t: "date" },
      { k: "encargado", l: ["Encargado", "In charge"], w: 2 },
      {
        k: "anticipos",
        l: ["Anticipos y pagos", "Advances & payments"],
        t: "list",
        cols: pagosCols,
        total: (r) => sumL(r),
        addL: ["Registrar pago", "Record payment"],
      },
      {
        k: "desc",
        l: ["Detalle / alcance", "Scope"],
        t: "textarea",
        w: 6,
      },
    ],
    cols: [
      { k: "fCotiz", l: ["Cotización", "Quote"], t: "date", nw: 1 },
      { k: "titulo", l: ["Descripción", "Description"] },
      { k: "categoria", l: ["Categoría", "Category"], t: "tr" },
      { k: "proveedor", l: ["Proveedor", "Supplier"] },
      { k: "valor", l: ["Valor", "Amount"], t: "money", sum: 1 },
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
        sv: (r) => num(r.data.valor) - sumL(r.data.anticipos),
        f: (r, d) => money(num(d.valor) - sumL(d.anticipos)),
        sum: 1,
      },
      {
        k: "estado",
        l: ["Estado", "Status"],
        f: (r, d) =>
          statusPill(d.estado, {
            Cotizada: "",
            Aprobada: "blue",
            "En ejecución": "amber",
            Terminada: "green",
            Cancelada: "red",
          }),
      },
    ],
  };
}

export { installInversionesModulo };
