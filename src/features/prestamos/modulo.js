import { T } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { money, num, today } from "../../core/utils.js";
import { danoEstado, planHtml } from "../../domain/estados.js";
import { dueBadge, nextDue, pagosCols, sumL } from "../../domain/pagos.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installPrestamosModulo() {
  MODS.prestamos = {
    one: ["Préstamo / compromiso", "Loan"],
    sede: false,
    statusKey: "estado",
    statusFn: (d) =>
      danoEstado(Object.assign({}, d, { items: [{ valor: d.total }] })),
    formSize: "lg",
    fields: [
      {
        k: "responsable",
        l: ["Responsable del crédito", "Borrower"],
        req: 1,
        w: 3,
      },
      {
        k: "tipo",
        l: ["Tipo", "Type"],
        t: "sel",
        opts: ["Empleado", "Externo"],
        def: "Empleado",
        w: 1,
      },
      { k: "doc", l: ["Documento", "ID"], w: 2 },
      { k: "cel", l: ["Teléfono", "Phone"], t: "tel", w: 2 },
      {
        k: "referencia",
        l: ["Referencia del compromiso", "Purpose"],
        req: 1,
        w: 2,
      },
      {
        k: "fecha",
        l: ["Fecha del préstamo", "Loan date"],
        t: "date",
        def: today,
        w: 2,
      },
      {
        k: "total",
        l: ["Valor total", "Total amount"],
        t: "money",
        req: 1,
        w: 2,
      },
      {
        sec: ["Acuerdo de pago", "Payment agreement"],
        k: "cuotaInicial",
        l: ["Cuota inicial", "Initial payment"],
        t: "money",
        w: 2,
      },
      { k: "cuotas", l: ["N.º cuotas", "Installments"], t: "num", w: 1 },
      {
        k: "valorCuota",
        l: ["Valor cuota", "Installment"],
        t: "money",
        w: 1,
      },
      {
        k: "periodicidad",
        l: ["Periodicidad", "Frequency"],
        t: "sel",
        opts: ["Mensual", "Quincenal", "Semanal", "Única"],
        def: "Mensual",
        w: 1,
      },
      {
        k: "fInicio",
        l: ["Primera cuota", "First due date"],
        t: "date",
        w: 1,
      },
      { k: "acuerdo", l: ["Acuerdo", "Agreement"], w: 2 },
      {
        k: "pagos",
        l: ["Pagos recibidos", "Payments received"],
        t: "list",
        cols: pagosCols,
        total: (r) => sumL(r),
        addL: ["Registrar pago", "Record payment"],
      },
      { k: "obs", l: ["Novedades", "Notes"], t: "textarea", w: 6 },
    ],
    cols: [
      { k: "fecha", l: ["Fecha", "Date"], t: "date", nw: 1 },
      { k: "responsable", l: ["Responsable", "Borrower"] },
      { k: "tipo", l: ["Tipo", "Type"], t: "tr" },
      { k: "referencia", l: ["Referencia", "Purpose"] },
      { k: "total", l: ["Total", "Total"], t: "money", sum: 1 },
      {
        k: "pagado",
        l: ["Pagado", "Paid"],
        t: "money",
        sv: (r) => sumL(r.data.pagos),
        f: (r, d) => money(sumL(d.pagos)),
        sum: 1,
      },
      {
        k: "saldo",
        l: ["Saldo", "Balance"],
        t: "money",
        sv: (r) => num(r.data.total) - sumL(r.data.pagos),
        f: (r, d) => `<b>${money(num(d.total) - sumL(d.pagos))}</b>`,
        sum: 1,
      },
      {
        k: "prox",
        l: ["Próxima cuota", "Next due"],
        f: (r, d) => {
          const n = nextDue(d, d.total);
          return n
            ? dueBadge(n.fecha)
            : `<span class="pill green">${T("Pagado", "Paid")}</span>`;
        },
      },
    ],
    detail: (rec, el, d) => planHtml(el, d, num(d.total)),
  };
}

export { installPrestamosModulo };
