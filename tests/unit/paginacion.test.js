import { describe, expect, it } from "vitest";
import { numerosPagina } from "../../src/ui/paginacion.js";

describe("numerosPagina", () => {
  it("muestra todas cuando son pocas", () => {
    expect(numerosPagina(1, 1)).toEqual([1]);
    expect(numerosPagina(2, 3)).toEqual([1, 2, 3]);
  });
  it("resume con puntos suspensivos (0) alrededor de la actual", () => {
    expect(numerosPagina(1, 20)).toEqual([1, 2, 0, 20]);
    expect(numerosPagina(10, 20)).toEqual([1, 0, 9, 10, 11, 0, 20]);
    expect(numerosPagina(20, 20)).toEqual([1, 0, 19, 20]);
  });
});
