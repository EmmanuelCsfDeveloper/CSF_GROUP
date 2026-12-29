import { expect, test } from "@playwright/test";
import { mockSupabase } from "../support/mock-supabase.js";

/* Reloj fijo: 17 de junio de 2026 */
let db, errores;
test.beforeEach(async ({ page }) => {
  errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.addInitScript(() =>
    sessionStorage.setItem("csf_noon_super@example.test_2026-06-16", "1"),
  );
  ({ db } = await mockSupabase(page));
});
test.afterEach(() => expect(errores).toEqual([]));

const copiar = (module, id, data, mas = {}) => {
  const base = db.records.find((r) => r.module === module) || db.records[0];
  db.records.push({
    ...base,
    id,
    module,
    data: { ...(base.module === module ? base.data : {}), ...data },
    ...mas,
  });
};

test("Ingresos: tocar un mes lo abre y la gráfica sigue el filtro", async ({
  page,
}) => {
  copiar("ingresos", "ing-abr", { fecha: "2026-04-10", concepto: "Lavada" });
  await page.goto("/#ingresos");
  const mes = (m) => page.locator(`[data-gmes="${m}"]`);
  await expect(mes("2026-06")).toHaveAttribute("aria-current", "true");
  await expect(mes("2026-06")).toHaveClass(/parcial/);
  await mes("2026-04").focus();
  await expect(mes("2026-04")).toHaveAttribute("aria-label", /abril 2026/);
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-ym]")).toHaveValue("2026-04");
  await expect(mes("2026-04")).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".tbl tbody tr")).toHaveCount(1);

  await page.locator('button[data-fcon="Lavada"]').click();
  await expect(page.locator('button[data-fcon="Lavada"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("[data-analisis]")).toContainText(
    "según el filtro",
  );
});

test("Ingresos: el análisis semanal abre el detalle de la semana", async ({
  page,
}) => {
  await page.goto("/#ingresos");
  await page.locator("[data-wk]").first().click();
  await expect(page.locator(".modal")).toContainText("Ingresos día por día");
  await expect(page.locator(".modal .gx-c")).toHaveCount(7);
  await page.locator("[data-wback]").click();
  await expect(page.locator(".modal")).toContainText("Semanas del mes");
});

test("Contratos: la antigüedad de la cartera filtra la tabla", async ({
  page,
}) => {
  copiar("contratos", "ct-viejo", {
    numero: "CSF-VIEJO",
    estado: "Cerrado",
    fSalida: "2026-03-10",
    fRetorno: "2026-03-13",
    fEntrada: "2026-03-13",
    pagos: [],
  });
  await page.goto("/#contratos");
  await page.click('[data-tab="rep"]');
  const filas = page.locator("tr[data-ct]");
  const todas = await filas.count();
  expect(todas).toBeGreaterThan(1);
  const tramo = page.locator('[data-redad="3"]');
  await tramo.click();
  await expect(filas).toHaveCount(1);
  await expect(filas).toContainText("CSF-VIEJO");
  await expect(tramo).toBeFocused();
  await tramo.click();
  await expect(filas).toHaveCount(todas);

  await page.locator('[data-rmes="2026-03"]').click();
  await expect(page.locator("[data-rym]")).toHaveValue("2026-03");
  await expect(page.locator('[data-rk="all"] .v')).toHaveText("1");
});

test("Compraventa: una pérdida baja del cero y la moto sin compra no se compara", async ({
  page,
}) => {
  const vender = (id, modelo, fecha, valor, compra) =>
    copiar("cventa", id, {
      placa: id,
      modelo,
      estado: "Vendida",
      venta: { fecha, valor, fin: { compra } },
    });
  vender("AAA01A", "Modelo A", "2026-05-10", 20e6, 15e6);
  vender("AAA02A", "Modelo B", "2026-04-10", 10e6, 14e6);
  vender("AAA03A", "Modelo C", "2026-03-10", 30e6, 0);
  await page.goto("/#compraventa");
  await page.click('#view [data-tab="sold"]');
  const rep = page.locator("[data-cvrep]");
  await expect(rep.locator(".gx i.neg")).toHaveCount(1);
  await expect(rep.locator(".gx-r")).toContainText("Modelo A");
  await expect(rep.locator(".gx-r")).toContainText("-$4.000.000");
  await expect(rep.locator(".gx-r")).not.toContainText("Modelo C");
  await expect(rep).toContainText("1 sin valor de compra registrado");
});

