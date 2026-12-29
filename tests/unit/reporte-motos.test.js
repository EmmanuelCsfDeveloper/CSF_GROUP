import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { S } from "../../src/core/state.js";
import {
  rmDias,
  rmIndice,
  rmModelos,
  rmPeriodo,
  rmPrevio,
  rmStats,
} from "../../src/features/reportes/motos.js";
import { rmRevisarPlacas } from "../../src/features/reportes/motos-calidad.js";

const moto = (placa, modelo = "XR") => ({
  id: placa,
  data: { placa, marca: "Honda", modelo, estado: "Disponible" },
});
const reserva = (placa, fRec, fDev, estado = "Finalizada") => ({
  id: placa + fRec,
  data: { placa, fRec, fDev, estado },
});
const venta = (placa, fecha, precio, mas) => ({
  id: "v" + placa + fecha,
  data: { placa, fecha, concepto: "Lavada", cantidad: 1, precio, ...mas },
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 5, 16, 12));
});
afterEach(() => {
  vi.useRealTimers();
  S.cache = {};
});

const stats = (per, { reservas = [], ingresos = [], motos }) => {
  S.cache = { motos: motos || [moto("AAA11A")], reservas, ingresos };
  rmRevisarPlacas();
  const p = rmPeriodo(per, "2026-01-01");
  return rmIndice(S.cache.motos).map((x) => rmStats(x, ...p));
};

describe("periodos del reporte", () => {
  it("los días que faltan no cuentan", () => {
    expect(rmDias("2026-06-01", "2026-06-30")).toBe(16);
    expect(rmDias("2026-05-01", "2026-05-31")).toBe(31);
  });
  it("Todo empieza en el primer registro y un rango al revés se corrige", () => {
    expect(rmPeriodo({ per: "todo" }, "2026-02-03")).toEqual([
      "2026-02-03",
      "2026-06-16",
    ]);
    expect(
      rmPeriodo({ per: "rango", d1: "2026-05-09", d2: "2026-05-01" }),
    ).toEqual(["2026-05-01", "2026-05-09"]);
  });
  it("compara con los mismos días del periodo anterior", () => {
    const previo = (st) => rmPrevio(st, ...rmPeriodo(st, "2026-01-01"));
    expect(previo({ per: "mes", ym: "2026-06" })).toEqual([
      "2026-05-01",
      "2026-05-16",
    ]);
    expect(previo({ per: "mes", ym: "2026-03" })).toEqual([
      "2026-02-01",
      "2026-02-28",
    ]);
    expect(previo({ per: "mes", ym: "2026-01" })).toEqual([
      "2025-12-01",
      "2025-12-31",
    ]);
    expect(previo({ per: "ano", y: "2026" })).toEqual([
      "2025-01-01",
      "2025-06-16",
    ]);
    expect(previo({ per: "30" })).toEqual(["2026-04-18", "2026-05-17"]);
    expect(previo({ per: "todo" })).toBeNull();
    expect(previo({ per: "mes", ym: "2026-09" })).toBeNull();
  });
});

describe("uso de cada moto", () => {
  const mes = (ym) => ({ per: "mes", ym });
  it("alquilada todo el mes en curso es 100 %", () => {
    const [x] = stats(mes("2026-06"), {
      reservas: [reserva("AAA11A", "2026-05-20", "2026-07-05", "Entregada")],
    });
    expect(x).toMatchObject({ occ: 16, pct: 100, enCurso: true, idle: 0 });
  });
  it("si sigue alquilada al cierre, el último día cuenta", () => {
    const [x] = stats(mes("2026-05"), {
      reservas: [reserva("AAA11A", "2026-05-22", "2026-06-02")],
    });
    expect(x).toMatchObject({ alq: 1, occ: 10, idle: 14 });
  });
  it("las reservas por salir y las canceladas no son alquileres", () => {
    const [x] = stats(mes("2026-06"), {
      reservas: [
        reserva("AAA11A", "2026-06-20", "2026-06-22", "Confirmada"),
        reserva("AAA11A", "2026-06-02", "2026-06-04", "Cancelada"),
      ],
    });
    expect(x).toMatchObject({ alq: 0, occ: 0, futuras: 1, idle: null });
  });
  it("suma ingresos del periodo, sin la venta de la moto, y corrige la placa", () => {
    const [x] = stats(mes("2026-06"), {
      ingresos: [
        venta("AAA11A", "2026-06-03", 1000),
        venta("AAA11", "2026-06-04", 500),
        venta("AAA11A", "2026-05-31", 9000),
        venta("AAA11A", "2026-06-05", 8000, { concepto: "Venta moto" }),
      ],
    });
    expect(x).toMatchObject({ tot: 1500, byT: { Lavada: 1500 }, nIng: 2 });
  });
  it("agrupa por modelo sin distinguir mayúsculas", () => {
    const R = stats(mes("2026-06"), {
      motos: [moto("AAA11A"), moto("BBB22B", "xr "), moto("CCC33C", "MT")],
      ingresos: [venta("BBB22B", "2026-06-03", 1000)],
      reservas: [reserva("AAA11A", "2026-06-01", "2026-06-17", "Entregada")],
    });
    const [xr, mt] = rmModelos(R, 16);
    expect(xr).toMatchObject({ n: "Honda XR", motos: 2, pct: 50, prom: 500 });
    expect(xr.disp).toBe(1);
    expect(mt).toMatchObject({ motos: 1, tot: 0 });
  });
});
