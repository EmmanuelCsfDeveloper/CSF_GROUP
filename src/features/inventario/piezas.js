import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { can, isSuper } from "../../core/permissions.js";
import { $ } from "../../core/utils.js";
import { seConsume, seVende } from "./filtros.js";
import estilos from "../../styles/inventario.css?inline";

/* La ficha también se abre desde la hoja de vida: cada pantalla se asegura de tenerlos */
function ponerEstilos() {
  if ($("#iv-css")) return;
  const css = document.createElement("style");
  css.id = "iv-css";
  css.textContent = estilos;
  document.head.appendChild(css);
}

/* Marca de una sede con problemas; si está bien no se dice nada */
const estadoH = (e) =>
  e === "out"
    ? `<span class="pill red">${T("Agotado", "Out")}</span>`
    : e === "low"
      ? `<span class="pill amber">${T("Bajo", "Low")}</span>`
      : "";

/* Botones para registrar movimientos según los permisos. Con un artículo, solo los que admite;
   el ajuste se omite a quien ya tiene "Corregir" en la misma ficha. */
function botonesMov(p) {
  return [
    ["consumo", "consume", "wrench", T("Consumo taller", "Shop use")],
    ["venta", "sell", "tag", T("Venta", "Sale")],
    ["entrada", "receive", "dl", T("Entrada", "Receive")],
    ["traslado", "transfer", "swap", T("Traslado", "Transfer")],
    ["ajuste", "adjust", "clip", T("Ajuste / conteo", "Adjust / count")],
  ]
    .filter(
      ([k, permiso]) =>
        can(permiso) &&
        (!p ||
          (k === "consumo"
            ? seConsume(p)
            : k === "venta"
              ? seVende(p)
              : k !== "ajuste" || !isSuper())),
    )
    .map(
      ([k, , icono, l]) =>
        `<button type="button" class="btn${p ? " sm" : ""}" data-mvn="${k}">${ic(icono, 15)} ${l}</button>`,
    )
    .join("");
}

export { botonesMov, estadoH, ponerEstilos };
