import { expect, test } from "@playwright/test";
import { mockSupabase } from "../support/mock-supabase.js";

let errores;
test.beforeEach(({ page }) => {
  errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
});
test.afterEach(() => expect(errores).toEqual([]));

/* Hoy: miércoles 17/06/2026, 10:00 */
async function abrir(page, antes) {
  await page.addInitScript(() =>
    sessionStorage.setItem("csf_noon_super@example.test_2026-06-16", "1"),
  );
  const mock = await mockSupabase(page);
  const { db } = mock;
  const base = db.records.find((r) => r.module === "tareas");
  db.records = db.records.filter((r) => r.module !== "tareas");
  const tarea = (id, data) =>
    db.records.push({
      ...base,
      id,
      data: { ...base.data, repetir: "Única", fecha: "2026-06-17", ...data },
    });
  tarea("a", { titulo: "Entregar informe", tipo: "Tarea", hora: "09:00" });
  tarea("b", {
    titulo: "Comité",
    tipo: "Reunión",
    hora: "15:30",
    horaFin: "16:30",
  });
  tarea("c", {
    titulo: "Lavar motos",
    tipo: "Actividad",
    hora: "",
    fecha: "2026-06-19",
    assignee: "otra@example.test",
  });
  antes?.(tarea);
  await page.goto("/#tareas");
  await expect(page.locator(".ca-g")).toBeVisible();
  return mock;
}
const dia = (page, ds) => page.locator(`.ca-d:has([data-day="${ds}"])`);
const agenda = (page) => page.locator(".ca-p");

test("el mes muestra las tareas y la agenda sigue al día elegido", async ({
  page,
}) => {
  await abrir(page, (t) => {
    for (let i = 0; i < 6; i++)
      t(`x${i}`, { titulo: `Extra ${i}`, fecha: "2026-06-24" });
  });
  await expect(page.locator("[data-tit]")).toHaveText(/junio 2026/i);
  await expect(page.locator(".ca-d")).toHaveCount(35);
  await expect(dia(page, "2026-06-17").locator(".ca-e")).toHaveCount(2);
  await expect(agenda(page)).toContainText("Hoy, miércoles");
  await expect(agenda(page).locator(".ca-t")).toHaveCount(2);

  await expect(dia(page, "2026-06-24")).toContainText("+3 tareas");
  await page.click('[data-day="2026-06-24"]');
  await expect(agenda(page).locator(".ca-t")).toHaveCount(6);

  /* Con teclado: flechas entre días, también al mes vecino */
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator('[data-day="2026-06-23"]')).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("[data-tit]")).toHaveText(/julio 2026/i);

  await page.click('[data-nv="0"]');
  await page.click('.ca-d [data-ev]:has-text("Comité")');
  await expect(page.locator(".drawer")).toContainText("Comité");
});

test("el mes es alto, con la agenda al lado y sin colores fuertes en las tareas", async ({
  page,
}) => {
  await abrir(page);
  await expect(dia(page, "2026-06-17").locator(".ca-e.re")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  const { alto, sobra } = await page.locator("[data-cu]").evaluate((cu) => {
    const [m, ag] = [...cu.children].map((x) => x.getBoundingClientRect());
    return {
      alto: cu.querySelector(".ca-d").offsetHeight,
      sobra: ag.left - m.right,
    };
  });
  expect(alto).toBeGreaterThanOrEqual(130);
  expect(sobra).toBeGreaterThanOrEqual(0);

  await page.click('[data-day="2026-06-19"]');
  await expect(agenda(page)).toContainText("Lavar motos");
  await expect(agenda(page).locator("header")).toBeInViewport();
});

test("los vencimientos se resumen por día y se abren desde la agenda", async ({
  page,
}) => {
  const errorDe = "2026-06-25";
  const mock = await mockSupabase(page);
  const m = mock.db.records.filter((r) => r.module === "motos").slice(0, 2);
  m.forEach((r) => Object.assign(r.data, { soat: errorDe, tecno: errorDe }));
  await page.goto("/#tareas");
  await expect(dia(page, errorDe).locator(".ca-v b")).toHaveText(/^\d+$/);
  const n = +(await dia(page, errorDe).locator(".ca-v b").textContent());
  expect(n).toBeGreaterThanOrEqual(4);
  await page.locator(".ov").evaluateAll((L) => L.forEach((x) => x.remove()));
  await page.click(`[data-day="${errorDe}"]`);
  const soat = agenda(page).locator("details", { hasText: "SOAT" });
  await soat.locator("summary").click();
  await soat.locator("[data-ve]").first().click();
  await expect(page.locator(".drawer, .ov").first()).toContainText(
    m[0].data.placa,
  );
});

test("la semana solo muestra las horas ocupadas y permite marcar hechas", async ({
  page,
}) => {
  const { db } = await abrir(page);
  await page.click('[data-md="semana"]');
  await expect(page.locator(".ca-hr")).toHaveText([
    "Sin hora",
    "09:00",
    "15:00",
  ]);
  await expect(page.locator(".ca-t", { hasText: "Comité" })).toContainText(
    "15:30–16:30",
  );
  await page.getByLabel("Hecha: Entregar informe").check();
  await expect(
    page.locator(".ca-t.ya", { hasText: "Entregar informe" }),
  ).toBeVisible();
  expect(db.records.find((r) => r.id === "a").data.done).toEqual({
    "2026-06-17": true,
  });

  await page.click('[data-ver="2026-06-19"]');
  await expect(page.locator("[data-tit]")).toContainText("Viernes 19 de junio");
  await expect(agenda(page)).toContainText("Lavar motos");
});

test("filtra por tipo y por persona, y agrega en el día elegido", async ({
  page,
}) => {
  await abrir(page);
  await page.click('[data-ti="Reunión"]');
  await expect(page.locator(".ca-e")).toHaveText([
    /Entregar informe/,
    /Lavar motos/,
  ]);
  await page.click('[data-ti="Reunión"]');
  await page.selectOption("[data-per]", "otra@example.test");
  await expect(page.locator(".ca-e")).toHaveText([/Lavar motos/]);

  await page.click('[data-day="2026-06-19"]');
  await page.click("[data-addd]");
  await expect(page.locator('.modal input[type="date"]').first()).toHaveValue(
    "2026-06-19",
  );
});

test("en el celular el mes cabe a lo ancho y la agenda queda debajo", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  /* De una sola vez: los vencimientos repintan el mes cuando llegan */
  const { ancho, sobra } = await page.locator("[data-cu]").evaluate((cu) => {
    const [mes, ag] = [...cu.children].map((x) => x.getBoundingClientRect());
    return { ancho: mes.width, sobra: ag.top - mes.bottom };
  });
  expect(ancho).toBeGreaterThan(340);
  expect(sobra).toBeGreaterThanOrEqual(-1);
  expect(
    await page.locator("#view").evaluate((v) => v.scrollWidth - v.clientWidth),
  ).toBe(0);
  const cortados = await page.locator("[data-md]").evaluateAll((L) => {
    const seg = L[0].parentElement.getBoundingClientRect();
    return L.filter((b) => b.getBoundingClientRect().right > seg.right + 1)
      .length;
  });
  expect(cortados).toBe(0);
  await page.click('[data-md="semana"]');
  await expect(page.locator(".ca-d")).toHaveCount(7);
  await page.click('[data-day="2026-06-19"]');
  await expect(agenda(page)).toContainText("Lavar motos");
});
