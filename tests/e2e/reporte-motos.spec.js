import { expect, test } from "@playwright/test";
import { mockSupabase } from "../support/mock-supabase.js";

let errores;
test.beforeEach(async ({ page }) => {
  errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.addInitScript(() =>
    sessionStorage.setItem("csf_noon_super@example.test_2026-06-16", "1"),
  );
  await mockSupabase(page);
  await page.goto("/#repmotos");
  await expect(page.locator(".rm-t")).toBeVisible();
});
test.afterEach(() => expect(errores).toEqual([]));

const filas = (page) => page.locator(".rm-t tbody tr");
const kpi = (page, k) => page.locator(`[data-rmk="${k}"]`);

test("los indicadores filtran la lista y se pueden quitar", async ({
  page,
}) => {
  const todas = await filas(page).count();
  const n = +(await kpi(page, "alq").locator(".v").textContent());
  expect(n).toBeGreaterThan(0);
  await kpi(page, "alq").click();
  await expect(kpi(page, "alq")).toHaveAttribute("aria-pressed", "true");
  expect(await filas(page).count()).toBeLessThan(todas);
  await page.locator('[data-rmx="kf"]').click();
  await expect(filas(page)).toHaveCount(todas);
  await expect(kpi(page, "alq")).toHaveAttribute("aria-pressed", "false");
});

test("buscar no pierde el foco ni mueve el resto de la pantalla", async ({
  page,
}) => {
  const placa = await filas(page).first().locator(".plate").textContent();
  await page.locator("[data-rmq]").pressSequentially(placa, { delay: 60 });
  await expect(filas(page)).toHaveCount(1);
  await expect(page.locator("[data-rmq]")).toBeFocused();
  await page.fill("[data-rmq]", "no existe");
  await expect(page.locator("#view")).toContainText("Ninguna moto coincide");
});

test("los encabezados ordenan en los dos sentidos", async ({ page }) => {
  const placas = () => page.locator(".rm-t tbody .plate").allTextContents();
  const col = page.locator('[data-rmth="placa"]');
  await col.click();
  const az = await placas();
  expect(az).toEqual([...az].sort());
  await expect(col).toBeFocused();
  await col.click();
  expect(await placas()).toEqual(az.reverse());
});

test("de un modelo a sus motos y de una moto a su hoja de vida", async ({
  page,
}) => {
  await page.click('[data-rmvi="mod"]');
  const fila = filas(page).first();
  const n = +(await fila.locator("td").nth(1).textContent());
  await fila.locator("button").click();
  await expect(filas(page)).toHaveCount(n);
  await filas(page).first().locator(".rm-pl").click();
  await expect(page.locator(".drawer")).toBeVisible();
});

test("un tipo de ingreso lleva a sus ventas", async ({ page }) => {
  await page.locator("[data-rmt]").first().click();
  await expect(page.locator('[data-rmvi="ing"]')).toHaveClass(/on/);
  await filas(page).first().locator("[data-rmv]").last().click();
  await expect(page.locator(".ov")).toContainText("Ventas de");
});

test("elegir un mes en la gráfica cambia el periodo", async ({ page }) => {
  await page.click('[data-rmg="ing"]');
  await page.click('[data-rmes="2026-05"]');
  await expect(page.locator(".rm-per")).toContainText(
    "01/05/2026 – 31/05/2026",
  );
  await expect(page.locator(".rm-per")).toContainText(
    "01/04/2026 – 30/04/2026",
  );
  await expect(page.locator("[data-rmym]")).toHaveValue("2026-05");
});

test("el CSV sale con la vista elegida", async ({ page }) => {
  for (const [vista, nombre] of [
    ["uso", /^reporte_motos_/],
    ["mod", /^reporte_modelos_/],
  ]) {
    await page.click(`[data-rmvi="${vista}"]`);
    const d = page.waitForEvent("download");
    await page.click("[data-rmcsv]");
    expect((await d).suggestedFilename()).toMatch(nombre);
  }
});

test("en celular cada moto es una tarjeta, sin desplazar a lo ancho", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const v of ["uso", "ing", "mod"]) {
    await page.click(`[data-rmvi="${v}"]`);
    for (const s of ["#view", ".tbl-wrap"])
      expect(
        await page.locator(s).evaluate((x) => x.scrollWidth - x.clientWidth),
      ).toBeLessThanOrEqual(0);
  }
});
