import { expect, test } from "@playwright/test";
import { mockSupabase } from "../support/mock-supabase.js";

const FILAS = "#view table.tbl > tbody > tr:visible";
let errores;

test.beforeEach(async ({ page }) => {
  errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
  await page.addInitScript(() =>
    sessionStorage.setItem("csf_noon_super@example.test_2026-06-16", "1"),
  );
});
test.afterEach(() => expect(errores).toEqual([]));

/* Reemplaza los registros de un módulo por n copias del primero. */
async function abrir(page, ruta, modulo, n, cambios = () => ({})) {
  const mock = await mockSupabase(page);
  const { db } = mock;
  const base = db.records.find((r) => r.module === modulo);
  db.records = db.records
    .filter((r) => r.module !== modulo)
    .concat(
      Array.from({ length: n }, (_, i) => ({
        ...base,
        id: `${modulo}-x${i + 1}`,
        data: { ...base.data, ...cambios(i + 1) },
      })),
    );
  await page.goto(`/#${ruta}`);
  await expect(page.locator("#view .pag:visible").first()).toBeVisible();
  return mock;
}
const pag = (page) => page.locator("#view .pag:visible").first();

for (const [ruta, modulo, cambios] of [
  ["gastos", "gastos", (i) => ({ nfactura: `F-${i}` })],
  ["ingresos", "ingresos", (i) => ({ idVenta: `V-${i}` })],
  ["multas", "multas", (i) => ({ numero: `N-${i}` })],
  [
    "clientes",
    "clientes",
    (i) => ({ nombre: `Persona ${i}`, doc: `9000${i}` }),
  ],
  ["motos", "motos", (i) => ({ placa: `ZZZ${10 + i}A` })],
])
  test(`${ruta}: pagina y permite elegir cuántos registros ver`, async ({
    page,
  }) => {
    await abrir(page, ruta, modulo, 60, cambios);
    const filas = page.locator(FILAS);
    await expect(filas).toHaveCount(25);
    await expect(pag(page)).toContainText("1–25 de 60");
    const primera = await filas.first().textContent();

    await pag(page).getByRole("button", { name: "Página siguiente" }).click();
    await expect(pag(page)).toContainText("26–50 de 60");
    await expect(filas).toHaveCount(25);
    expect(await filas.first().textContent()).not.toBe(primera);
    await pag(page).getByRole("button", { name: "3", exact: true }).click();
    await expect(filas).toHaveCount(10);

    await pag(page).locator("select").selectOption("10");
    await expect(filas).toHaveCount(10);
    await expect(pag(page)).toContainText("51–60 de 60");

    /* La elección se recuerda al recargar */
    await page.reload();
    await expect(pag(page)).toContainText("1–10 de 60");
  });

test("al filtrar se vuelve a la primera página", async ({ page }) => {
  await abrir(page, "gastos", "gastos", 60, (i) => ({
    proveedor: i <= 40 ? "Alfa" : "Beta",
  }));
  await pag(page).getByRole("button", { name: "Página siguiente" }).click();
  await expect(pag(page)).toContainText("26–50 de 60");
  await page.fill("#view [data-q]", "Alfa");
  await expect(pag(page)).toContainText("1–25 de 40");
});

test("una lista automática conserva la página si solo se refresca", async ({
  page,
}) => {
  await abrir(page, "motos", "motos", 60, (i) => ({ placa: `ZZZ${10 + i}A` }));
  await pag(page).getByRole("button", { name: "Página siguiente" }).click();
  await page.locator(FILAS).first().click();
  await page.locator(".drawer .dh [data-x]").click();
  await expect(pag(page)).toContainText("26–50 de 60");
  await page.click('#nav a[data-r="usuarios"]');
  await expect(page.locator("#crumb")).toHaveText("Usuarios y permisos");
  await page.click('#nav a[data-r="motos"]');
  await expect(pag(page)).toContainText("26–50 de 60");
});

test("las tarjetas del tablero de control se paginan por columna", async ({
  page,
}) => {
  await abrir(page, "control", "control", 60, () => ({
    estado: "En taller",
  }));
  await expect(page.locator("#view .kc:visible")).toHaveCount(25);
  await pag(page).getByRole("button", { name: "3", exact: true }).click();
  await expect(page.locator("#view .kc:visible")).toHaveCount(10);
});

test("ingresos: seleccionar todos marca solo la página visible", async ({
  page,
}) => {
  await abrir(page, "ingresos", "ingresos", 60);
  await page.locator("#view thead [data-all]").check();
  await expect(page.locator("[data-bbar]")).toContainText("25 seleccionado(s)");
  await pag(page).getByRole("button", { name: "Página siguiente" }).click();
  await expect(page.locator("#view thead [data-all]")).not.toBeChecked();
  await expect(page.locator("[data-bbar]")).toContainText("25 seleccionado(s)");
});

test("pagos: seleccionar todos marca solo la página visible", async ({
  page,
}) => {
  await abrir(page, "pagos", "pagos", 60);
  await page.locator("#view thead [data-allg]").first().check();
  await expect(page.locator("[data-bbar]")).toContainText("25 seleccionado(s)");
});

test("al imprimir una tabla automática salen todas las filas", async ({
  page,
}) => {
  await abrir(page, "motos", "motos", 60, (i) => ({ placa: `ZZZ${10 + i}A` }));
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(FILAS)).toHaveCount(60);
  await expect(page.locator("#view .pag:visible")).toHaveCount(0);
});

test("reservas: la vista de disponibilidad se pagina por moto", async ({
  page,
}) => {
  const { db } = await mockSupabase(page);
  const moto = db.records.find((r) => r.module === "motos" && r.sede === "MED");
  for (let i = 1; i <= 60; i++)
    db.records.push({
      ...moto,
      id: `motos-x${i}`,
      data: { ...moto.data, placa: `ZZZ${10 + i}A` },
    });
  await page.goto("/#reservas");
  await page.click('#view [data-mode="gantt"]');
  await expect(pag(page)).toContainText("1–25 de");
  await expect(page.locator("#view .gantt tbody > tr:visible")).toHaveCount(25);
});
