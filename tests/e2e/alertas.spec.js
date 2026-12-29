import { expect, test } from "@playwright/test";
import { mockSupabase } from "../support/mock-supabase.js";

let errores;
test.beforeEach(({ page }) => {
  errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
});
test.afterEach(() => expect(errores).toEqual([]));

/* 12 cuotas de préstamo vencidas, dos de ellas de la misma persona. Hoy: 17/06/2026, 10:00. */
async function abrir(page, { n = 12, ruta = "alertas", callar = true } = {}) {
  if (callar)
    await page.addInitScript(() =>
      sessionStorage.setItem("csf_noon_super@example.test_2026-06-16", "1"),
    );
  const mock = await mockSupabase(page);
  const { db } = mock;
  const base = db.records.find((r) => r.module === "prestamos");
  db.records = db.records.filter(
    (r) =>
      !/^(prestamos|danos|motos|pagos|contratos|reservas|partes|multas|control|cventa|depositos|cajas|tareas|ack)$/.test(
        r.module,
      ),
  );
  for (let i = 0; i < n; i++)
    db.records.push({
      ...base,
      id: `p-${i}`,
      data: {
        responsable: i < 2 ? "Persona Repetida" : `Persona ${i}`,
        cel: "3001112233",
        total: 300000,
        cuotas: 1,
        valorCuota: 300000,
        periodicidad: "Mensual",
        fInicio: i < 4 ? "2026-03-01" : "2026-06-12",
        pagos: [],
      },
    });
  await page.goto(`/#${ruta}`);
  return mock;
}
const filas = (page) => page.locator("#view .al");
const total = (page) => page.locator("[data-aln] b");

test("al entrar directo muestra las pendientes, no 'todo al día'", async ({
  page,
}) => {
  await abrir(page);
  await expect(total(page)).toHaveText("12");
  await expect(page.locator("#view")).not.toContainText("Todo revisado");
  await expect(filas(page)).toHaveCount(5);
  await page.click("[data-alab]");
  await expect(filas(page)).toHaveCount(12);
});

test("sin alertas lo dice; si algo no cargó, no", async ({ page }) => {
  await abrir(page, { n: 0 });
  await expect(page.locator("#view")).toContainText("Todo revisado");
  await page.route(/records\?.*module=eq\.prestamos/, (r) =>
    r.request().method() === "OPTIONS"
      ? r.fallback()
      : r.fulfill({
          status: 500,
          headers: { "access-control-allow-origin": "*" },
          contentType: "application/json",
          body: '{"message":"falla"}',
        }),
  );
  await page.reload();
  await expect(page.locator("#view")).toContainText("pueden faltar alertas", {
    timeout: 15000,
  });
  await expect(page.locator("#view")).not.toContainText("Todo revisado");
});

test("la franja y la búsqueda filtran, y se pueden quitar", async ({
  page,
}) => {
  await abrir(page);
  await page.click('[data-alb="mas30"]');
  await expect(filas(page)).toHaveCount(4);
  await expect(page.locator('[data-alb="mas30"]')).toBeFocused();
  await page.fill("[data-alq]", "repetida");
  await expect(filas(page)).toHaveCount(2);
  await expect(page.locator("[data-alq]")).toBeFocused();
  await page.click("[data-allim]");
  await expect(page.locator("[data-alres]")).toContainText("12 alertas");
  await expect(page.locator("[data-alq]")).toHaveValue("");
});

test("agrupa por persona", async ({ page }) => {
  await abrir(page);
  await page.click('[data-almo="quien"]');
  const g = page.locator(".al-g");
  await expect(g).toHaveCount(2);
  await expect(g.first()).toContainText("Persona Repetida");
  await expect(g.first()).toContainText("$600.000");
});

test("confirmar una la pasa a recibidas; varias piden aprobación", async ({
  page,
}) => {
  const { db } = await abrir(page);
  await filas(page).first().locator("[data-ack]").click();
  await expect(total(page)).toHaveText("11");
  await expect(page.locator("#bellN")).toHaveText("11");
  await expect(filas(page).first().locator("[data-ack]")).toBeFocused();

  await page.click("[data-altodas]");
  await expect(page.locator(".ov")).toContainText("11 alertas");
  await page.locator(".ov [data-n]").click();
  await expect(total(page)).toHaveText("11");
  await page.click("[data-altodas]");
  await page.locator(".ov [data-y]").click();
  await expect(page.locator("#view")).toContainText("Todo revisado");
  expect(db.records.filter((r) => r.module === "ack")).toHaveLength(12);

  await page.click('[data-alver="rec"]');
  await expect(page.locator("[data-alres]")).toContainText("12 alertas");
  await expect(filas(page).first()).toContainText("✓");
});

test("abre el registro y ofrece WhatsApp", async ({ page }) => {
  await abrir(page);
  await expect(filas(page).first().locator(".wa")).toHaveAttribute(
    "href",
    /^https:\/\/wa\.me\/573001112233/,
  );
  await filas(page).first().locator("[data-go]").click();
  await expect(page.locator(".drawer")).toBeVisible();
});

test("la ventana del mediodía resume por asunto y lleva a la pantalla", async ({
  page,
}) => {
  await abrir(page, { ruta: "usuarios", callar: false });
  const v = page.locator(".ov");
  await expect(v.locator(".al-gr")).toHaveCount(1);
  await expect(v.locator(".al-gr")).toContainText("12 alertas");
  await v.locator('[data-alb="mas30"]').click();
  await expect(page).toHaveURL(/#alertas$/);
  await expect(filas(page)).toHaveCount(4);
});

test("Inicio pintado dos veces a la vez no repite paneles", async ({
  page,
}) => {
  await abrir(page, { ruta: "inicio" });
  await expect(filas(page)).toHaveCount(8);
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) window.dispatchEvent(new Event("hashchange"));
  });
  await page.waitForTimeout(800);
  await expect(page.getByText("Gestión del equipo")).toHaveCount(1);
});

test("en celular no se desborda", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  await expect(filas(page).first()).toBeVisible();
  expect(
    await page.locator("#view").evaluate((v) => v.scrollWidth - v.clientWidth),
  ).toBeLessThanOrEqual(0);
});
