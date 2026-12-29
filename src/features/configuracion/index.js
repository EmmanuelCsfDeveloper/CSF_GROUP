import { saveCfg } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { S } from "../../core/state.js";
import {
  $,
  $$,
  DOWL,
  errMsg,
  esc,
  sedeN,
  toast,
  unaVez,
} from "../../core/utils.js";
import { computeAlerts } from "../alertas/index.js";

/* ================= CONFIG ================= */
function viewConfig(el) {
  const c = S.cfg;
  c.pyp = c.pyp || {};
  c.impVence = c.impVence || {};
  const pyp = (s) => {
    const p = c.pyp[s] || {};
    return `<div class="card pad" style="margin-bottom:10px"><h3>${T("Pico y placa", "Plate restriction")} · ${sedeN(s)}</h3><p class="small muted">${T("Para motos se usa el primer número de la placa (ej. ABC12D → 1). Actualízalo cada semestre con la imagen oficial de la Secretaría de Movilidad. Escribe en cada día los dígitos restringidos, separados por coma.", "For motorcycles the first digit of the plate is used (e.g. ABC12D → 1). Update it each semester with the official transit authority chart. Enter the restricted digits per day, comma separated.")}</p>
   <form class="form" data-pyp="${s}"><div class="f w2"><label class="chk"><input type="checkbox" data-on ${p.on ? "checked" : ""}> ${T("Activo", "Active")}</label></div><div class="f w2"><label>${T("Vigente desde", "Valid from")}</label><input type="date" data-desde value="${esc(p.desde || "")}"></div><div class="f w2"><label>${T("Vigente hasta", "Valid until")}</label><input type="date" data-hasta value="${esc(p.hasta || "")}"></div>
   <div class="f w2"><label>${T("Dígito", "Digit")}</label><select data-rule><option value="first" ${p.rule !== "last" ? "selected" : ""}>${T("Primer número de la placa", "First digit")}</option><option value="last" ${p.rule === "last" ? "selected" : ""}>${T("Último número", "Last digit")}</option></select></div><div class="f w4"><label>${T("Horario", "Hours")}</label><input data-hor value="${esc(p.horario || "")}" placeholder="5:00 a. m. – 8:00 p. m."></div>
   ${[1, 2, 3, 4, 5, 6].map((d) => `<div class="f w1"><label>${DOWL()[d]}</label><input data-day="${d}" value="${esc((p.days || {})[d] || "")}" placeholder="1, 7"></div>`).join("")}
   <div class="f w6"><label>${T("Festivos sin pico y placa (AAAA-MM-DD separados por coma)", "Holidays without restriction (YYYY-MM-DD, comma separated)")}</label><input data-fest value="${esc(p.festivos || "")}"></div></form></div>`;
  };
  el.innerHTML = `<div class="page-h"><div><p>${T("Parámetros generales del sistema.", "General system settings.")}</p></div><button class="btn pri" data-save>${ic("check", 16)} ${T("Guardar configuración", "Save settings")}</button></div>${pyp("MED")}${pyp("BOG")}
  <div class="card pad"><h3>${T("Impuesto vehicular", "Vehicle tax")}</h3><p class="small muted">${T("Fecha límite general por sede (se usa cuando la moto no tiene fecha propia). La alerta sale 8 días antes si el impuesto del año no está marcado como pagado.", "General deadline per location (used when a bike has no specific date). Alert shows 8 days ahead if this year’s tax is not marked as paid.")}</p><div class="form"><div class="f w3"><label>Medellín</label><input type="date" data-imp="MED" value="${esc(c.impVence.MED || "")}"></div><div class="f w3"><label>Bogotá</label><input type="date" data-imp="BOG" value="${esc(c.impVence.BOG || "")}"></div></div></div>`;
  $("[data-save]", el).onclick = unaVez(async () => {
    for (const f of $$("[data-pyp]", el)) {
      const s = f.dataset.pyp;
      const days = {};
      $$("[data-day]", f).forEach((i) => {
        if (i.value.trim()) days[i.dataset.day] = i.value.trim();
      });
      c.pyp[s] = {
        on: $("[data-on]", f).checked,
        desde: $("[data-desde]", f).value,
        hasta: $("[data-hasta]", f).value,
        rule: $("[data-rule]", f).value,
        horario: $("[data-hor]", f).value,
        days,
        festivos: $("[data-fest]", f).value,
      };
    }
    $$("[data-imp]", el).forEach((i) => (c.impVence[i.dataset.imp] = i.value));
    try {
      /* S.cfg pudo reemplazarse por un cambio en vivo mientras se editaba */
      S.cfg = Object.assign({}, S.cfg, { pyp: c.pyp, impVence: c.impVence });
      await saveCfg();
      toast(T("Configuración guardada", "Settings saved"));
      computeAlerts();
    } catch (e) {
      toast(errMsg(e), 1);
    }
  });
}

export { viewConfig };
