import { delRec, load, saveRec, setDelRec } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { $, errMsg, num, r2, toast, today } from "../../core/utils.js";
import { cajaById, cajaOpts } from "../caja/modulo.js";

/* ===== Ventas e ingresos: efectivo a caja menor (opcional) ===== */
const ingTot = (d) =>
  num(d.total) ||
  r2(num(d.cantidad || 1) * num(d.precio) * (1 + num(d.ivaPct) / 100));

async function ingCajaSync(row) {
  const d = row.data;
  if (lvl("caja") < 2) return;
  await load("caja");
  const link = d.cajaMovId
    ? (S.cache.caja || []).find((x) => x.id === d.cajaMovId)
    : null;
  const want = d.pago === "Efectivo" && d.aCaja === "Sí" && d.cajaSel;
  try {
    if (want) {
      const cj = cajaById(d.cajaSel);
      if (!cj) return;
      const cd = {
        cajaId: cj.id,
        fecha: d.fecha || today(),
        tipo: "Ingreso",
        valor: ingTot(d),
        clase: "Otro ingreso",
        concepto: `${tr(d.concepto || T("Venta", "Sale"))}${d.cliente ? " · " + d.cliente : ""}${d.placa ? " · " + d.placa : ""}`,
        tercero: d.cliente || "",
        responsable: S.me.email,
        justificacion:
          T("Efectivo de Ventas e ingresos", "Cash from Sales & income") +
          (d.idVenta ? " · " + d.idVenta : ""),
        ingresoId: row.id,
      };
      if (link) {
        if (
          link.data.cajaId !== cd.cajaId ||
          num(link.data.valor) !== cd.valor ||
          link.data.fecha !== cd.fecha ||
          link.data.concepto !== cd.concepto
        )
          await saveRec(
            "caja",
            link,
            Object.assign({}, link.data, cd),
            cj.sede,
            null,
          );
      } else {
        const c = await saveRec("caja", null, cd, cj.sede, null);
        await saveRec(
          "ingresos",
          row,
          Object.assign({}, d, { cajaMovId: c.id }),
          row.sede,
          row.ref,
        );
        toast(
          T(
            `Efectivo sumado a ${cj.data.nombre}`,
            `Cash added to ${cj.data.nombre}`,
          ),
        );
      }
    } else if (link) {
      await delRec("caja", link.id).catch(() => {});
      await saveRec(
        "ingresos",
        row,
        Object.assign({}, d, { cajaMovId: "" }),
        row.sede,
        row.ref,
      );
    }
  } catch (e) {
    toast(
      T(
        "El ingreso se guardó, pero no se pudo registrar en la caja menor: ",
        "Income saved, but petty cash failed: ",
      ) + errMsg(e),
      1,
    );
  }
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosCajaMenor() {
  (function () {
    const M = MODS.ingresos;
    const i = M.fields.findIndex((f) => f.k === "pago");
    M.fields.splice(
      i + 1,
      0,
      {
        k: "aCaja",
        l: [
          "¿Ingresar este efectivo a una caja menor?",
          "Add this cash to a petty cash box?",
        ],
        t: "sel",
        opts: () => [
          [
            "No",
            T(
              "No, solo queda como ingreso del mes",
              "No, only as monthly income",
            ),
          ],
          ["Sí", T("Sí, sumarlo a la caja menor", "Yes, add to petty cash")],
        ],
        def: "No",
        w: 3,
        show: (d) => d.pago === "Efectivo" && lvl("caja") >= 2,
      },
      {
        k: "cajaSel",
        l: ["Caja menor", "Petty cash box"],
        t: "sel",
        opts: () => cajaOpts(),
        w: 3,
        show: (d) =>
          d.pago === "Efectivo" && d.aCaja === "Sí" && lvl("caja") >= 2,
      },
    );
    const op = M.prepare;
    M.prepare = async () => {
      if (op) await op();
      if (lvl("caja") >= 1) {
        await load("cajas");
        await load("caja");
      }
    };
    const oc = M.onChange;
    M.onChange = (d, form, ctx) => {
      if (oc) oc(d, form, ctx);
      const s = $('[data-k="cajaSel"]', form);
      if (s && !s.value) {
        const sd = (ctx && ctx.sede) || ($("[data-sede]", form) || {}).value;
        const c = (S.cache.cajas || []).find(
          (x) =>
            x.sede === sd && x.data.activa !== "No" && x.data.privada !== "Sí",
        );
        if (c) s.value = c.id;
      }
    };
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      if (d.pago === "Efectivo" && d.aCaja === "Sí" && !d.cajaSel) {
        toast(
          T(
            "Elige la caja menor donde entra el efectivo",
            "Choose the petty cash box",
          ),
          1,
        );
        return false;
      }
      if (d.pago !== "Efectivo") d.aCaja = "No";
      return ob ? ob(d, rec, ctx) : d;
    };
    const oa = M.afterSave;
    M.afterSave = async (row, prev, d) => {
      if (oa) await oa(row, prev, d);
      await ingCajaSync(row);
    };
  })();

  (function () {
    const _del = delRec;
    setDelRec(async (mod, id) => {
      let link = null;
      if (mod === "ingresos") {
        const r = (S.cache.ingresos || []).find((x) => x.id === id);
        link = r && r.data.cajaMovId;
      }
      const res = await _del(mod, id);
      if (link) {
        try {
          await _del("caja", link);
        } catch (e) {
          toast(
            T(
              "El ingreso se eliminó, pero su movimiento de caja menor no; elimínalo en Cajas menores: ",
              "Income deleted, but its petty cash entry was not; delete it there: ",
            ) + errMsg(e),
            1,
          );
        }
      }
      return res;
    });
  })();
}

export { ingTot, ingCajaSync, installIngresosCajaMenor };
