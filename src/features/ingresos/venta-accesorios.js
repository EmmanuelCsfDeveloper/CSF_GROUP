import { delRec, saveRec, setDelRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { can, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  errMsg,
  fmtN,
  mIn,
  money,
  num,
  r2,
  sedeN,
  toast,
} from "../../core/utils.js";
import { invLoad, invProd, invStock, voidMv } from "../inventario/datos.js";

/* ===================== VENTA DE ACCESORIOS DESDE VENTAS E INGRESOS → INVENTARIO ===================== */
const invSaleOpts = (sede) =>
  ((S.inv && S.inv.prods) || [])
    .filter((p) => ["venta", "mixto"].includes(p.kind) && !p.archived)
    .map((p) => {
      const s = invStock(p, sede || "MED");
      return [
        p.id,
        `${p.desc}${p.code ? " · " + p.code : ""}${p.brand ? " · " + p.brand : ""} — ${T("disp.", "avail.")} ${fmtN(s)}${num(p.price) ? " · " + money(p.price) : ""}`,
      ];
    });

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosVentaAccesorios() {
  (function () {
    const M = MODS.ingresos;
    const i = M.fields.findIndex((f) => f.k === "cantidad");
    M.fields.splice(i, 0, {
      k: "invLines",
      l: [
        "Artículos vendidos (se descuentan del inventario)",
        "Items sold (deducted from inventory)",
      ],
      t: "list",
      w: 6,
      show: (d) => d.concepto === "Venta accesorio" && can("sell"),
      cols: [
        {
          k: "prod",
          l: [
            "Artículo del inventario (escribe para buscar)",
            "Inventory item",
          ],
          t: "sel",
          search: 1,
          opts: () =>
            invSaleOpts(
              ($(".ov [data-sede]") || {}).value ||
                (S.sede === "BOG" ? "BOG" : "MED"),
            ),
        },
        { k: "qty", l: ["Cant.", "Qty"], t: "num", w: "80px" },
        {
          k: "precio",
          l: ["Precio unitario (sin IVA)", "Unit price"],
          t: "money",
          w: "160px",
        },
      ],
      addL: ["Agregar artículo", "Add item"],
    });
    const op = M.prepare;
    M.prepare = async () => {
      if (op) await op();
      if (lvl("inventario") >= 1 || can("sell"))
        await invLoad().catch(() => {});
    };
    const oc = M.onChange;
    M.onChange = (d, form, ctx) => {
      if (oc) oc(d, form, ctx);
      if (d.concepto !== "Venta accesorio") return;
      const rows = [...form.querySelectorAll('[data-sub="invLines"] tbody tr')];
      let sum = 0,
        cnt = 0;
      for (const tr of rows) {
        const p = tr.querySelector('[data-c="prod"]'),
          pr = tr.querySelector('[data-c="precio"]'),
          q = tr.querySelector('[data-c="qty"]');
        if (!p || !p.value) continue;
        const prod = invProd(p.value);
        if (pr && !pr.value && prod && num(prod.price)) {
          pr.value = mIn(prod.price);
        }
        if (q && !q.value) q.value = 1;
        sum += num(q && q.value) * num(pr && pr.value);
        cnt++;
      }
      if (cnt) {
        const pi = $('[data-k="precio"]', form),
          ci = $('[data-k="cantidad"]', form);
        if (ci && ci.value !== "1") {
          ci.value = 1;
        }
        if (pi && num(pi.value) !== r2(sum)) {
          pi.value = mIn(sum);
          pi.style.background = "#fff8e1";
          setTimeout(
            () => form.dispatchEvent(new Event("change", { bubbles: true })),
            0,
          );
        }
      }
    };
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      const lines = (d.invLines || []).filter((l) => l.prod && num(l.qty));
      if (d.concepto !== "Venta accesorio" && lines.some((l) => !l._lock)) {
        d.invLines = [];
      }
      if (d.concepto === "Venta accesorio") {
        await invLoad(true).catch(() => {});
        const sede = ctx.sede || "MED";
        const need = {};
        for (const l of lines.filter((l) => !l._lock)) {
          if (num(l.qty) !== Math.round(num(l.qty)))
            return (
              toast(
                T("Las cantidades deben ser enteras", "Whole quantities only"),
                1,
              ),
              false
            );
          need[l.prod] = (need[l.prod] || 0) + num(l.qty);
        }
        for (const [p, q] of Object.entries(need)) {
          const pr = invProd(p);
          const s = invStock(pr, sede);
          if (q > s) {
            toast(
              `${T("No hay existencia suficiente de", "Not enough stock of")} ${pr ? pr.desc : p} ${T("en", "in")} ${sedeN(sede)} (${T("disp.", "avail.")} ${fmtN(s)})`,
              1,
            );
            return false;
          }
        }
        if (lines.length) {
          d.cantidad = 1;
          d.precio = r2(
            lines.reduce((s, l) => s + num(l.qty) * num(l.precio), 0),
          );
          d.sinIva = d.precio;
          d.total = r2(d.sinIva * (1 + num(d.ivaPct) / 100));
          d.ref =
            d.ref ||
            lines
              .map((l) => (invProd(l.prod) || {}).desc || "")
              .filter(Boolean)
              .join(", ")
              .slice(0, 80);
        }
      }
      return ob ? ob(d, rec, ctx) : d;
    };
    const oa = M.afterSave;
    M.afterSave = async (row, prev, d) => {
      if (oa) await oa(row, prev, d);
      const x = row.data;
      const pend = (x.invLines || []).filter(
        (l) => l.prod && num(l.qty) && !l._lock,
      );
      if (!pend.length || x.concepto !== "Venta accesorio") return;
      let ok = 0;
      const errs = [];
      for (const l of pend) {
        const { data: mv, error } = await SB.from("movements")
          .insert({
            type: "venta",
            product_id: l.prod,
            loc: row.sede || "MED",
            qty: num(l.qty),
            data: {
              source: "ingresos",
              ingresoId: row.id,
              unitSet: num(l.precio),
              customer: x.cliente || "",
              note:
                T(
                  "Venta registrada en Ventas e ingresos",
                  "Sale recorded in income",
                ) + (x.idVenta ? " · " + x.idVenta : ""),
              ivaPct: num(x.ivaPct) || undefined,
            },
          })
          .select()
          .single();
        if (error) {
          errs.push(
            ((invProd(l.prod) || {}).desc || "") + ": " + errMsg(error),
          );
          continue;
        }
        l.mv = mv.id;
        l._lock = true;
        ok++;
      }
      if (ok) {
        if (S.inv) S.inv.stale = true;
        /* Sin este enlace, al editar la venta se descontaría otra vez del inventario */
        const enlazar = () =>
          saveRec(
            "ingresos",
            row,
            Object.assign({}, x, { invLines: x.invLines }),
            row.sede,
            row.ref,
          );
        await enlazar().catch(enlazar);
        toast(
          `${ok} ${T("artículo(s) descontado(s) del inventario", "item(s) deducted from inventory")}`,
        );
      }
      if (errs.length)
        toast(
          T("No se pudo descontar del inventario: ", "Inventory error: ") +
            errs.join(" · "),
          1,
        );
    };
    const _del = delRec;
    setDelRec(async (mod, id) => {
      if (mod === "ingresos") {
        const r = (S.cache.ingresos || []).find((x) => x.id === id);
        for (const l of (r && r.data.invLines) || [])
          if (l.mv) {
            try {
              await voidMv(
                l.mv,
                T("Venta eliminada en Ventas e ingresos", "Sale deleted"),
              );
            } catch (e) {
              toast(
                T(
                  "La cantidad vendida no volvió al inventario; corrígela a mano: ",
                  "Sold quantity was not returned to stock; fix it manually: ",
                ) + errMsg(e),
                1,
              );
            }
          }
        if (S.inv) S.inv.stale = true;
      }
      return _del(mod, id);
    });
  })();
}

export { invSaleOpts, installIngresosVentaAccesorios };
