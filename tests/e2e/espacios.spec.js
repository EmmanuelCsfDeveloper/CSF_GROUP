import { expect, test } from "@playwright/test";
import { mockSupabase } from "../support/mock-supabase.js";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("csf_noon_super@example.test_2026-06-16", "1"),
  );
  await mockSupabase(page);
});

const CELULAR = { width: 390, height: 844 };

test("en celular los KPI van de a dos por fila", async ({ page }) => {
  await page.setViewportSize(CELULAR);
  await page.goto("/#inicio");
  const kpi = page.locator("#view .kpi");
  await expect(kpi.first()).toBeVisible();
  const [a, b] = [
    await kpi.nth(0).boundingBox(),
    await kpi.nth(1).boundingBox(),
  ];
  expect(b.y).toBe(a.y);
  expect(b.x).toBeGreaterThan(a.x);
});

for (const ruta of ["reportes", "ingresos", "contratos", "pagos", "motos"])
  test(`${ruta}: no se desborda a lo ancho en celular`, async ({ page }) => {
    await page.setViewportSize(CELULAR);
    await page.goto(`/#${ruta}`);
    await expect(page.locator("#view .spin")).toHaveCount(0);
    await expect(page.locator("#view")).not.toBeEmpty();
    expect(
      await page
        .locator("#view")
        .evaluate((v) => v.scrollWidth - v.clientWidth),
    ).toBeLessThanOrEqual(0);
  });

test("la banda de título no aplasta el texto con poco ancho", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  for (const ruta of ["contratos", "pagos"]) {
    await page.goto(`/#${ruta}`);
    const banda = page.locator("#view .hero");
    await expect(banda).toBeVisible();
    expect((await banda.boundingBox()).height).toBeLessThan(130);
  }
});

test("ingresos: el análisis se pliega y se recuerda", async ({ page }) => {
  await page.goto("/#ingresos");
  const analisis = page.locator("[data-analisis]");
  await expect(analisis).toHaveAttribute("open");
  await analisis.locator("> summary").click();
  await expect(analisis).not.toHaveAttribute("open");
  await page.reload();
  await expect(analisis).toBeVisible();
  await expect(analisis).not.toHaveAttribute("open");
});
