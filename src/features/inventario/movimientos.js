import { staffName } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  $$,
  debounce,
  errMsg,
  esc,
  fd,
  fdl,
  fdt,
  fmtN,
  iso,
  money,
  norm,
  num,
  plateH,
  sedeN,
  today,
} from "../../core/utils.js";
import { invProd } from "./datos.js";
import { activarPaginador, paginar } from "../../ui/paginacion.js";

/* ===== Movimientos del inventario ===== */
const LIMITE = 400;

const TIPOS = () => ({
  consumo: [T("Consumo", "Shop use"), "amber"],
  venta: [T("Venta", "Sale"), "green"],
  entrada: [T("Entrada", "Receipt"), "blue"],
  traslado: [T("Traslado", "Transfer"), ""],
  ajuste: [T("Ajuste", "Adjustment"), ""],
  reporte: [T("Reporte", "Report"), "red"],
});

const nombre = (m) =>
  (m.data || {}).pdesc || invProd(m.product_id)?.desc || m.product_id || "";

const detalle = (m) => {
  const d = m.data || {};
  return [
    d.fecha ? T("Fecha real ", "Actual date ") + fd(d.fecha) : "",
    d.customer,
    d.total ? money(d.total) : "",
    d.supplier,
    d.reason,
    d.note,
    d.subject,
  ]
    .filter(Boolean)
    .join(" · ");
};

/* Un traslado solo suma o resta cuando se mira desde una de las dos sedes */
function cantidad(m) {
  const n = num(m.qty);
  const signo =
    m.type === "entrada" || m.type === "ajuste"
      ? 1
      : m.type === "venta" || m.type === "consumo"
        ? -1
        : m.type === "traslado" && S.sede !== "ALL"
          ? m.to_loc === S.sede
            ? 1
            : -1
          : 0;
  const v = signo ? n * signo : n;
  return `<b class="${signo && !m.void ? (v < 0 ? "iv-men" : "iv-mas") : ""}">${signo && v > 0 ? "+" : ""}${fmtN(v)}</b>`;
}

const celda = (l, h, c = "") =>
  `<td data-l="${l}" class="${c}${h ? "" : " sin"}">${h}</td>`;

/* producto: muestra de qué artículo es cada uno. dias: los agrupa por día. */
function movTable(mv, { producto = false, dias = false } = {}) {
  if (!mv.length)
    return `<p class="muted small">${T("Sin movimientos", "No movements")}</p>`;
  const TY = TIPOS();
  let ultimo = "";
  const filas = mv.map((m) => {
    const [t, color] = TY[m.type] || [esc(m.type), ""];
    const d = m.data || {};
    const dia = iso(new Date(m.at));
    const sep =
      dias && dia !== ultimo
        ? `<tr class="iv-gr"><th colspan="7" scope="colgroup">${esc(dia === today() ? T("Hoy, ", "Today, ") + (S.lang === "en" ? fdl(dia) : fdl(dia).toLowerCase()) : fdl(dia))}</th></tr>`
        : "";
    ultimo = dia;
    const n = esc(nombre(m));
    return `${sep}<tr class="${m.void ? "iv-anu" : ""}" ${producto && invProd(m.product_id) ? `data-pid="${esc(m.product_id)}"` : ""}>${
      producto
        ? `<td class="iv-ar">${invProd(m.product_id) ? `<button type="button" class="iv-n">${n}</button>` : `<b>${n}</b>`}</td>`
        : ""
    }${celda(T("Tipo", "Type"), `<span class="pill ${color}">${t}</span>${m.void ? ` <span class="pill red">${T("Anulado", "Voided")}</span>` : ""}`)}${celda(T("Cantidad", "Qty"), cantidad(m), "num")}${celda(T("Sede", "Location"), esc(sedeN(m.loc)) + (m.to_loc ? " → " + esc(sedeN(m.to_loc)) : ""))}${celda(T("Detalle", "Detail"), `${d.plate ? plateH(d.plate) + " " : ""}${esc(detalle(m))}${m.void && m.void_reason ? `<div class="muted">${esc(m.void_reason)}</div>` : ""}`, "small")}${celda(T("Usuario", "User"), esc(staffName(m.staff_email)), "small")}${celda(dias ? T("Hora", "Time") : T("Fecha", "Date"), dias ? fdt(m.at).slice(-5) : fdt(m.at), "small nw")}</tr>`;
  });
  return `<div class="tbl-wrap"><table class="tbl iv-t"><thead><tr>${producto ? `<th>${T("Artículo", "Item")}</th>` : ""}<th>${T("Tipo", "Type")}</th><th class="num">${T("Cantidad", "Qty")}</th><th>${T("Sede", "Location")}</th><th>${T("Detalle", "Detail")}</th><th>${T("Usuario", "User")}</th><th>${dias ? T("Hora", "Time") : T("Fecha", "Date")}</th></tr></thead><tbody>${filas.join("")}</tbody></table></div>`;
}

