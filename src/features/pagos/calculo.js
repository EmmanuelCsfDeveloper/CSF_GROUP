import { T } from "../../core/i18n.js";
import { num, pad } from "../../core/utils.js";

const pgNomina = (d) =>
  ["Salarios", "Honorarios"].includes(d.concepto) ||
  d.frecuencia === "Quincenal";

const pgQ = (d) => d.frecuencia === "Quincenal";

function pgDues0(d, ym) {
  const last = new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();
  const D = (n) =>
    ym +
    "-" +
    pad(Math.min(pgNomina(d) && num(n) >= 30 ? last : num(n) || 1, last));
  if (pgQ(d))
    return [
      {
        k: ym + "-Q1",
        lbl: T("1.ª quincena", "1st half"),
        due: D(d.dia || 15),
        valor: Math.round(num(d.valor) / 2),
      },
      {
        k: ym + "-Q2",
        lbl: T("2.ª quincena", "2nd half"),
        due: D(d.dia2 || 30),
        valor: num(d.valor) - Math.round(num(d.valor) / 2),
      },
    ];
  return [
    {
      k: ym,
      lbl: T("Mensual", "Monthly"),
      due: D(d.dia),
      valor: num(d.valor),
    },
  ];
}

export { pgNomina, pgQ, pgDues0 };