test("Revcore: dice qué reponer y abre el artículo", async ({ page }) => {
  for (let i = 0; i < 4; i++)
    copiar(
      "revcore",
      `u${i}`,
      {
        kind: "unit",
        serial: `S${i}`,
        loc: "MED",
        estado: i ? "Vendido" : "Disponible",
        ...(i ? { venta: { fecha: "2026-06-01", valor: 9e5 } } : {}),
      },
      { ref: "revcore-1" },
    );
  await page.goto("/#revcore");
  const art = page.locator('[data-art="revcore-1"]');
  await expect(art).toContainText(/alcanza para 1 mes(?!es)/);
  await art.click();
  await expect(page.locator(".drawer")).toContainText("Artículo 1");
});

test("Reportes: tendencia y qué movió el resultado", async ({ page }) => {
  copiar("ingresos", "ing-may", {
    fecha: "2026-05-10",
    precio: 100000,
    cantidad: 1,
    totalCobrado: 100000,
  });
  copiar("gastos", "gas-abr", { fecha: "2026-04-10", conIva: 900000 });
  await page.goto("/#reportes");
  const rep = page.locator("[data-frep]");
  await expect(rep).toContainText("Qué movió el resultado");
  await page.click('.tabs2 [data-tb="tend"]');
  await expect(rep.locator(".gx")).toHaveCount(2);
  await expect(rep.locator(".gx").first()).toContainText("Costos operativos");
  await expect(rep).toContainText("Meses en pérdida: 1 de 2");
});

for (const ruta of [
  "inicio",
  "gastos",
  "ingresos",
  "contratos",
  "revcore",
  "reportes",
])
  test(`las gráficas de ${ruta} caben en un celular`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      localStorage.setItem("csf_ing_analisis", "1");
      localStorage.setItem("csf_gas_analisis", "1");
    });
    await page.goto(`/#${ruta}`);
    if (ruta === "contratos") await page.click('[data-tab="rep"]');
    if (ruta === "reportes") await page.click('.tabs2 [data-tb="MED"]');
    await expect(page.locator(".gx").first()).toBeVisible();
    for (const g of await page.locator(".gx").all()) {
      const [a, b] = await g.evaluate((x) => [x.scrollWidth, x.clientWidth]);
      expect(a).toBeLessThanOrEqual(b + 1);
    }
  });

test("Inicio: flota, dinero y ocupación", async ({ page }) => {
  await page.goto("/#inicio");
  await expect(page.locator("[data-gflota]")).toContainText(
    "Cómo está la flota hoy",
  );
  const g = page.locator("[data-ginicio] .gx");
  await expect(g).toHaveCount(2);
  await expect(g.nth(0).locator(".gx-c")).toHaveCount(6);
  await expect(g.nth(1).locator(".gx-c")).toHaveCount(14);
});

test("Gastos: las gráficas filtran la lista y se pueden quitar", async ({
  page,
}) => {
  copiar("gastos", "gas-abr", {
    fecha: "2026-04-10",
    tipo: "Combustible",
    proveedor: "Estación",
  });
  await page.goto("/#gastos");
  const filas = page.locator(".tbl tbody tr[data-id]");
  await expect(filas.first()).toBeVisible();
  const todas = await filas.count();
  expect(todas).toBeGreaterThan(1);
  const tipo = page.locator('[data-gastipo="Repuestos"]');
  await tipo.click();
  await expect(tipo).toHaveAttribute("aria-pressed", "true");
  await expect(filas).toHaveCount(1);
  await tipo.click();
  await expect(filas).toHaveCount(todas);
  await page.locator('[data-gasmes="2026-04"]').click();
  await expect(page.locator("[data-pmonth]")).toHaveValue("2026-04");
  await expect(filas).toHaveCount(1);
  await page.locator("[data-gasan] > summary").click();
  await expect(page.locator("[data-gasan]")).not.toHaveAttribute("open");
  await page.reload();
  await expect(page.locator("[data-gasan]")).not.toHaveAttribute("open");
});
