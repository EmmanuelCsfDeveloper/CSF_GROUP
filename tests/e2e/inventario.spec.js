import { expect, test } from "@playwright/test";
import { mockSupabase, SUPER } from "../support/mock-supabase.js";

let errores;
test.beforeEach(({ page }) => {
  errores = [];
  page.on("pageerror", (e) => errores.push(e.message));
});
test.afterEach(() => expect(errores).toEqual([]));

/* Sede: [Medellín, Bogotá] */
const ARTICULOS = [
  ["pas", "Pastillas", "interno", "Frenos", [10, 4], { price: 0 }],
  ["ace", "Aceite", "mixto", "Lubricantes", [1, 30], { price: 40000 }],
  ["cas", "Casco", "venta", "Cascos", [0, 0], { price: 300000 }],
  ["gua", "Guantes", "venta", "Accesorios", [6, 0], { price: 0 }],
  ["lla", "Llaves", "mobiliario", "Herramientas", [2, 0], { min: {} }],
];

async function abrir(page, { me, antes } = {}) {
  await page.addInitScript(() =>
    sessionStorage.setItem("csf_noon_super@example.test_2026-06-16", "1"),
  );
  const mock = await mockSupabase(page, me ? { me } : {});
  const { db } = mock;
  db.products = ARTICULOS.map(([id, desc, kind, cat, [MED, BOG], mas]) => ({
    id,
    data: {
      desc,
      kind,
      cat,
      code: "C-" + id,
      base: { MED, BOG },
      min: { MED: 3 },
      ubicacion: { MED: "Estante A" },
      ...mas,
    },
  }));
  db.costs = [{ product_id: "pas", cost: 9000 }];
  db.stock_delta = [];
  const mov = (id, type, product_id, qty, at, mas) => ({
    id,
    type,
    product_id,
    qty,
    at,
    loc: "MED",
    void: false,
    staff_email: "ventas@example.test",
    data: {},
    ...mas,
  });
  db.movements = [
    mov("m1", "consumo", "pas", 2, "2026-06-17T14:00:00Z", {
      data: { plate: "AAA11A" },
    }),
    mov("m2", "entrada", "ace", 5, "2026-06-17T13:00:00Z"),
    mov("m3", "venta", "cas", 1, "2026-06-15T13:00:00Z", {
      void: true,
      void_reason: "Venta repetida",
    }),
  ];
  antes?.(db);
  await page.goto("/#inventario");
  await expect(page.locator("#view .iv-t")).toBeVisible();
  return mock;
}
const filas = (page) => page.locator("#view .iv-t tr[data-pid]");
const fila = (page, id) => page.locator(`#view tr[data-pid="${id}"]`);

test("agrupa por categoría y marca lo que falta en cada sede", async ({
  page,
}) => {
  await abrir(page);
  await expect(filas(page)).toHaveCount(5);
  await expect(page.locator(".iv-gr").first()).toContainText("Accesorios");
  /* A Aceite le sobra en Bogotá, pero en Medellín está bajo el mínimo */
  await expect(fila(page, "ace")).toContainText("Bajo");
  await expect(fila(page, "cas")).toContainText("Agotado");
  await expect(fila(page, "gua")).toContainText("Sin precio");
  await page.click('[data-stk="low"]');
  await expect(filas(page)).toHaveCount(1);
  await expect(page.locator('[data-stk="low"]')).toBeFocused();
  await page.click('[data-stk="low"]');
  await expect(filas(page)).toHaveCount(5);
});

test("las tarjetas de tipo se combinan y se pueden quitar los filtros", async ({
  page,
}) => {
  await abrir(page);
  await expect(page.locator("[data-clr]")).toBeHidden();
  await page.click('[data-fk="venta"]');
  await expect(filas(page)).toHaveCount(2);
  await page.click('[data-fk="mixto"]');
  await expect(filas(page)).toHaveCount(3);
  await page.fill("[data-q]", "casco");
  await expect(filas(page)).toHaveCount(1);
  await page.fill("[data-q]", "nada de nada");
  await expect(page.locator("#view .empty")).toBeVisible();
  await page.click("[data-clr]");
  await expect(filas(page)).toHaveCount(5);
  await expect(page.locator("[data-q]")).toHaveValue("");
});

test("el filtro de categoría sigue permitiendo elegir varias", async ({
  page,
}) => {
  await abrir(page);
  await page.locator(".iv-sel .msb").first().click();
  await page.locator(".msp label", { hasText: "Frenos" }).click();
  await page.locator(".msp label", { hasText: "Cascos" }).click();
  await page.locator(".msp [data-ok]").click();
  await expect(filas(page)).toHaveCount(2);
  await expect(page.locator(".iv-sel .msb").first()).toContainText("2");
});

test("los encabezados ordenan", async ({ page }) => {
  await abrir(page);
  await page.click('[data-ord="qd"]');
  await expect(filas(page).first()).toContainText("Aceite");
  await expect(page.locator('th[aria-sort="descending"]')).toContainText(
    "Total",
  );
  await page.click('[data-ord="qa"]');
  await expect(filas(page).first()).toContainText("Casco");
});

