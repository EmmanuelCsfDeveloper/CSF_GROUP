import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  agrupar,
  filtrar,
  frenteDe,
  tramoDe,
} from "../../src/features/alertas/agrupar.js";
import { cycleKey, filas } from "../../src/features/alertas/piezas.js";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 5, 16, 10));
});
afterEach(() => vi.useRealTimers());

const A = (key, due, mas) => ({ key, due, sev: "med", icon: "x", ...mas });
const lista = [
  A("prestamos:1:1", "2026-04-01", {
    tipo: "Cuota",
    quien: "Ana",
    valor: 100,
    sev: "high",
  }),
  A("danos:2:1", "2026-06-10", { tipo: "Daño", quien: "Ana", valor: 50 }),
  A("soat:AAA11A:x", "2026-06-20", { tipo: "SOAT", placa: "AAA11A" }),
  A("task:9:x", "2026-06-16", { tipo: "Tarea", quien: "Llamar", sev: "low" }),
];
const claves = (L) => L.map((a) => a.key.split(":")[0]);

describe("alertas", () => {
  it("reparte por tramos sin huecos entre uno y otro", () => {
    expect([-31, -30, -8, -7, -1, 0, 1].map(tramoDe)).toEqual([
      "mas30",
      "a30",
      "a30",
      "a7",
      "a7",
      "hoy",
      "prox",
    ]);
  });
  it("cada tipo tiene su frente de trabajo", () => {
    expect(lista.map(frenteDe)).toEqual(["cobro", "cobro", "papel", "tarea"]);
  });
  it("combina filtros y busca sin tildes", () => {
    expect(claves(filtrar(lista, { c: "cobro" }))).toEqual([
      "prestamos",
      "danos",
    ]);
    expect(claves(filtrar(lista, { c: "cobro", b: "a7" }))).toEqual(["danos"]);
    expect(claves(filtrar(lista, { c: "cobro", b: "a7" }, "b"))).toHaveLength(
      2,
    );
    expect(claves(filtrar(lista, { q: "dano" }))).toEqual(["danos"]);
    expect(claves(filtrar(lista, { q: "aaa11" }))).toEqual(["soat"]);
  });
  it("por persona: primero quien tiene varias, y al final las sueltas", () => {
    const G = agrupar(lista, "quien");
    expect(G.map((g) => [g.k, g.items.length, g.valor])).toEqual([
      ["Ana", 2, 150],
      ["", 2, 0],
    ]);
    expect(G[1].confirmables).toBe(1);
  });
  it("por asunto: lo urgente y lo más viejo primero", () => {
    expect(agrupar(lista, "asunto").map((g) => g.k)).toEqual([
      "Cuota",
      "Daño",
      "SOAT",
      "Tarea",
    ]);
  });
  it("la confirmación vale hasta el siguiente mediodía", () => {
    expect(cycleKey()).toBe("2026-06-15");
    vi.setSystemTime(new Date(2026, 5, 16, 12));
    expect(cycleKey()).toBe("2026-06-16");
  });
  it("no deja pasar HTML de los datos y solo pide confirmar lo que corresponde", () => {
    const h = filas(
      [A("danos:3:1", "2026-06-10", { tipo: "D", quien: "<img src=x>" })],
      {},
    );
    expect(h).not.toContain("<img");
    expect(h).toContain("data-ack");
    expect(filas([lista[3]])).not.toContain("data-ack");
  });
});
