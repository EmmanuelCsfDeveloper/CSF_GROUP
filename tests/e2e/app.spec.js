import { expect, test } from "@playwright/test";
import { mockSupabase, SUPER } from "../support/mock-supabase.js";

const RUTAS =
  "inicio alertas tareas clientes contratos reservas depositos motos control taller multas danos inventario compraventa revcore software gastos ingresos caja pagos prestamos inversiones compras inasistencias reportes repmotos usuarios config importar".split(
    " ",
  );

let errores;
test.beforeEach(async ({ page }) => {
  errores = [];
  /* La ventana de alertas del día aparece sola y taparía los botones a mitad de la prueba */
  await page.addInitScript(() =>
    sessionStorage.setItem("csf_noon_super@example.test_2026-06-16", "1"),
  );
  page.on("pageerror", (e) => errores.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource/.test(m.text()))
      errores.push(m.text());
  });
});
test.afterEach(() => expect(errores).toEqual([]));

for (const ruta of RUTAS)
  test(`la pantalla ${ruta} carga sin errores`, async ({ page }) => {
    await mockSupabase(page);
    await page.goto(`/#${ruta}`);
    await expect(page.locator(`#nav a[data-r="${ruta}"]`)).toHaveClass(/on/);
    await expect(page.locator("#view .spin")).toHaveCount(0);
    await expect(page.locator("#view")).not.toBeEmpty();
    await expect(page.locator("#view")).not.toContainText(
      /is not (defined|a function)|Cannot (read|access)|undefined/,
    );
  });

test("el menú cubre exactamente las rutas probadas", async ({ page }) => {
  await mockSupabase(page);
  await page.goto("/");
  await expect(page.locator("#nav a")).toHaveCount(RUTAS.length);
});

test("ingreso: rechaza una clave incorrecta y entra con la correcta", async ({
  page,
}) => {
  await mockSupabase(page, { signedIn: false });
  await page.goto("/");
  await page.fill("#lgE", "super@example.test");
  await page.fill("#lgPw", "incorrecta");
  await page.click("#lgB");
  await expect(page.locator("#lgErr")).toHaveText(
    "Correo o contraseña incorrectos",
  );
  await page.fill("#lgPw", "correcta");
  await page.click("#lgB");
  await expect(page.locator("#meNm")).toContainText("Usuaria");
  await page.click("#logout");
  await expect(page.locator("#login")).toBeVisible();
});

test("un rol limitado solo ve lo que tiene permitido", async ({ page }) => {
  const me = {
    ...SUPER,
    role: "mechanic",
    loc: "MED",
    perms: {},
    mods: { taller: 2 },
  };
  await mockSupabase(page, { me });
  await page.goto("/#reportes");
  await expect(page.locator('#nav a[data-r="taller"]')).toBeVisible();
  await expect(page.locator('#nav a[data-r="reportes"]')).toHaveCount(0);
  await expect(page).toHaveURL(/#inicio$/);
});

test("cambia de idioma y conserva la pantalla", async ({ page }) => {
  await mockSupabase(page);
  await page.goto("/#reservas");
  await expect(page.locator("#crumb")).toHaveText("Reservas");
  await page.click('#top [data-l="en"]');
  await expect(page.locator("#crumb")).toHaveText("Bookings");
});

test("motos: el botón de ingresos históricos abre su ventana", async ({
  page,
}) => {
  await mockSupabase(page);
  await page.goto("/#motos");
  await page.click("[data-hist-import]");
  await expect(page.locator(".ov")).toContainText("ingresos históricos");
});

test("imprimir abre una ventana con los estilos de la aplicación", async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    window.print = () => {};
  });
  await mockSupabase(page);
  await page.goto("/#inasistencias");
  const popup = page.waitForEvent("popup");
  await page.click("[data-print]");
  const w = await popup;
  await expect
    .poll(() =>
      w.evaluate(() =>
        [...document.querySelectorAll("style")]
          .map((s) => s.textContent)
          .join("")
          .includes(".kpi"),
      ),
    )
    .toBe(true);
  expect(
    await w.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--red"),
    ),
  ).not.toBe("");
});

test("avisa cuando se publica una versión nueva", async ({ page }) => {
  await mockSupabase(page);
  await page.addInitScript(() => {
    const real = window.setInterval;
    window.setInterval = (fn, ms, ...a) =>
      real(fn, ms === 180000 ? 300 : ms, ...a);
  });
  await page.route("**/index.html?v=*", async (route) => {
    const r = await route.fetch();
    const body = (await r.text()).replace(
      /APP_VERSION='[^']+'/,
      "APP_VERSION='9999.01.01-0000'",
    );
    await route.fulfill({ response: r, body });
  });
  await page.goto("/");
  await expect(page.locator("[data-newver]")).toContainText("nueva versión");
});
