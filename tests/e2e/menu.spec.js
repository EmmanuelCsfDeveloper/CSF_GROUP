import { expect, test } from "@playwright/test";
import { mockSupabase, SUPER } from "../support/mock-supabase.js";

let errores;
test.beforeEach(async ({ page }) => {
  errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.addInitScript(() =>
    sessionStorage.setItem("csf_noon_super@example.test_2026-06-16", "1"),
  );
});
test.afterEach(() => expect(errores).toEqual([]));

const abrir = async (page, opciones) => {
  await mockSupabase(page, opciones);
  await page.goto("/#motos");
  await expect(page.locator("#nav a.on")).toBeVisible();
};
const boton = (page, name) =>
  page.locator("#side").getByRole("button", { name, exact: true });
const organizar = (page) => boton(page, "Organizar menú").click();
const secciones = (page) =>
  page.$$eval("#nav [data-r],#nav [data-sec]", (x) =>
    x.map((e) => e.dataset.r || e.dataset.sec),
  );
const apartados = (page) => page.locator("#nav .grp").allTextContents();
const antes = async (page, a, b) => {
  const s = await secciones(page);
  return s.indexOf(a) + 1 === s.indexOf(b);
};

/* Arrastra desde el agarre hasta el borde superior del destino. */
async function arrastrar(page, de, a) {
  await page.locator(de).scrollIntoViewIfNeeded();
  const o = await page.locator(`${de} .agarre`).boundingBox();
  await page.mouse.move(o.x + 8, o.y + 12);
  await page.mouse.down();
  await page.mouse.move(o.x + 8, o.y + 22, { steps: 2 });
  await expect(page.locator(".nav-linea")).toBeVisible();
  const d = await page.locator(a).boundingBox();
  await page.mouse.move(d.x + 20, d.y + 4, { steps: 4 });
}

test("arrastra una sección a otro apartado y el orden se conserva", async ({
  page,
}) => {
  await abrir(page);
  await organizar(page);
  await expect(page.locator("#nav a")).toHaveCount(0);
  await arrastrar(page, '[data-sec="tareas"]', '[data-sec="reservas"]');
  await page.mouse.up();
  expect(await antes(page, "tareas", "reservas")).toBe(true);
  await expect(page.locator("#navAviso")).toContainText("Operación");
  await boton(page, "Listo").click();
  await expect(page.locator("#nav a.on")).toHaveAttribute("data-r", "motos");
  await page.reload();
  await expect(page.locator("#nav a.on")).toBeVisible();
  expect(await antes(page, "tareas", "reservas")).toBe(true);
  await page.click('#nav a[data-r="tareas"]');
  await expect(page).toHaveURL(/#tareas$/);
});

test("arrastra un apartado completo; Escape cancela el arrastre", async ({
  page,
}) => {
  await abrir(page);
  await organizar(page);
  const original = await secciones(page);
  await arrastrar(page, '[data-ap="1"] > .grp', '[data-ap="0"] > .grp');
  await page.keyboard.press("Escape");
  await expect(page.locator(".nav-linea")).toHaveCount(0);
  await page.mouse.up();
  await expect(boton(page, "Listo")).toBeVisible();
  expect(await secciones(page)).toEqual(original);

  await arrastrar(page, '[data-ap="1"] > .grp', '[data-ap="0"] > .grp');
  await page.mouse.up();
  await page.keyboard.press("Escape");
  await expect(boton(page, "Organizar menú")).toBeFocused();
  expect((await apartados(page)).slice(0, 2)).toEqual(["Operación", "General"]);
  expect((await secciones(page)).slice().sort()).toEqual(original.sort());
});

test("las flechas funcionan con teclado y restablecer devuelve el original", async ({
  page,
}) => {
  await abrir(page);
  const original = await secciones(page);
  await organizar(page);
  await expect(boton(page, "Restablecer")).toBeDisabled();
  await boton(page, "Bajar Inicio").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(boton(page, "Bajar Inicio")).toBeFocused();
  expect((await secciones(page)).indexOf("inicio")).toBe(2);
  await boton(page, "Bajar General").click();
  expect((await apartados(page))[0]).toBe("Operación");
  await boton(page, "Restablecer").click();
  await page.locator(".ov [data-y]").click();
  expect(await secciones(page)).toEqual(original);
  await boton(page, "Listo").click();
  expect((await apartados(page))[0]).toBe("General");
});

test("un apartado vacío se oculta y se puede volver a llenar", async ({
  page,
}) => {
  const me = { ...SUPER, role: "mechanic", loc: "MED", perms: {} };
  await abrir(page, { me: { ...me, mods: { taller: 2, motos: 2 } } });
  const original = await apartados(page);
  await organizar(page);
  const ultimo = page.locator("#nav [data-ap]").last();
  for (let n = await ultimo.locator(".mi").count(); n; n--)
    await ultimo.locator('.mi [data-paso="-1"]').first().click();
  await expect(ultimo.locator(".vacio")).toBeVisible();
  await boton(page, "Listo").click();
  expect(await apartados(page)).toEqual(original.slice(0, -1));
  await organizar(page);
  await expect(page.locator("#nav .vacio")).toBeVisible();
  await expect(page.locator('#nav [data-sec="reportes"]')).toHaveCount(0);
});

test.describe("en el celular", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
  test("se organiza con el dedo y al tocar fuera termina", async ({ page }) => {
    await abrirMovil(page);
    const cdp = await page.context().newCDPSession(page);
    const toque = (type, x, y) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y }],
      });
    const o = await page.locator('[data-sec="tareas"] .agarre').boundingBox();
    const d = await page.locator('[data-sec="inicio"]').boundingBox();
    await toque("touchStart", o.x + 10, o.y + 14);
    for (const y of [o.y, d.y + 20, d.y + 5]) await toque("touchMove", 60, y);
    await toque("touchEnd");
    await expect.poll(async () => (await secciones(page))[0]).toBe("tareas");
    await page.touchscreen.tap(375, 400);
    await expect(page.locator("body")).not.toHaveClass(/nav-open/);
    await expect(page.locator("#nav a").first()).toHaveAttribute(
      "data-r",
      "tareas",
    );
  });
  const abrirMovil = async (page) => {
    await mockSupabase(page);
    await page.goto("/#motos");
    await expect(page.locator("#nav a.on")).toBeAttached();
    await page.click("#ham");
    await organizar(page);
    await page.waitForTimeout(300);
  };
});
