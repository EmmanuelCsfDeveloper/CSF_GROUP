import { expect, test } from "@playwright/test";
import { mockSupabase } from "../support/mock-supabase.js";

/* El ingreso se pinta desde index.html y la aplicación llega después (src/main.js). */
const APP = "**/assets/bootstrap-*.js";
const TEXTOS = ["#lgTag", "#lgH", "#lgP", "#lgEL", "#lgPL", "#lgB", "#lgHelp"];
const leer = (page) =>
  page.evaluate(
    (ids) =>
      ids.map((s) =>
        document.querySelector(s).textContent.replace(/\s+/g, " ").trim(),
      ),
    TEXTOS,
  );
const ingresar = async (page) => {
  await page.fill("#lgE", "super@example.test");
  await page.fill("#lgPw", "correcta");
  await page.click("#lgB");
};

test("ingresar antes de que llegue la aplicación espera y entra", async ({
  page,
}) => {
  await mockSupabase(page, { signedIn: false });
  let soltar;
  const espera = new Promise((r) => (soltar = r));
  await page.route(APP, async (r) => {
    await espera;
    await r.continue();
  });
  await page.goto("/");
  await ingresar(page);
  await expect(page.locator("#lgB")).toBeDisabled();
  soltar();
  await expect(page.locator("#meNm")).toContainText("Usuaria");
});

test("si la aplicación no carga lo dice, conserva lo escrito y se puede reintentar", async ({
  page,
}) => {
  await mockSupabase(page, { signedIn: false });
  await page.route("**/vendor/*.js", (r) => r.abort());
  await page.goto("/");
  await ingresar(page);
  await expect(page.locator("#lgErr")).toContainText("no pudo cargar");
  await expect(page.locator("#lgPw")).toHaveValue("correcta");
  await page.unroute("**/vendor/*.js");
  await page.click("#lgB");
  await expect(page.locator("#meNm")).toContainText("Usuaria");
});

test("los textos de index.html son los mismos que pone la aplicación", async ({
  page,
}) => {
  await mockSupabase(page, { signedIn: false });
  await page.route(APP, (r) => r.abort());
  await page.goto("/");
  const estaticos = await leer(page);
  await page.click('#login [data-l="en"]');
  await expect(page.locator("#lgH")).toHaveText("Sign in");
  await page.click('#login [data-l="es"]');
  expect(await leer(page)).toEqual(estaticos);
});

test("con sesión guardada el ingreso no alcanza a verse", async ({ page }) => {
  await mockSupabase(page);
  await page.route(APP, (r) => r.abort());
  await page.goto("/");
  await expect(page.locator("#login")).toBeHidden();
  await expect(page.locator("#arranque")).toBeVisible();
});

test("con sesión guardada el marco se ve mientras llega la aplicación", async ({
  page,
}) => {
  await mockSupabase(page);
  let soltar;
  const espera = new Promise((r) => (soltar = r));
  await page.route(APP, async (r) => {
    await espera;
    await r.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  await expect(page.locator("#top")).toBeVisible();
  await expect(page.locator("#view .spin")).toBeVisible();
  await expect(page.locator("#login")).toBeHidden();
  soltar();
  await expect(page.locator("#meNm")).toContainText("Usuaria");
});

test("los datos adelantados se piden una sola vez y no pasan al siguiente usuario", async ({
  page,
}) => {
  await mockSupabase(page);
  let staff = 0;
  let conAcceso = false;
  await page.route("**/rpc/staff_basic*", (r) => {
    if (r.request().method() === "POST") staff++;
    return r.fallback();
  });
  await page.route("**/rpc/whoami*", (r) =>
    conAcceso || r.request().method() !== "POST"
      ? r.fallback()
      : r.fulfill({
          headers: { "access-control-allow-origin": "*" },
          contentType: "application/json",
          body: "null",
        }),
  );
  await page.goto("/#config");
  await expect(page.locator("#lgErr")).toContainText("no tiene acceso activo");
  expect(staff).toBe(1);
  conAcceso = true;
  await ingresar(page);
  await expect(page.locator("#meNm")).toContainText("Usuaria");
  expect(staff).toBe(2);
});

test("una página ya abierta conserva sus pantallas aunque se publique otra versión", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/#usuarios");
  await expect(page.locator("#meNm")).toContainText("Usuaria");
  await page.waitForTimeout(3000); /* se traen en segundo plano */
  await page.route("**/assets/*.js", (r) => r.fulfill({ status: 404 }));
  for (const [ruta, titulo] of [
    ["reservas", "Reservas"],
    ["reportes", "Reportes financieros"],
    ["revcore", "Revcore"],
  ]) {
    await page.evaluate((h) => (location.hash = h), "#" + ruta);
    await expect(page.locator("#crumb")).toHaveText(titulo);
    await expect(page.locator("#view .spin")).toHaveCount(0);
    await expect(page.locator("#view .notice.red")).toHaveCount(0);
    await expect(page.locator("#view")).not.toBeEmpty();
  }
});
