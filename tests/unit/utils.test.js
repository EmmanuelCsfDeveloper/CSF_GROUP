import { expect, test } from "vitest";
import {
  addD,
  diffD,
  esc,
  money,
  norm,
  num,
  pd,
  plateN,
  r2,
} from "../../src/core/utils.js";

test("num interpreta el formato colombiano", () => {
  expect(num("$ 1.234.567")).toBe(1234567);
  expect(num("1.234,5")).toBe(1234.5);
  expect(num("-2.000")).toBe(-2000);
  expect(num(12.5)).toBe(12.5);
  for (const vacio of ["", null, undefined, "abc"]) expect(num(vacio)).toBe(0);
});

test("r2 y money redondean a centavos", () => {
  expect(r2(1.005)).toBe(1.01);
  expect(money(-1500000)).toBe("-$1.500.000");
  expect(money(0.5)).toBe("$0,50");
});

test("las fechas cruzan meses y años bisiestos", () => {
  expect(addD("2028-02-28", 1)).toBe("2028-02-29");
  expect(addD("2026-12-31", 1)).toBe("2027-01-01");
  expect(diffD("2026-01-01", "2027-01-01")).toBe(365);
  expect(pd("no es fecha")).toBeNull();
});

test("esc neutraliza HTML en datos escritos por usuarios", () => {
  expect(esc(`<img onerror="x('1')">&`)).toBe(
    "&lt;img onerror=&quot;x(&#39;1&#39;)&quot;&gt;&amp;",
  );
});

test("placas y búsquedas se normalizan", () => {
  expect(plateN(" abc-12 d")).toBe("ABC12D");
  expect(norm("Medellín Ñandú")).toBe("medellin nandu");
});