function leerMovs() {
  let q = SB.from("movements")
    .select("*")
    .order("at", { ascending: false })
    .limit(LIMITE);
  if (S.sede !== "ALL") q = q.or(`loc.eq.${S.sede},to_loc.eq.${S.sede}`);
  return q;
}

function invMovs(el, st, { data, error }) {
  if (error) {
    el.innerHTML = `<div class="notice red">${ic("alert")}<div>${esc(errMsg(error))}</div></div>`;
    return;
  }
  const mv = data || [];
  const TY = TIPOS();
  el.innerHTML = `<div class="iv-es" role="group" aria-label="${T("Tipo de movimiento", "Movement type")}" data-mtipos></div>
  <div class="toolbar"><div class="search">${ic("search")}<input data-mq aria-label="${T("Buscar movimiento", "Search movements")}" placeholder="${T("Artículo, placa, cliente, usuario…", "Item, plate, customer, user…")}" value="${esc(st.mq)}"></div><span class="small muted" role="status" data-mres></span></div><div data-mlista></div>`;
  const pintar = () => {
    const q = norm(st.mq).trim();
    const hay = mv.filter(
      (m) =>
        !q ||
        norm(
          [
            nombre(m),
            invProd(m.product_id)?.code,
            (m.data || {}).plate,
            detalle(m),
            staffName(m.staff_email),
          ].join(" "),
        ).includes(q),
    );
    const L = hay.filter((m) => !st.mt || m.type === st.mt);
    const chip = (k, l, n) =>
      `<button type="button" data-mt="${k}" aria-pressed="${st.mt === k}" ${n || !k || st.mt === k ? "" : "disabled"}>${l} <b>${fmtN(n)}</b></button>`;
    $("[data-mtipos]", el).innerHTML =
      chip("", T("Todos", "All"), hay.length) +
      Object.entries(TY)
        .map(([k, [l]]) => chip(k, l, hay.filter((m) => m.type === k).length))
        .join("");
    $("[data-mres]", el).textContent =
      `${fmtN(L.length)} ${L.length === 1 ? T("movimiento", "movement") : T("movimientos", "movements")}${mv.length >= LIMITE ? ` · ${T(`se muestran los últimos ${LIMITE}`, `showing the latest ${LIMITE}`)}` : ""}`;
    const pg = paginar("inventario-mov", L);
    $("[data-mlista]", el).innerHTML = L.length
      ? movTable(pg.filas, { producto: true, dias: true }) + pg.html
      : `<div class="card empty">${mv.length ? T("Ningún movimiento coincide con la búsqueda.", "No movements match.") : T("Aún no hay movimientos registrados.", "No movements recorded yet.")}</div>`;
    activarPaginador(el, "inventario-mov", pintar);
  };
  pintar();
  $("[data-mq]", el).oninput = debounce((e) => {
    st.mq = e.target.value;
    pintar();
  }, 200);
  $("[data-mtipos]", el).onclick = (e) => {
    const b = e.target.closest("[data-mt]");
    if (!b) return;
    st.mt = st.mt === b.dataset.mt ? "" : b.dataset.mt;
    pintar();
    $$("[data-mt]", el)
      .find((x) => x.dataset.mt === b.dataset.mt)
      ?.focus({ preventScroll: true });
  };
}

export { invMovs, leerMovs, movTable };
