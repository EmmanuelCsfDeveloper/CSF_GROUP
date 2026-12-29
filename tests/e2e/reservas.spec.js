import { expect, test } from "@playwright/test";
import { mockSupabase } from "../support/mock-supabase.js";

let errores;
test.beforeEach(({ page }) => {
  errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
});
test.afterEach(() => expect(errores).toEqual([]));

/* Hoy: miércoles 17/06/2026. El 24 salen `n` motos. */
async function abrir(page, n = 23) {
  await page.addInitScript(() =>
    sessionStorage.setItem("csf_noon_super@example.test_2026-06-16", "1"),
  );
  const { db } = await mockSupabase(page);
  const de = (m) => db.records.find((r) => r.module === m);
  const [reserva, moto] = [de("reservas"), de("motos")];
  db.records = db.records.filter(
    (r) => !["reservas", "motos"].includes(r.module),
  );
  const agregar = (id, data) =>
    db.records.push({
      ...reserva,
      id,
      sede: "MED",
      data: { ...reserva.data, estado: "Confirmada", ...data },
    });
  for (let i = 0; i < n + 3; i++)
    db.records.push({
      ...moto,
      id: `mo${i}`,
      sede: "MED",
      data: { ...moto.data, placa: `ZZZ${10 + i}A`, estado: "Disponible" },
    });
  for (let i = 0; i < n; i++)
    agregar(`r${i}`, {
      cliente: `Persona ${i}`,
      placa: `ZZZ${10 + i}A`,
      fRec: "2026-06-24",
      hRec: `${String(8 + (i % 10)).padStart(2, "0")}:00`,
      fDev: "2026-06-26",
    });
  agregar("hoy", {
    cliente: "Persona Hoy",
    placa: "ZZZ10A",
    estado: "Entregada",
    fRec: "2026-06-15",
    fDev: "2026-06-17",
  });
  await page.goto("/#reservas");
  await expect(page.locator(".re-dia h3")).toBeVisible();
}
const dia = (page, ds) => page.locator(`.re-cal [data-day="${ds}"]`);
const filas = (page) => page.locator(".re-dia tr[data-rid]");

test("el día elegido se muestra debajo del calendario, a todo el ancho y paginado", async ({
  page,
}) => {
  await abrir(page);
  await expect(page.locator(".re-cal .day")).toHaveCount(35);
  await dia(page, "2026-06-24").click();
  await expect(page.locator(".re-dia h3")).toHaveText(/24 de junio/);
  /* En una sola medición: la pantalla puede estar desplazándose */
  const [cal, det] = await page.evaluate(() =>
    [".re-cal", ".re-dia"].map((x) => {
      const { top, bottom, width } = document
        .querySelector(x)
        .getBoundingClientRect();
      return { top, bottom, width };
    }),
  );
  expect(det.top).toBeGreaterThanOrEqual(cal.bottom);
  expect(Math.abs(det.width - cal.width)).toBeLessThan(2);

  await expect(filas(page)).toHaveCount(10);
  await expect(filas(page).first()).toContainText("08:00");
  const pag = page.locator(".re-dia .pag");
  await expect(pag).toContainText("1–10 de 23");
  await pag.getByRole("button", { name: "3", exact: true }).click();
  await expect(filas(page)).toHaveCount(3);
  /* Otro día empieza en su primera página */
  await dia(page, "2026-06-17").click();
  await expect(filas(page)).toHaveCount(1);
  await expect(pag).toBeHidden();
  await dia(page, "2026-06-24").click();
  await expect(pag).toContainText("1–10 de 23");
});

test("con poco alto, elegir un día acerca su detalle", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await abrir(page);
  await dia(page, "2026-06-24").locator(".dn").click();
  await expect(page.locator(".re-dia h3")).toBeInViewport();
  await expect(filas(page).first()).toBeInViewport();
});

test("las pestañas separan lo del día y una moto libre se reserva desde ahí", async ({
  page,
}) => {
  await abrir(page);
  await dia(page, "2026-06-24").click();
  await page.click('[data-dt="reg"]');
  await expect(page.locator(".re-dia .empty")).toContainText("Ninguna moto");
  await page.click('[data-dt="lib"]');
  await expect(page.locator("[data-np]")).toHaveCount(3);
  await page.locator("[data-np]").first().click();
  await expect(page.locator('.ov [data-k="fRec"]')).toHaveValue("2026-06-24");
  await expect(page.locator('.ov [data-k="placa"]')).toHaveValue("ZZZ33A");
});

test("las flechas cambian de día, también al pasar de mes", async ({
  page,
}) => {
  await abrir(page);
  await dia(page, "2026-07-05").click();
  await page.click('[data-dd="1"]');
  await expect(page.locator(".re-dia h3")).toHaveText(/6 de julio/);
  await expect(page.locator(".re-top h3")).toHaveText(/julio 2026/);
  await expect(page.locator('[data-dd="1"]')).toBeFocused();
});

test("el indicador de regresos lleva a los de hoy y se pueden recibir", async ({
  page,
}) => {
  await abrir(page);
  await dia(page, "2026-06-24").click();
  await page.click('[data-hoy="reg"]');
  await expect(page.locator(".re-dia h3")).toHaveText(
    /^Hoy, miércoles 17 de junio/,
  );
  await expect(filas(page)).toHaveCount(1);
  await filas(page).locator("[data-qf]").click();
  await expect(page.locator(".ov [data-km]")).toBeVisible();
  await page.locator(".ov [data-n]").click();
  await filas(page).getByRole("button", { name: "Persona Hoy" }).click();
  await expect(page.locator(".drawer")).toBeVisible();
});

test("en celular el detalle son tarjetas y nada se desborda", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  await dia(page, "2026-06-24").click();
  for (const t of ["", "lib"]) {
    await page.click(`[data-dt="${t}"]`);
    expect(
      await page
        .locator("#view")
        .evaluate((v) => v.scrollWidth - v.clientWidth),
    ).toBeLessThanOrEqual(0);
  }
});
