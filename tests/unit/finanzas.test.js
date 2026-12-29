import { expect, test } from "vitest";
import { diaHabilAntes, esFestivo } from "../../src/domain/festivos.js";
import { pgDues0 } from "../../src/features/pagos/calculo.js";
import { ctTot } from "../../src/features/contratos/modulo.js";
import { boldCalc } from "../../src/features/ingresos/bold-software.js";

test("festivos de Colombia, fijos y móviles", () => {
  for (const f of ["2026-01-12", "2026-04-03", "2026-06-15", "2026-07-20"])
    expect(esFestivo(f), f).toBe(true);
  expect(esFestivo("2026-06-17")).toBe(false);
});

test("un pago en domingo o festivo se adelanta al día hábil anterior", () => {
  expect(diaHabilAntes("2026-06-15")).toBe("2026-06-13"); /* lunes festivo */
  expect(diaHabilAntes("2026-06-17")).toBe("2026-06-17");
});

test("la nómina quincenal se parte sin perder pesos", () => {
  const dues = pgDues0(
    { concepto: "Salarios", frecuencia: "Quincenal", valor: 1500001 },
    "2026-02",
  );
  expect(dues.map((d) => d.due)).toEqual(["2026-02-15", "2026-02-28"]);
  expect(dues[0].valor + dues[1].valor).toBe(1500001);
});

test("el total del contrato aplica descuento, extras e IVA antes del saldo", () => {
  expect(
    ctTot({
      tarifa: "200.000",
      dias: 3,
      descuento: 50000,
      extras: [{ valor: 30000 }],
      ivaPct: 19,
      pagos: [{ valor: 300000 }],
    }),
  ).toEqual({
    base: 600000,
    ext: 30000,
    sub: 580000,
    imp: 110200,
    total: 690200,
    pag: 300000,
    saldo: 390200,
  });
});

test("Bold: el neto se redondea al final y cuadra con el descuento", () => {
  const r = boldCalc(1190000, 1000000);
  expect(r).toMatchObject({ com: 26361, rr: 17850, ri: 2380, net: 1143409 });
  expect(r.desc + r.net).toBe(1190000);
  expect(boldCalc(0, 0).net).toBe(0);
});
