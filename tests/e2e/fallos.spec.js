import { expect, test } from "@playwright/test";
import { mockSupabase } from "../support/mock-supabase.js";

/* Cada prueba provoca un fallo real y comprueba que la aplicación lo avisa sin perder datos. */
let errores;
test.beforeEach(async ({ page }) => {
  errores = [];
  /* La ventana de alertas del día aparece sola y taparía los botones a mitad de la prueba */
  await page.addInitScript(() =>
    sessionStorage.setItem("csf_noon_super@example.test_2026-06-16", "1"),
  );
  page.on("pageerror", (e) => errores.push(e.message));
});
test.afterEach(() => expect(errores).toEqual([]));

const modulo = (m) => new RegExp(`/rest/v1/records\\?.*module=eq\\.${m}(&|$)`);
const lista = (page) => expect(page.locator("#view .spin")).toHaveCount(0);

test("una sección que no carga lo dice y permite reintentar", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.route(modulo("inasistencias"), (r) => r.abort());
  await page.goto("/#inasistencias");
  const aviso = page.locator("[data-carga-err]");
  await expect(aviso).toBeVisible({ timeout: 15000 });
  await page.unroute(modulo("inasistencias"));
  await aviso.locator("button").click();
  await expect(aviso).toHaveCount(0);
  await expect(page.locator("#view")).not.toBeEmpty();
});

test("una sección lenta no se pinta encima de la siguiente", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/#usuarios");
  await lista(page);
  let soltar;
  const espera = new Promise((r) => (soltar = r));
  await page.route(modulo("compras"), async (r) => {
    await espera;
    await r.fallback();
  });
  await page.evaluate(() => (location.hash = "#compras"));
  await expect(page.locator("#crumb")).toHaveText("Pedidos de motos");
  await page.evaluate(() => (location.hash = "#usuarios"));
  await expect(page.locator("#view tr[data-e]").first()).toBeVisible();
  const fin = page.waitForResponse(modulo("compras"));
  soltar();
  await fin;
  await page.waitForTimeout(300);
  await expect(page.locator("#view tr[data-e]").first()).toBeVisible();
});

test("sin conexión, cerrar sesión sí la cierra en este equipo", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/");
  await expect(page.locator("#meNm")).toContainText("Usuaria");
  await page.route("**/auth/v1/logout*", (r) => r.abort());
  await page.click("#logout");
  await expect(page.locator("#login")).toBeVisible();
  await page.reload();
  await expect(page.locator("#login")).toBeVisible();
});

test("no abre la edición si no pudo leer los datos privados", async ({
  page,
}) => {
  const { writes } = await mockSupabase(page);
  await page.goto("/#motos");
  await lista(page);
  await page.locator("#view [data-id]").first().click();
  await expect(page.locator(".drawer [data-edit]")).toBeVisible();
  await page.route(modulo("motos_priv"), (r) =>
    r.fulfill({
      status: 500,
      headers: { "access-control-allow-origin": "*" },
      contentType: "application/json",
      body: '{"message":"fallo simulado"}',
    }),
  );
  await page.locator(".drawer [data-edit]").click();
  await expect(page.locator(".toast.err")).toContainText("fallo simulado");
  await expect(page.locator(".ov [data-save]")).toHaveCount(0);
  expect(writes.filter(([, t]) => t === "records")).toEqual([]);
  errores = []; /* el rechazo provocado también llega aquí */
});

test("Escape cancela una confirmación y el botón sigue sirviendo", async ({
  page,
}) => {
  const { writes } = await mockSupabase(page);
  await page.goto("/#motos");
  await lista(page);
  await page.locator("#view tr[data-id]").first().click();
  const borrar = page.locator(".drawer [data-del]").first();
  await borrar.click();
  await expect(page.locator(".ov [data-y]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".ov")).toHaveCount(0);
  await borrar.click();
  await expect(page.locator(".ov [data-y]")).toBeVisible();
  expect(writes.filter(([m]) => m === "DELETE")).toEqual([]);
});

test("si falta un archivo de la aplicación no queda la pantalla en blanco", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.route("**/vendor/*.js", (r) => r.abort());
  await page.goto("/");
  await expect(page.locator("#arranque")).toBeVisible();
  errores = [];
});
