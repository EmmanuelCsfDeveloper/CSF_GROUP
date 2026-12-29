import { T } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { diffD, num, toast } from "../../core/utils.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installReservasSincronizacionVenta() {
  /* ===== Reservas sincronizadas con su venta (alquiler directo) o contrato ===== */
  (function () {
    const M = MODS.reservas;
    const F = (k) => M.fields.find((f) => f.k === k);
    const linked = (d) =>
      !!(d.walkin && (d.ingresoId || d.contratoId)) || !!d.contratoId;
    const to = F("total");
    if (to) {
      const oc = to.calc;
      to.calc = (d) =>
        linked(d) && d.total !== undefined && d.total !== "" && d.total !== null
          ? num(d.total)
          : oc(d);
      to.hint = null;
    }
    const i = M.fields.findIndex((f) => f.k === "tarifa");
    if (i >= 0 && !F("diasAlq"))
      M.fields.splice(i + 1, 0, {
        k: "diasAlq",
        l: ["Días de alquiler (según fechas)", "Rental days (by dates)"],
        t: "calc",
        calc: (d) =>
          d.fRec && d.fDev ? Math.max(1, diffD(d.fRec, d.fDev)) : "",
        w: 1,
      });
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      if (
        rec &&
        rec.data.walkin &&
        rec.data.ingresoId &&
        !rec.data.contratoId
      ) {
        const o = rec.data;
        if (num(d.dias) !== num(o.dias) || num(d.tarifa) !== num(o.tarifa))
          toast(
            T(
              "Los días cobrados, la tarifa y el total de un alquiler directo se editan desde su ingreso en Ventas e ingresos; se conservan los del ingreso.",
              "Charged days, rate and total of a direct rental are edited from its income record.",
            ),
          );
        d.dias = o.dias;
        d.tarifa = o.tarifa;
        d.total = o.total;
        d.diasCobrados = o.diasCobrados;
      }
      const r = ob ? await ob(d, rec, ctx) : d;
      if (r && rec && linked(rec.data) && rec.data.total !== undefined) {
        r.total = rec.data.total;
      }
      return r;
    };
    const od = M.detail;
    M.detail = async (rec, el, d, top) => {
      if (od) await od(rec, el, d, top);
      if (d.walkin && d.ingresoId && !d.contratoId) {
        const n = document.createElement("div");
        n.className = "small muted";
        n.style.marginTop = "6px";
        n.innerHTML = T(
          "Los días cobrados, la tarifa y el total vienen del ingreso registrado (el total incluye el IVA). Si necesitas corregirlos, edita el ingreso y la reserva se actualiza sola.",
          "Values come from the income record.",
        );
        el.appendChild(n);
      }
    };
  })();
}

export { installReservasSincronizacionVenta };
