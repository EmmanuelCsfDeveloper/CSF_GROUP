import { describe, expect, it } from "vitest";
import { estadoFlota, ocupacion } from "../../src/features/inicio/flota.js";
import {
  edadCartera,
  tramoEdad,
} from "../../src/features/contratos/cartera.js";
import { queMovio } from "../../src/features/reportes/que-movio.js";
import { reposicion } from "../../src/features/revcore/reposicion.js";
import {
  cambio,
  columnas,
  corto,
  escala,
  mesesHasta,
  promedio,
  ranking,
} from "../../src/ui/graficas.js";

describe("escala y ejes", () => {
  it("usa marcas redondas e incluye siempre el cero", () => {
    expect(escala([12, 87])).toEqual({
      min: 0,
      max: 100,
      marcas: [0, 25, 50, 75, 100],
    });
  });
  it("cubre todos los valores, también negativos, nulos o iguales", () => {
    for (const L of [[-5, 20], [-3, -9], [0, 0], [], [1e9], [0.3], [-1, 1]]) {
      const e = escala(L);
      expect(e.min).toBeLessThanOrEqual(Math.min(0, ...L));
      expect(e.max).toBeGreaterThanOrEqual(Math.max(0, ...L));
      expect(e.max).toBeGreaterThan(e.min);
      expect(e.marcas).toContain(0);
      expect(e.marcas.length).toBeLessThanOrEqual(7);
    }
  });
  it("las cantidades no llevan medias unidades en el eje", () => {
    expect(escala([1], 1).marcas).toEqual([0, 1]);
    expect(escala([9, 3], 1).marcas).toEqual([0, 3, 6, 9]);
  });
  it("cuenta los meses cruzando el año", () => {
    expect(mesesHasta("2026-02", 4)).toEqual([
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });
  it("abrevia sin pasar de mil a millón por redondeo", () => {
    expect(corto(1250000)).toBe("1,3 M");
    expect(corto(999900)).toBe("1 M");
    expect(corto(-45000)).toBe("−45 k");
    expect(corto(0)).toBe("0");
  });
});

it("el promedio no cuenta el mes en curso ni los meses antes de empezar", () => {
  const p = (v, mas) => ({ v: [v], ...mas });
  expect(promedio([p(0), p(10), p(0), p(20), p(1, { parcial: true })])).toBe(
    10,
  );
  expect(promedio([p(0), p(0)])).toBe(0);
});

describe("columnas", () => {
  const pts = [10, -5].map((v, i) => ({
    k: `m${i}`,
    eje: "x",
    v: [v],
    tip: `t"${i}`,
  }));
  const una = { series: [{ n: "a", c: "blue" }] };
  it("dibuja las pérdidas debajo del cero", () => {
    const [a, b] = [
      ...columnas(pts, una).matchAll(
        /class="(pos|neg)" style="bottom:([\d.]+)%/g,
      ),
    ];
    expect([a[1], b[1]]).toEqual(["pos", "neg"]);
    expect(+b[2]).toBeLessThan(+a[2]);
  });
  it("cada columna se puede enfocar y dice su valor, escapado", () => {
    expect(columnas(pts, una)).toMatch(
      /tabindex="0"[^>]*aria-label="t&quot;0"/,
    );
    expect(columnas(pts, { ...una, attr: "mes" })).toMatch(
      /<button[^>]*data-mes="m0"[^>]*aria-label="t&quot;0"/,
    );
  });
});

describe("ranking", () => {
  const filas = [50, 30, 10, 6, 4].map((v) => ({ k: `k${v}`, t: `k${v}`, v }));
  it("agrupa lo que sobra para que el total cuadre", () => {
    const h = ranking(filas, { max: 2, attr: "x", fmt: String });
    expect(h.match(/<button/g)).toHaveLength(2);
    expect(h).toMatch(/<div class="f">.*Otros \(3\).*<b>20<\/b> <small>20%/);
  });
  it("no crea «Otros» para esconder un solo registro", () => {
    expect(ranking(filas, { max: 4 })).not.toContain("Otros");
  });
  it("en costos, subir es malo", () => {
    expect(cambio(120, 100)).toContain("bien");
    expect(cambio(120, 100, 1)).toContain("mal");
    expect(cambio(5, 0)).toContain("antes 0");
  });
});

it("la cartera se reparte por antigüedad sin perder saldos", () => {
  expect([0, 7, 8, 30, 31, 60, 61].map(tramoEdad)).toEqual([
    0, 0, 1, 1, 2, 2, 3,
  ]);
  const L = edadCartera([
    { dias: 3, v: 5 },
    { dias: 90, v: 7 },
    { dias: 61, v: 1 },
  ]);
  expect(L.map((x) => [x.n, x.v])).toEqual([
    [1, 5],
    [0, 0],
    [0, 0],
    [2, 8],
  ]);
});

it("repone primero lo que se acaba antes y separa lo que no se vende", () => {
  const r = reposicion([
    { id: "a", disp: 9, vend: 3 },
    { id: "b", disp: 1, vend: 6 },
    { id: "c", disp: 4, vend: 0 },
    { id: "d", disp: 0, vend: 0 },
    { id: "e", disp: 0, vend: 1 },
  ]);
  expect(r.mueven.map((x) => [x.id, x.meses, x.urge])).toEqual([
    ["e", 0, true],
    ["b", 0.5, true],
    ["a", 9, false],
  ]);
  expect(r.quietos.map((x) => x.id)).toEqual(["c"]);
});

it("lo que movió el resultado suma la diferencia entre periodos", () => {
  const X = { ing: { Alquiler: 100 }, fijo: { Local: 30 }, var: { Taller: 5 } };
  const P = { ing: { Alquiler: 80, Otros: 10 }, fijo: { Local: 20 }, var: {} };
  const L = queMovio(X, P);
  expect(L[0]).toMatchObject({ k: "Alquiler", d: 20 });
  expect(L.reduce((s, x) => s + x.d, 0)).toBe(65 - 70);
});

describe("flota", () => {
  const hoy = "2026-06-17";
  const r = (placa, estado, fRec, fDev) => ({ placa, estado, fRec, fDev });
  it("cada moto cuenta una vez y manda quién la tiene", () => {
    const motos = [
      ["A", "Disponible"],
      ["B", "Disponible"],
      ["C", "En taller"],
      ["D", "Vendida"],
      ["E", "Fuera de servicio"],
    ].map(([placa, estado]) => ({ placa, estado }));
    expect(
      estadoFlota(
        motos,
        [r("A", "Entregada", "2026-06-10", "2026-06-15")],
        hoy,
      ),
    ).toEqual({
      total: 4,
      cliente: 1,
      libres: 1,
      taller: 1,
      otras: 1,
      alquilables: 2,
    });
  });
  it("cuenta motos distintas y libera el día que regresan", () => {
    const R = [
      r("A", "Entregada", "2026-06-10", "2026-06-15"), // atrasada: hoy sigue afuera
      r("B", "Confirmada", "2026-06-18", "2026-06-20"),
      r("B", "Confirmada", "2026-06-20", "2026-06-21"),
      r("C", "Cancelada", "2026-06-17", "2026-06-30"),
      r("D", "Confirmada", "2026-06-10", "2026-06-12"), // nunca se recogió
      r("E", "Confirmada", "2026-06-19", "2026-06-19"),
    ];
    const dias = [17, 18, 19, 20, 21].map((d) => `2026-06-${d}`);
    expect(ocupacion(R, dias, hoy)).toEqual([1, 1, 2, 1, 0]);
  });
});