test("desde la ficha se registra un movimiento con el artículo ya elegido", async ({
  page,
}) => {
  const { writes } = await abrir(page);
  await page.getByRole("button", { name: "Pastillas", exact: true }).click();
  const ficha = page.locator(".drawer");
  await expect(ficha.locator(".iv-sd")).toContainText("Estante A");
  await expect(ficha.locator(".iv-t tbody tr").first()).toBeVisible();
  /* Es de consumo interno: no se vende */
  await expect(ficha.locator('[data-mvn="venta"]')).toHaveCount(0);
  await ficha.locator('[data-mvn="traslado"]').click();
  const form = page.locator(".ov");
  await expect(form.locator("[data-to]")).toHaveValue("BOG");
  await form.locator("[data-q]").fill("11");
  await expect(form.locator("[data-info]")).toContainText("no alcanza");
  await form.locator("[data-q]").fill("3");
  await expect(form.locator("[data-info]")).toContainText("10 → 7");
  await expect(form.locator("[data-info]")).toContainText("4 → 7");
  await form.locator("[data-l]").selectOption("BOG");
  await expect(form.locator("[data-to]")).toHaveValue("MED");
  await form.locator("[data-ok]").click();
  await expect(form).toHaveCount(0);
  await expect(page.locator(".drawer")).toContainText("Pastillas");
  const [, , , body] = writes.find((w) => w[1] === "movements");
  expect(body).toMatchObject({
    type: "traslado",
    product_id: "pas",
    loc: "BOG",
    to_loc: "MED",
    qty: 3,
  });
});

test("editar un artículo conserva todos sus datos", async ({ page }) => {
  const { writes } = await abrir(page);
  await page.getByRole("button", { name: "Aceite", exact: true }).click();
  await page.locator(".drawer [data-ed]").click();
  await page.locator('.ov [data-k="minBOG"]').fill("8");
  await page.locator(".ov [data-ok]").click();
  await expect(page.locator(".ov")).toHaveCount(0);
  const [, , , body] = writes.find((w) => w[1] === "products");
  expect([].concat(body)[0]).toMatchObject({
    id: "ace",
    data: {
      desc: "Aceite",
      code: "C-ace",
      kind: "mixto",
      cat: "Lubricantes",
      price: 40000,
      base: { MED: 1, BOG: 30 },
      min: { MED: 3, BOG: 8 },
      ubicacion: { MED: "Estante A" },
      condicion: "Nuevo",
    },
  });
});

test("crear un artículo guarda la cantidad inicial de cada sede", async ({
  page,
}) => {
  const { writes } = await abrir(page);
  await page.click("[data-newp]");
  await page.locator('.ov [data-k="desc"]').fill("Bujía");
  await page.locator('.ov [data-k="baseMED"]').fill("4");
  await page.locator(".ov [data-ok]").click();
  await expect(page.locator(".ov")).toHaveCount(0);
  const [, , , body] = writes.find((w) => w[1] === "products");
  expect([].concat(body)[0].data).toMatchObject({
    desc: "Bujía",
    base: { MED: 4, BOG: 0 },
    archived: false,
  });
});

test("los movimientos se agrupan por día, se buscan y se filtran", async ({
  page,
}) => {
  await abrir(page);
  await page.click('[data-tab="mov"]');
  await expect(filas(page)).toHaveCount(3);
  await expect(page.locator(".iv-gr")).toHaveCount(2);
  await expect(page.locator(".iv-gr").first()).toContainText("Hoy, miércoles");
  await expect(fila(page, "pas")).toContainText("-2");
  await expect(fila(page, "ace")).toContainText("+5");
  await expect(fila(page, "cas")).toContainText("Venta repetida");
  await page.fill("[data-mq]", "aaa11a");
  await expect(filas(page)).toHaveCount(1);
  await page.fill("[data-mq]", "");
  await page.click('[data-mt="venta"]');
  await expect(filas(page)).toHaveCount(1);
  await fila(page, "cas").click();
  await expect(page.locator(".drawer h2")).toHaveText("Casco");
});

test("pagina sin perder el encabezado de la categoría", async ({ page }) => {
  await abrir(page, {
    antes: (db) => {
      for (let i = 0; i < 60; i++)
        db.products.push({
          id: `x${i}`,
          data: { desc: `Extra ${i}`, kind: "venta", cat: "Extras" },
        });
    },
  });
  await expect(filas(page)).toHaveCount(25);
  await page.getByRole("button", { name: "Página siguiente" }).click();
  await expect(page.locator("#view .pag")).toContainText("26–50 de 65");
  await expect(page.locator(".iv-gr").first()).toContainText("Extras");
});

test("sin permisos no aparecen costos ni acciones", async ({ page }) => {
  await abrir(page, { me: { ...SUPER, role: "point", loc: "MED", perms: {} } });
  await expect(page.locator("[data-mvn], [data-newp], [data-eq]")).toHaveCount(
    0,
  );
  await expect(page.locator("#view")).not.toContainText("Costo");
  await expect(page.locator("#view .iv-t th").getByText("Bogotá")).toHaveCount(
    0,
  );
});

test("en celular cada artículo es una tarjeta y nada se desborda", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  for (const tab of ["stock", "mov"]) {
    await page.click(`[data-tab="${tab}"]`);
    await expect(filas(page).first()).toBeVisible();
    for (const s of ["#view", "#view .tbl-wrap"])
      expect(
        await page.locator(s).evaluate((v) => v.scrollWidth - v.clientWidth),
      ).toBeLessThanOrEqual(0);
  }
});
