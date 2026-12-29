import { T } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { $ } from "../../core/utils.js";
import { viewGastosEmp } from "./por-empresa.js";
import { viewViajes } from "../viajes/vista.js";

/* Gastos y costos con pestaña de viajes */
async function viewGastosTabs(el) {
  const st =
    S.params.gtab || (S.params.gtab = { t: lvl("gastos") >= 1 ? "g" : "v" });
  if (lvl("gastos") < 1) st.t = "v";
  if (lvl("viajes") < 1) st.t = "g";
  const tabs = [];
  if (lvl("gastos") >= 1)
    tabs.push(["g", T("Costos y gastos", "Costs & expenses")]);
  if (lvl("viajes") >= 1)
    tabs.push(["v", T("Viajes empresariales", "Business trips")]);
  el.innerHTML = `${tabs.length > 1 ? `<div class="seg" style="margin-bottom:16px">${tabs.map((t) => `<button data-gt="${t[0]}" class="${st.t === t[0] ? "on" : ""}">${t[1]}</button>`).join("")}</div>` : ""}<div data-gx></div>`;
  const gx = $("[data-gx]", el);
  el.onclick = (e) => {
    const b = e.target.closest("[data-gt]");
    if (b && b.parentNode.parentNode === el) {
      st.t = b.dataset.gt;
      viewGastosTabs(el);
    }
  };
  el.onchange = null;
  if (st.t === "v") return viewViajes(gx);
  return viewGastosEmp(gx);
}

export { viewGastosTabs };
