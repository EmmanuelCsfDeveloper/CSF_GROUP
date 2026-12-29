import { describe, expect, it } from "vitest";
import {
  moverApartado,
  moverSeccion,
  ordenarMenu,
  pasoApartado,
  pasoSeccion,
} from "../../src/app/menu-orden.js";

const RUTAS = [
  { k: "a", g: 0 },
  { k: "b", g: 0 },
  { k: "c", g: 1 },
  { k: "oculta", g: -1 },
  { k: "d", g: 1 },
  { k: "e", g: 2 },
];
const texto = (m) => m.map((x) => x.g + ":" + x.k.join("")).join(" ");
const orden = (g) => texto(ordenarMenu(RUTAS, 3, g));

describe("ordenarMenu", () => {
  it("sin nada guardado, o con algo dañado, da el orden original", () => {
    for (const g of [null, undefined, "x", 5, {}, [], [null, {}, { g: 9 }]])
      expect(orden(g)).toBe("0:ab 1:cd 2:e");
  });
  it("respeta lo guardado", () => {
    expect(
      orden([
        { g: 2, k: ["e", "a"] },
        { g: 0, k: ["b"] },
        { g: 1, k: ["d", "c"] },
      ]),
    ).toBe("2:ea 0:b 1:dc");
  });
  it("ubica secciones y apartados nuevos junto a su vecino original", () => {
    expect(
      orden([
        { g: 1, k: ["c"] },
        { g: 0, k: ["b", "a"] },
      ]),
    ).toBe("1:cd 2:e 0:ba");
  });
  it("ignora secciones retiradas, ocultas o repetidas", () => {
    expect(
      orden([
        { g: 0, k: ["zz", "b", "b", "oculta", "a"] },
        { g: 0, k: ["c"] },
        { g: 1, k: ["a", "c", "d"] },
        { g: 2, k: "e" },
      ]),
    ).toBe("0:ba 1:cd 2:e");
  });
});

describe("mover", () => {
  const menu = ordenarMenu(RUTAS, 3);
  it("lleva una sección a otro lugar u otro apartado", () => {
    expect(texto(moverSeccion(menu, "b", 0, "a"))).toBe("0:ba 1:cd 2:e");
    expect(texto(moverSeccion(menu, "a", 1, "d"))).toBe("0:b 1:cad 2:e");
    expect(texto(moverSeccion(menu, "e", 0))).toBe("0:abe 1:cd 2:");
    expect(texto(moverSeccion(menu, "a", 0, "a"))).toBe("0:ab 1:cd 2:e");
  });
  it("lleva un apartado completo, también antes del primero (0)", () => {
    expect(texto(moverApartado(menu, 2, 0))).toBe("2:e 0:ab 1:cd");
    expect(texto(moverApartado(menu, 0))).toBe("1:cd 2:e 0:ab");
    expect(texto(moverApartado(menu, 1, 1))).toBe("0:ab 1:cd 2:e");
  });
  it("de a un paso: cruza al apartado vecino y se detiene en los extremos", () => {
    const dar = (m, c, d) => {
      const p = pasoSeccion(m, c, d);
      return p && texto(moverSeccion(m, c, p.g, p.antes));
    };
    expect(dar(menu, "a", 1)).toBe("0:ba 1:cd 2:e");
    expect(dar(menu, "b", 1)).toBe("0:a 1:bcd 2:e");
    expect(dar(menu, "c", -1)).toBe("0:abc 1:d 2:e");
    expect(dar(menu, "a", -1)).toBeNull();
    expect(dar(menu, "e", 1)).toBeNull();
    expect(pasoApartado(menu, 0, 1)).toEqual({ antes: 2 });
    expect(pasoApartado(menu, 1, 1)).toEqual({ antes: undefined });
    expect(pasoApartado(menu, 0, -1)).toBeNull();
  });
  it("salta lo que el usuario no ve sin cambiarle el lugar", () => {
    const visible = [
      { g: 0, k: ["a"] },
      { g: 2, k: ["e"] },
    ];
    const p = pasoSeccion(visible, "a", 1);
    expect(texto(moverSeccion(menu, "a", p.g, p.antes))).toBe("0:b 1:cd 2:ae");
  });
});
