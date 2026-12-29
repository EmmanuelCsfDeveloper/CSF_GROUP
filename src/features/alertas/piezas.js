import { TRAMOS, diasDe, tramoDe } from "./agrupar.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { S } from "../../core/state.js";
import { esc, fd, fdt, fmtN, iso, money, plateH } from "../../core/utils.js";
import { espWa } from "../reservas/lista-espera.js";

/* Piezas de alertas que comparten la pantalla, la ventana del mediodía e Inicio. */

/* Una confirmación vale hasta el siguiente mediodía. */
const cycleKey = () => {
  const n = new Date();
  if (n.getHours() < 12) n.setDate(n.getDate() - 1);
  return iso(n);
};
const hastaCuando = () =>
  new Date().getHours() < 12
    ? T("hoy al mediodía", "noon today")
    : T("mañana al mediodía", "noon tomorrow");
const recibida = (a) => S.acks[a.key + "|" + cycleKey()];

const alertas = (n) =>
  `${fmtN(n)} ${n === 1 ? T("alerta", "alert") : T("alertas", "alerts")}`;

/* ---------- Franja de tiempo ---------- */
const TRAMO_N = () => ({
  mas30: T("Más de 30 días", "Over 30 days"),
  a30: T("8 a 30 días", "8 to 30 days"),
  a7: T("1 a 7 días", "1 to 7 days"),
  hoy: T("Hoy", "Today"),
  prox: T("Próximas", "Upcoming"),
});

function franja(lista, { b }) {
  const n = Object.fromEntries(TRAMOS.map((t) => [t, 0]));
  for (const a of lista) n[tramoDe(diasDe(a))]++;
  const nombre = TRAMO_N();
  return `<div class="al-fr" role="group" aria-label="${T("Alertas por fecha", "Alerts by date")}"><span class="al-eje">${T("Atrasadas", "Overdue")}</span>${TRAMOS.map(
    (t) =>
      `<button type="button" class="${t}" data-alb="${t}" aria-pressed="${b === t}" ${n[t] || b === t ? "" : "disabled"}><span><b>${fmtN(n[t])}</b><small>${nombre[t]}</small></span></button>`,
  ).join("")}</div>`;
}

/* ---------- Filas ---------- */
function sello(a) {
  const n = diasDe(a);
  if (!n) return `<b>${T("HOY", "TODAY")}</b>`;
  const d = Math.abs(n) === 1 ? T("día", "day") : T("días", "days");
  return n < 0
    ? `<b>${fmtN(-n)}</b><small>${d}</small>`
    : `<small>${T("en", "in")}</small><b>${fmtN(n)}</b><small>${d}</small>`;
}

/* tipo: la lista mezcla asuntos y cada fila dice el suyo. persona: el grupo ya dice de quién es,
   así que la fila se titula con el asunto. */
function fila(a, { tipo, persona, sinFecha }) {
  const r = recibida(a);
  const n = diasDe(a);
  const quien = a.quien || a.placa || a.tipo;
  const titulo = persona ? a.tipo : a.quien;
  const nota = [tipo && a.tipo, a.nota].filter(Boolean).join(" · ");
  const wa = espWa(
    a.tel,
    T(
      `Hola ${a.quien || ""}, te escribimos de CSF.`,
      `Hello ${a.quien || ""}, this is CSF.`,
    ),
  );
  return `<div class="al ${tramoDe(n)}${r ? " ya" : ""}"><button type="button" class="al-ir" data-go="${esc(a.key)}"><span class="al-d">${sello(a)}</span><span class="al-q"><span class="al-n">${a.placa ? plateH(a.placa) : ""}${titulo ? `<b>${esc(titulo)}</b>` : ""}</span><span class="al-o">${esc(nota)}${n && !sinFecha ? `<i>${nota ? " · " : ""}${fd(a.due)}</i>` : ""}</span></span>${a.valor ? `<b class="al-v">${money(a.valor)}</b>` : ""}</button>${
    wa
      ? `<a class="al-b wa" href="${esc(wa)}" target="_blank" rel="noopener" aria-label="WhatsApp: ${esc(quien)}" title="WhatsApp"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 21l1.7-5A9 9 0 1 1 8 19.3zM9 8.5c0 4 2.5 6.5 6.5 6.5"/></svg></a>`
      : ""
  }${
    r
      ? `<span class="al-ok">✓ ${esc(fdt(r.data.at).slice(-5))}</span>`
      : a.sev === "low"
        ? ""
        : `<button type="button" class="al-b ack" data-ack="${esc(a.key)}" aria-label="${T("Confirmar recibida", "Acknowledge")}: ${esc(a.tipo)}, ${esc(quien)}">✓ <span>${T("Recibida", "Got it")}</span></button>`
  }</div>`;
}

const filas = (lista, o = {}) =>
  `<div class="al-l">${lista.map((a) => fila(a, o)).join("")}</div>`;

/* ---------- Grupos ---------- */
const masVieja = (g) =>
  g.peor < 0
    ? `${g.items.length > 1 ? T("la más vieja, ", "oldest, ") : ""}${fmtN(-g.peor)} ${g.peor === -1 ? T("día", "day") : T("días", "days")}`
    : "";
const detalleGrupo = (g) =>
  [alertas(g.items.length), masVieja(g), g.valor ? money(g.valor) : ""]
    .filter(Boolean)
    .join(" · ");

/* En la ventana: un renglón por asunto en vez de cientos de filas */
const grupoResumido = (g) =>
  `<div class="al-gr"><button type="button" class="al-ir" data-alt="${esc(g.k)}">${ic(g.items[0].icon, 17)}<span class="al-q"><b>${esc(tr(g.k))}</b><span class="al-o">${detalleGrupo(g)}</span></span></button>${g.confirmables ? `<button type="button" class="al-b ack" data-ackg="${esc(g.k)}" aria-label="${T("Confirmar recibidas", "Acknowledge")}: ${esc(g.k)}">✓ <span>${T("Recibidas", "Got them")}</span></button>` : ""}</div>`;

const alDia = () =>
  `<div class="empty al-dia"><b>${T("Todo revisado", "All reviewed")}</b><p>${T("No queda ninguna alerta por confirmar.", "Nothing left to acknowledge.")}</p></div>`;

export {
  cycleKey,
  hastaCuando,
  recibida,
  alertas,
  TRAMO_N,
  franja,
  filas,
  detalleGrupo,
  grupoResumido,
  alDia,
};
