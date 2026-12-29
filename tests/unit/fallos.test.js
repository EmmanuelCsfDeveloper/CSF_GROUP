import { beforeEach, expect, test, vi } from "vitest";
import { liveApply } from "../../src/app/live-sync.js";
import {
  load,
  loadCfg,
  loadOrThrow,
  saveCfg,
  saveRec,
} from "../../src/core/data.js";
import { MODS } from "../../src/core/registro.js";
import { S } from "../../src/core/state.js";
import { SB } from "../../src/core/supabase.js";
import { errMsg, monthName, num, unaVez } from "../../src/core/utils.js";
import { ctPago } from "../../src/features/contratos/pagos.js";
import { installTallerModulo } from "../../src/features/taller/modulo.js";

/* Base de datos mínima: `falla(op)` devuelve el error que debe dar esa operación, o nada. */
let tablas, falla;
function from(tabla) {
  const op = { tabla, tipo: "select", filtros: {} };
  const correr = () => {
    const error = falla(op);
    if (error) return { data: null, error };
    const t = (tablas[tabla] ||= []);
    if (op.tipo === "insert") {
      const row = { id: `${tabla}-${t.length + 1}`, void: false, ...op.datos };
      t.push(row);
      return { data: row, error: null };
    }
    if (op.tipo === "upsert") return (t.push(op.datos), { error: null });
    const hit = t.filter((r) =>
      Object.entries(op.filtros).every(([k, v]) => r[k] === v),
    );
    if (op.tipo === "update") hit.forEach((r) => Object.assign(r, op.datos));
    return { data: op.uno ? hit[0] || null : hit, error: null };
  };
  const q = {
    then: (ok, mal) => Promise.resolve().then(correr).then(ok, mal),
  };
  for (const m of ["insert", "update", "upsert"])
    q[m] = (datos) => (Object.assign(op, { tipo: m, datos }), q);
  for (const m of ["select", "order", "range", "limit"]) q[m] = () => q;
  for (const m of ["single", "maybeSingle"]) q[m] = () => ((op.uno = 1), q);
  q.eq = (k, v) => ((op.filtros[k] = v), q);
  return q;
}

beforeEach(() => {
  tablas = {};
  falla = () => null;
  SB.from = from;
  vi.stubGlobal("document", {
    querySelectorAll: () => [],
    querySelector: () => ({ appendChild() {} }),
    createElement: () => ({ remove() {} }),
  });
  vi.useFakeTimers();
  Object.assign(S, {
    me: { email: "a@example.test", name: "A", role: "super", mods: {} },
    cache: {},
    loading: {},
    loadErr: {},
    cfg: {},
    cfgOk: false,
    inv: { prods: [], delta: {}, cost: {} },
  });
  S.me.mods = { motos: 3, ingresos: 3, taller: 3 };
  return () => vi.useRealTimers();
});

const sinRed = new TypeError("Failed to fetch");

test("si una recarga falla se conserva lo ya cargado y queda marcada", async () => {
  S.cache.motos = [{ id: "1" }];
  falla = () => sinRed;
  const p = load("motos", true);
  await vi.runAllTimersAsync();
  expect(await p).toEqual([{ id: "1" }]);
  expect(S.loadErr.motos).toBe(sinRed);

  const q = expect(loadOrThrow("motos")).rejects.toBe(sinRed);
  await vi.runAllTimersAsync();
  await q;

  falla = () => null;
  await load("motos", true);
  expect(S.loadErr.motos).toBeUndefined();
});

test("no guarda la configuración si no pudo leer la actual", async () => {
  falla = (op) => op.tipo === "select" && sinRed;
  await loadCfg();
  await expect(saveCfg()).rejects.toThrow(/no se guardó nada/);
  expect(tablas.config).toBeUndefined();
  falla = () => null;
  await loadCfg();
  await saveCfg();
  expect(tablas.config).toHaveLength(1);
});

