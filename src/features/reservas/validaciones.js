import { motoBy } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { S } from "../../core/state.js";
import { $, esc, fd, fdl } from "../../core/utils.js";
import { pypDates } from "../motos/pico-y-placa.js";
import { RES_ACTIVE } from "./modulo.js";

function resIssues(d, sede, rec) {
  const all = (S.cache.reservas || []).filter(
    (r) =>
      r.sede === sede &&
      (!rec || r.id !== rec.id) &&
      r.data.placa === d.placa &&
      RES_ACTIVE(r.data) &&
      r.data.estado !== "Finalizada",
  );
  const conf =
    d.placa && d.fRec && d.fDev
      ? all.filter(
          (r) =>
            r.data.fRec <= d.fDev &&
            d.fRec <= r.data.fDev &&
            !(
              r.data.fDev === d.fRec &&
              (r.data.hDev || "00:00") <= (d.hRec || "23:59")
            ) &&
            !(
              r.data.fRec === d.fDev &&
              (d.hDev || "00:00") <= (r.data.hRec || "23:59")
            ),
        )
      : [];
  const pyp = d.placa && d.fRec ? pypDates(d.placa, d.fRec, d.fDev, sede) : [];
  const m = motoBy(d.placa);
  const estado =
    m && !["Disponible", "En venta"].includes(m.estado) ? m.estado : "";
  return { conf, pyp, estado };
}

function resCheck(d, ctx, form) {
  let box = $("[data-resbox]", form);
  if (!box) {
    box = document.createElement("div");
    box.className = "f w6";
    box.dataset.resbox = 1;
    const ref = $('[data-wrap="placa"]', form);
    ref.parentNode.insertBefore(box, ref);
  }
  if (!d.placa || !d.fRec) {
    box.innerHTML = "";
    return;
  }
  const { conf, pyp, estado } = resIssues(d, ctx.sede, ctx.rec);
  let h = "";
  if (!motoBy(d.placa))
    h += `<div class="notice red">${ic("alert")}<div>${T("La placa no existe en el inventario de motos.", "This plate is not in the motorcycle inventory.")}</div></div>`;
  if (conf.length)
    h += `<div class="notice red">${ic("alert")}<div><b>${T("Cruce de fechas:", "Date overlap:")}</b> ${conf.map((c) => `${esc(c.data.cliente)} (${fd(c.data.fRec)} → ${fd(c.data.fDev)})`).join("; ")}</div></div>`;
  if (pyp.length)
    h += `<div class="notice">${ic("alert")}<div><b>${T("Pico y placa", "Plate restriction")}</b> ${T("para esta moto el", "for this bike on")}: ${pyp.map((x) => fdl(x)).join(", ")}. ${T("Puedes reservar; quedará anotado en las novedades.", "You can still book; it will be noted.")}</div></div>`;
  if (estado)
    h += `<div class="notice">${ic("info")}<div>${T("Estado actual de la moto:", "Current bike status:")} <b>${esc(tr(estado))}</b></div></div>`;
  if (!h && motoBy(d.placa) && d.fDev)
    h = `<div class="notice blue">${ic("check")}<div>${T("Moto disponible en esas fechas.", "Bike available on those dates.")}</div></div>`;
  box.innerHTML = h;
}

export { resIssues, resCheck };
