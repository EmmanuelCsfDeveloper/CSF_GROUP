import { fetchAll, load, motoBy, saveRec } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { can, isSuper, lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import { errMsg, num, plateN, toast } from "../../core/utils.js";
import { CAJA_CLASE_GASTO, cajaById } from "../caja/modulo.js";

/* ================= INVENTORY (shared tables) ================= */
const canEditLocked = () => isSuper() && can("voidMv");

async function voidMv(id, reason) {
  if (!id) return;
  const { error } = await SB.from("movements")
    .update({
      void: true,
      void_reason: String(reason || "").slice(0, 200),
    })
    .eq("id", id)
    .eq("void", false);
  if (error) throw error;
}

async function setSnap(mvId, unit, qty) {
  if (!mvId || !can("viewCost")) return;
  const { data } = await SB.from("records")
    .select("*")
    .eq("module", "consumo_priv")
    .eq("ref", mvId)
    .maybeSingle();
  if (data) {
    const { error } = await SB.from("records")
      .update({
        data: Object.assign({}, data.data, {
          unitCost: num(unit),
          total: num(unit) * num(qty),
          editadoPor: S.me.email,
        }),
      })
      .eq("id", data.id);
    if (error) throw error;
  }
}

async function reconcileLines(prevLines, newLines, { sedeChanged, reason }) {
  const byMv = {};
  for (const l of newLines || []) if (l.mv) byMv[l.mv] = l;
  const out = { voided: 0, recost: [] };
  for (const p of prevLines || []) {
    if (!p.mv) continue;
    const n = byMv[p.mv];
    if (!n) {
      await voidMv(p.mv, reason);
      if (p.consumoMv) await voidMv(p.consumoMv, reason);
      out.voided++;
      continue;
    }
    if (sedeChanged || n.prod !== p.prod || num(n.qty) !== num(p.qty)) {
      await voidMv(p.mv, reason);
      if (p.consumoMv) await voidMv(p.consumoMv, reason);
      delete n.mv;
      delete n.consumoMv;
      delete n._lock;
      out.voided++;
      continue;
    }
    if (num(n.costo) !== num(p.costo)) out.recost.push(n);
  }
  if (out.voided && S.inv) S.inv.stale = true;
  return out;
}

async function invLoad(force) {
  if (S.inv && !S.inv.stale && !force) return S.inv;
  const [p, st, co] = await Promise.all([
    fetchAll(() => SB.from("products").select("*").order("id")),
    fetchAll(() =>
      SB.from("stock_delta").select("*").order("product_id").order("loc"),
    ),
    can("viewCost")
      ? fetchAll(() => SB.from("costs").select("*").order("product_id"))
      : Promise.resolve([]),
  ]);
  const inv = {
    prods: p.map((x) => Object.assign({}, x.data, { id: x.id })),
    delta: {},
    cost: {},
    stale: false,
  };
  for (const d of st) inv.delta[d.product_id + "|" + d.loc] = num(d.qty);
  for (const c of co) inv.cost[c.product_id] = num(c.cost);
  S.inv = inv;
  return inv;
}

const invProd = (id) => S.inv && S.inv.prods.find((p) => p.id === id);

const invStock = (p, loc) =>
  num((p.base || {})[loc]) + num(S.inv.delta[p.id + "|" + loc]);

function invProdOpts(kind) {
  if (!S.inv) return [];
  return S.inv.prods
    .filter(
      (p) =>
        !p.archived &&
        (kind !== "consumo" || ["interno", "mixto"].includes(p.kind)),
    )
    .sort((a, b) => String(a.desc).localeCompare(String(b.desc), "es"))
    .map((p) => [
      p.id,
      `${p.desc}${p.code ? " · " + p.code : ""} (MED ${invStock(p, "MED")} / BOG ${invStock(p, "BOG")})`,
      [p.cat, p.subcat, p.brand, (p.app || []).join(" "), p.id]
        .filter(Boolean)
        .join(" "),
    ]);
}

async function gastoSideEffects(row, prev, d) {
  const lines = d.inv || [];
  let changed = false;
  if (prev && canEditLocked()) {
    const sc =
      prev.sede !== row.sede || (prev.data.placa || "") !== (d.placa || "");
    const reason =
      T("Edición del gasto por ", "Expense edited by ") +
      S.me.email +
      (d.nfactura ? " · " + d.nfactura : "");
    try {
      const r1 = await reconcileLines(prev.data.inv, d.inv, {
        sedeChanged: sc,
        reason,
      });
      const r2 = await reconcileLines(prev.data.consumo, d.consumo, {
        sedeChanged: sc,
        reason,
      });
      for (const n of r1.recost) {
        if (n.prod && num(n.costo) && can("editCatalog"))
          await SB.from("costs").upsert({
            product_id: n.prod,
            cost: num(n.costo),
            note: `${d.proveedor} ${d.nfactura || ""} ${d.fecha}`,
          });
        if (n.consumoMv) await setSnap(n.consumoMv, n.costo, n.qty);
      }
      for (const n of r2.recost) await setSnap(n.mv, n.costo, n.qty);
      if (r1.voided || r2.voided || r1.recost.length || r2.recost.length)
        changed = true;
    } catch (err) {
      toast(
        T(
          "No se pudo ajustar el inventario: ",
          "Could not adjust inventory: ",
        ) + errMsg(err),
        1,
      );
    }
  }
  for (const ln of lines) {
    if (ln._lock || !ln.prod || !num(ln.qty)) continue;
    const { data: mv, error } = await SB.from("movements")
      .insert({
        type: "entrada",
        product_id: ln.prod,
        loc: row.sede || "MED",
        qty: num(ln.qty),
        data: {
          note:
            T("Compra registrada en gastos", "Purchase recorded in expenses") +
            ` · ${d.proveedor} ${d.nfactura || ""}`,
          invoice: d.nfactura || "",
          supplier: d.proveedor || "",
          unitCost: num(ln.costo),
          source: "gastos",
          gastoId: row.id,
        },
      })
      .select()
      .single();
    if (error) {
      toast(errMsg(error), 1);
      continue;
    }
    ln.mv = mv.id;
    ln._lock = true;
    ln.desc = invProd(ln.prod)?.desc || "";
    changed = true;
    // Si el gasto aplica a una moto, el repuesto se consume de inmediato para esa moto
    {
      const pl = plateN(ln.placa || d.placa || "");
      if (pl) {
        const mo = motoBy(pl);
        const { data: cm, error: ce } = await SB.from("movements")
          .insert({
            type: "consumo",
            product_id: ln.prod,
            loc: row.sede || "MED",
            qty: num(ln.qty),
            data: {
              plate: pl,
              bike: mo
                ? ((mo.marca || "") + " " + (mo.modelo || "")).trim()
                : pl,
              note:
                T(
                  "Consumo automático por gasto",
                  "Automatic consumption from expense",
                ) + ` · ${d.proveedor} ${d.nfactura || ""}`.trim(),
              km:
                pl === plateN(d.placa || "")
                  ? num(d.km) || undefined
                  : undefined,
              source: "gastos",
              gastoId: row.id,
            },
          })
          .select()
          .single();
        if (ce)
          toast(
            T(
              "El repuesto entró al inventario, pero no se pudo descontar para la moto: ",
              "The part was received, but could not be consumed for the bike: ",
            ) + errMsg(ce),
            1,
          );
        else ln.consumoMv = cm.id;
      }
    }
    if (num(ln.costo) && can("viewCost") && can("editCatalog")) {
      await SB.from("costs").upsert({
        product_id: ln.prod,
        cost: num(ln.costo),
        note: `${d.proveedor} ${d.nfactura || ""} ${d.fecha}`,
      });
    }
  }
  // Repuestos que ya estaban en inventario y se usaron en la moto
  if (d.placa)
    for (const ln of d.consumo || []) {
      if (ln._lock || !ln.prod || !num(ln.qty)) continue;
      const mo = motoBy(d.placa);
      const { data: cm, error: ce } = await SB.from("movements")
        .insert({
          type: "consumo",
          product_id: ln.prod,
          loc: row.sede || "MED",
          qty: num(ln.qty),
          data: {
            plate: d.placa,
            bike: mo
              ? ((mo.marca || "") + " " + (mo.modelo || "")).trim()
              : d.placa,
            fecha: d.fecha,
            note:
              T("Usado en servicio", "Used in service") +
              ` · ${d.proveedor}${d.nfactura ? " " + d.nfactura : ""}`,
            km: num(d.km) || undefined,
            source: "gasto_consumo",
            gastoId: row.id,
          },
        })
        .select()
        .single();
      if (ce) {
        toast(errMsg(ce) + " · " + (invProd(ln.prod)?.desc || ""), 1);
        continue;
      }
      ln.mv = cm.id;
      ln._lock = true;
      ln.desc = invProd(ln.prod)?.desc || "";
      changed = true;
      if (num(ln.costo)) {
        try {
          await setSnap(cm.id, ln.costo, ln.qty);
        } catch (_) {}
      }
    }
  if (d.pago === "Caja menor" && !d.cajaId && lvl("caja") >= 2) {
    await load("cajas");
    const cj =
      cajaById(d.cajaSel) ||
      (S.cache.cajas || []).find(
        (c) =>
          c.sede === row.sede &&
          c.data.activa !== "No" &&
          c.data.privada !== "Sí",
      ) ||
      (S.cache.cajas || []).find(
        (c) => c.sede === row.sede && c.data.activa !== "No",
      );
    if (!cj)
      toast(
        T(
          "No hay una caja menor disponible para esta sede; el gasto se guardó sin descontarse de caja.",
          "No petty cash box available for this location; the expense was saved without a cash deduction.",
        ),
        1,
      );
    else {
      const c = await saveRec(
        "caja",
        null,
        {
          cajaId: cj.id,
          fecha: d.fecha,
          tipo: "Egreso",
          valor: num(d.conIva),
          clase: CAJA_CLASE_GASTO[d.tipo] || "Otros",
          concepto: `${tr(d.tipo || "")} · ${d.proveedor}`,
          tercero: d.proveedor,
          nfactura: d.nfactura || "",
          responsable: S.me.email,
          justificacion:
            (d.referencia || d.obs || "") + (d.placa ? " · " + d.placa : ""),
          gastoId: row.id,
        },
        cj.sede,
        row.id,
      );
      d.cajaId = c.id;
      d.cajaSel = cj.id;
      changed = true;
    }
  }
  if (changed) {
    /* Aquí quedan enlazados los movimientos de inventario: sin esto, al editar el gasto se
       registrarían otra vez. Es una actualización, así que repetirla no duplica nada. */
    const enlazar = () => saveRec("gastos", row, d, row.sede, row.ref);
    await enlazar().catch(enlazar);
    if (S.inv) S.inv.stale = true;
  }
}

export {
  canEditLocked,
  voidMv,
  setSnap,
  reconcileLines,
  invLoad,
  invProd,
  invStock,
  invProdOpts,
  gastoSideEffects,
};