test("taller: si el segundo repuesto falla, el primero no se descuenta dos veces", async () => {
  installTallerModulo();
  const modal = {};
  const datos = () => ({
    placa: "AAA11A",
    repuestos: [
      { prod: "p1", qty: 1 },
      { prod: "p2", qty: 5 },
    ],
  });
  const vigentes = () => tablas.movements.filter((m) => !m.void);
  const guardar = () =>
    MODS.taller.beforeSave(datos(), null, { sede: "MED", modal });

  falla = (op) =>
    op.tipo === "insert" &&
    op.datos.product_id === "p2" && { message: "stock_insuficiente" };
  await expect(guardar()).rejects.toMatch(/Stock insuficiente/);
  expect(vigentes()).toHaveLength(0);

  /* Sin permiso para anular: se reutiliza el descuento anterior */
  const sinStock = falla;
  falla = (op) =>
    sinStock(op) || (op.tipo === "update" && { message: "permission denied" });
  await expect(guardar()).rejects.toMatch(/Stock insuficiente/);
  expect(vigentes()).toHaveLength(1);

  falla = () => null;
  const d = await guardar();
  expect(vigentes().map((m) => m.product_id)).toEqual(["p1", "p2"]);
  expect(d.repuestos.map((r) => r.mv)).toEqual(vigentes().map((m) => m.id));
});

test("contratos: reintentar un pago que no quedó en el contrato no cobra dos veces", async () => {
  const ct = { id: "c1", sede: "MED", data: { numero: "X", placa: "AAA11A" } };
  S.cache.contratos = [ct];
  const p = { valor: 100, medio: "Bold" };
  const a = await ctPago(ct, p, true);
  const b = await ctPago(ct, p, true);
  expect(b).toBe(a);
  expect(tablas.records).toHaveLength(1);

  /* Ya guardado en el contrato: otro pago igual es un pago nuevo */
  S.cache.contratos = [{ ...ct, data: { ...ct.data, pagos: [a] } }];
  await ctPago(ct, p, true);
  expect(tablas.records).toHaveLength(2);
});

test("tiempo real: elimina aunque solo llegue el id y descarta avisos atrasados", async () => {
  const fila = { id: "1", module: "motos", updated_at: "2026-01-02T00:00:00Z" };
  S.cache.clientes = [{ id: "9" }, { id: "8" }];
  S.cache.motos = [{ ...fila, data: { km: 2 } }];
  liveApply({ eventType: "DELETE", new: {}, old: { id: "9" } });
  expect(S.cache.clientes).toEqual([{ id: "8" }]);

  SB.rpc = async () => ({ data: [], error: null });
  const viejo = { ...fila, updated_at: "2026-01-01T00:00:00Z" };
  liveApply({ eventType: "UPDATE", new: { ...viejo, data: { km: 1 } } });
  expect(S.cache.motos[0].data.km).toBe(2);

  /* Registro demasiado grande: llega sin datos y no debe dañar el listado */
  liveApply({ eventType: "UPDATE", new: { ...fila } });
  expect(S.cache.motos[0].data.km).toBe(2);
});

test("un botón no se ejecuta dos veces a la vez y se libera al terminar", async () => {
  let n = 0;
  const f = unaVez(async () => {
    n++;
    await null;
    if (n === 1) throw new Error("x");
  });
  const p = f();
  f();
  await expect(p).rejects.toThrow("x");
  await f();
  expect(n).toBe(2);
});

test("valores dañados no rompen los cálculos ni los mensajes", () => {
  expect(num(NaN)).toBe(0);
  expect(monthName(undefined)).toBe("");
  expect(monthName("2026-02")).toBe("febrero 2026");
  expect(errMsg({ message: "JSON object requested, multiple rows" })).toMatch(
    /ya no existe/,
  );
});

test("guardar un registro existente lo actualiza, no lo duplica", async () => {
  tablas.records = [{ id: "r1", module: "motos", data: { km: 1 } }];
  S.cache.motos = [...tablas.records];
  await saveRec("motos", { id: "r1" }, { km: 2 }, "MED");
  expect(tablas.records).toHaveLength(1);
  expect(S.cache.motos[0].data.km).toBe(2);
});
