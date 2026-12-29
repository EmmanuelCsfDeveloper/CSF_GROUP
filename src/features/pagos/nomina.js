import { T } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installPagosNomina() {
  /* ===== Pagos mensuales y quincenales (nómina) ===== */
  (function () {
    const M = MODS.pagos;
    const c = M.fields.find((f) => f.k === "concepto");
    if (c && !c.opts.includes("Honorarios")) c.opts.splice(4, 0, "Honorarios");
    const r = M.fields.find((f) => f.k === "referencia");
    if (r) {
      delete r.req;
      r.l = ["Referencia / convenio de pago", "Payment reference"];
    }
    const i = M.fields.findIndex((f) => f.k === "detalle");
    M.fields.splice(
      i + 1,
      0,
      {
        k: "grupoEmp",
        l: ["Empresa del grupo", "Group company"],
        t: "sel",
        opts: ["Rentals", "Compra", "Software", "General"],
        def: "General",
        w: 2,
      },
      {
        k: "frecuencia",
        l: ["Frecuencia", "Frequency"],
        t: "sel",
        opts: () => [
          ["Mensual", T("Mensual (un pago)", "Monthly (one payment)")],
          [
            "Quincenal",
            T("Quincenal (dos pagos al mes)", "Bi-weekly (two payments)"),
          ],
        ],
        def: "Mensual",
        w: 2,
      },
    );
    const v = M.fields.findIndex((f) => f.k === "dia");
    M.fields[v].l = [
      "Día de pago (1.ª quincena o único)",
      "Pay day (1st or only)",
    ];
    M.fields.splice(v + 1, 0, {
      k: "dia2",
      l: ["Día 2.ª quincena", "2nd pay day"],
      t: "num",
      def: 30,
      w: 1,
      show: (d) => d.frecuencia === "Quincenal",
    });
    const o = M.fields.findIndex((f) => f.k === "enlace");
    M.fields.splice(
      o,
      0,
      {
        sec: [
          "Datos bancarios y seguridad social",
          "Bank data & social security",
        ],
        k: "banco",
        l: ["Banco", "Bank"],
        w: 2,
      },
      {
        k: "tipoCuenta",
        l: ["Tipo de cuenta", "Account type"],
        t: "sel",
        opts: ["Ahorros", "Corriente", "Nequi / Daviplata", "Otro"],
        w: 2,
      },
      { k: "cuenta", l: ["N.º de cuenta", "Account no."], w: 2 },
      {
        k: "segSocial",
        l: [
          "Aporte de seguridad social (mensual)",
          "Social security (monthly)",
        ],
        t: "money",
        w: 2,
        hint: [
          "Informativo: el pago de la planilla se registra aparte",
          "Informative: the payroll contribution is recorded separately",
        ],
      },
    );
  })();
}

export { installPagosNomina };
