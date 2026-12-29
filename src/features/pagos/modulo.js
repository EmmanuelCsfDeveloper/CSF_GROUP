import { MODS } from "../../core/registro.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installPagosModulo() {
  MODS.pagos = {
    one: ["Pago mensual", "Monthly payment"],
    sede: false,
    fields: [
      {
        k: "empresa",
        l: ["Empresa / beneficiario", "Payee"],
        req: 1,
        w: 2,
      },
      {
        k: "concepto",
        l: ["Concepto", "Category"],
        t: "sel",
        req: 1,
        opts: [
          "Alquiler",
          "Servicios públicos",
          "Internet/Telefonía",
          "Salarios",
          "Seguridad social",
          "Seguros",
          "Leasing/Crédito",
          "Software",
          "Impuestos",
          "Otro",
        ],
        w: 2,
      },
      {
        k: "detalle",
        l: ["Detalle", "Detail"],
        w: 2,
        hint: ["Ej. Internet oficina Poblado", "e.g. Poblado office internet"],
      },
      {
        k: "representante",
        l: ["Titular / representante", "Account holder"],
        w: 2,
      },
      { k: "documento", l: ["Documento / NIT", "ID / Tax ID"], w: 2 },
      {
        k: "referencia",
        l: ["Referencia de pago", "Payment reference"],
        req: 1,
        w: 2,
      },
      {
        k: "valor",
        l: ["Valor mensual", "Monthly amount"],
        t: "money",
        w: 2,
      },
      {
        k: "dia",
        l: ["Día de vencimiento", "Due day"],
        t: "num",
        req: 1,
        w: 1,
      },
      {
        k: "avisar",
        l: ["Avisar días antes", "Remind days before"],
        t: "num",
        def: 3,
        w: 1,
      },
      {
        k: "medio",
        l: ["Medio de pago", "Pay via"],
        t: "sel",
        opts: ["En línea", "Banco", "Débito automático", "Efectivo"],
        w: 1,
      },
      {
        k: "sedeP",
        l: ["Sede", "Location"],
        t: "sel",
        opts: ["Medellín", "Bogotá", "General"],
        w: 1,
      },
      {
        k: "activo",
        l: ["Activo", "Active"],
        t: "bool",
        def: "Sí",
        w: 1,
      },
      { k: "enlace", l: ["Enlace de pago", "Payment link"], w: 3 },
      { k: "obs", l: ["Novedades", "Notes"], t: "textarea", w: 6 },
    ],
  };
}

export { installPagosModulo };
