import { LS } from "../../core/storage.js";
import { MODS } from "../../core/registro.js";
import { T, tr } from "../../core/i18n.js";
import { curYM, esc, money, monthName, today } from "../../core/utils.js";
import {
  ROJO,
  columnas,
  ejeMes,
  finVentana,
  mesesHasta,
  ponerGraficas,
  promedio,
  ranking,
} from "../../ui/graficas.js";

const LS_ABIERTO = "csf_gas_analisis";
const abierto = () => {
  const v = LS.getItem(LS_ABIERTO);
  return v ? v === "1" : window.innerWidth > 640;
};

const valor = (r) => MODS.gastos.periodSum(r.data).t;
const fecha = (r) => String(r.data.fecha || "");
const suma = (L) => L.reduce((s, r) => s + valor(r), 0);

function agrupar(L, k) {
  const m = {};
  for (const r of L) {
    const c = String(r.data[k] || "").trim() || "—";
    (m[c] = m[c] || []).push(r);
  }
  return m;
}

/* rows: lo que muestra la lista · base: lo mismo sin el periodo, para la tendencia y comparar */
function gastosGraficas({ st, rows, base }) {
  if (!base.length) return "";
  ponerGraficas();
  const mes = st.pm === "mes" ? st.month : "";
  const fin =
    st.pm === "anio" && st.year ? `${st.year}-12` : finVentana(mes || "");
  const pts = mesesHasta(fin, 12).map((m, i) => {
    const L = base.filter((r) => fecha(r).startsWith(m)),
      v = suma(L);
    return {
      ...ejeMes(m, i),
      futuro: m > curYM(),
      on: m === mes,
      v: [v],
      tip: `${monthName(m)}\n${money(v)} · ${L.length} ${T("registros", "records")}`,
    };
  });
  const prom = promedio(pts);
  const ver = pts.find((p) => p.on);
  let lee = "";
  if (ver && ver.v[0] && prom && !ver.parcial) {
    const p = Math.round((ver.v[0] / prom - 1) * 100);
    lee = `${T("El mes elegido está", "The selected month is")} <b>${p ? `${Math.abs(p)}% ${p > 0 ? T("por encima", "above") : T("por debajo", "below")}` : T("en línea", "in line with")}</b> ${p ? T("del promedio.", "the average.") : T("con el promedio.", "the average.")} `;
  }
  /* El mes en curso se compara con los mismos días del anterior */
  const previo = mes ? mesesHasta(mes, 2)[0] : "",
    corte = mes === curYM() ? today().slice(8) : "31",
    ant = previo
      ? base.filter(
          (r) => fecha(r).startsWith(previo) && fecha(r).slice(8, 10) <= corte,
        )
      : [];
  const lista = (titulo, k, attr, elegido, txt) => {
    const antes = ant.length ? agrupar(ant, k) : null;
    return `<div class="card pad"><h3 style="margin-bottom:4px">${titulo}</h3>${ranking(
      Object.entries(agrupar(rows, k))
        .map(([c, L]) => ({
          k: c === "—" ? "" : c,
          t: `${esc(txt(c))} <small>· ${L.length}</small>`,
          v: suma(L),
          antes: antes ? suma(antes[c] || []) : null,
          on: c === elegido,
        }))
        .sort((a, b) => b.v - a.v),
      { attr, inv: 1, max: 7, c: ROJO },
    )}</div>`;
  };
  return `<details class="pleg" data-gasan ${abierto() ? "open" : ""}><summary>${T("Análisis de los gastos", "Expense analysis")}</summary><div class="card pad" style="margin-bottom:10px"><h3>${T("Gastos mes a mes", "Expenses month by month")}${st.q || st.status ? ` <span class="pill amber">${T("según el filtro", "filtered")}</span>` : ""}</h3><p class="gx-lee">${lee}${T("Toca un mes para abrirlo.", "Tap a month to open it.")}</p>${columnas(pts, { series: [{ n: T("Gastos", "Expenses"), c: ROJO }], attr: "gasmes", ref: prom ? { v: prom, n: T("Promedio mensual", "Monthly average") } : null })}</div>${ant.length ? `<p class="gx-lee">${T("▲ rojo: se gastó más; ▼ verde: se gastó menos, frente a", "Red ▲: spent more; green ▼: spent less, vs.")} ${corte === "31" ? "" : `${T("los días 1 a", "days 1 to")} ${+corte} ${T("de", "of")} `}<b>${esc(monthName(previo))}</b>.</p>` : ""}<div class="grid g2" style="margin-bottom:10px;align-items:start">${lista(T("En qué se gasta", "What it is spent on"), "tipo", "gastipo", st.status, tr)}${lista(T("A quién se le paga más", "Who is paid the most"), "proveedor", "gasprov", st.q, (c) => c)}</div></details>`;
}

/* Clic en una gráfica: cambia el filtro de la lista. true si hay que repintar. */
function gastosClic(e, st) {
  const s = e.target.closest("[data-gasan] > summary");
  if (s) {
    LS.setItem(LS_ABIERTO, s.parentElement.open ? "0" : "1");
    return false;
  }
  const b = e.target.closest("[data-gasmes],[data-gastipo],[data-gasprov]");
  if (!b) return false;
  const { gasmes, gastipo, gasprov } = b.dataset;
  if (gasmes) Object.assign(st, { pm: "mes", month: gasmes });
  else if (gastipo) st.status = st.status === gastipo ? "" : gastipo;
  else if (gasprov) st.q = st.q === gasprov ? "" : gasprov;
  else return false;
  return true;
}

export { gastosClic, gastosGraficas };
