import { describe, expect, it } from "vitest";
import {
  ESTADOS,
  estadoSede,
  filtrar,
  ordenar,
  unidades,
} from "../../src/features/inventario/filtros.js";

const cx = {
  locs: ["MED", "BOG"],
  stock: (p, l) => p.q[l] || 0,
  cost: { a: 10 },
};
const art = (id, MED, BOG, mas = {}) => ({
  id,
  desc: id,
  kind: "venta",
  price: 100,
  q: { MED, BOG },
  ...mas,
});
const ids = (L) => L.map((p) => p.id);

describe("estado de las existencias", () => {
  it("compara cada sede con su propio mínimo", () => {
    const p = art("a", 0, 50, { min: { MED: 5 } });
    expect(ESTADOS.low(p, cx)).toBe(true);
    expect(ESTADOS.out(p, cx)).toBe(false);
    expect(ESTADOS.low(p, { ...cx, locs: ["BOG"] })).toBe(false);
  });
  it("no marca agotada una sede que no maneja el artículo", () => {
    expect(estadoSede(art("a", 0, 0), "MED", cx)).toBe("nada");
    expect(
      estadoSede(art("a", 0, 0, { ubicacion: { MED: "A1" } }), "MED", cx),
    ).toBe("out");
    expect(estadoSede(art("a", 2, 0, { min: { MED: 2 } }), "MED", cx)).toBe(
      "low",
    );
  });
  it("un saldo negativo no resta unidades", () => {
    expect(unidades([art("a", 5, 0), art("b", -3, 0)], cx)).toBe(5);
  });
});

describe("filtros y orden", () => {
  const L = [
    art("a", 5, 0, { cat: "Frenos", app: ["Yamaha MT 03"] }),
    art("b", 0, 0, { cat: "Cascos", kind: "interno" }),
    art("c", 9, 1, { price: 0, ubicacion: { BOG: "Bodega 1" } }),
  ];
  it("combina varios tipos y busca sin tildes", () => {
    expect(ids(filtrar(L, { kind: "interno||venta" }, cx))).toHaveLength(3);
    expect(ids(filtrar(L, { kind: "interno" }, cx))).toEqual(["b"]);
    expect(ids(filtrar(L, { q: "YAMAHÁ" }, cx))).toEqual(["a"]);
    expect(ids(filtrar(L, { ub: "Bodega 1||Otra" }, cx))).toEqual(["c"]);
  });
  it("filtra por estado y permite contar sin él", () => {
    expect(ids(filtrar(L, { stk: "out" }, cx))).toEqual(["b"]);
    expect(ids(filtrar(L, { stk: "noprice" }, cx))).toEqual(["c"]);
    expect(ids(filtrar(L, { stk: "nocost" }, cx))).toEqual(["c"]);
    expect(filtrar(L, { stk: "out" }, cx, "stk")).toHaveLength(3);
  });
  it("ordena; sin categoría va al final", () => {
    expect(ids(ordenar(L, "cat", cx))).toEqual(["b", "a", "c"]);
    expect(ids(ordenar(L, "qd", cx))).toEqual(["c", "a", "b"]);
    expect(ids(ordenar(L, "ub", cx))).toEqual(["c", "a", "b"]);
  });
});
