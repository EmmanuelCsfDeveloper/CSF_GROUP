import { T } from "../core/i18n.js";
import { S } from "../core/state.js";
import { $, MES, MON, curYM, esc, money } from "../core/utils.js";
import estilos from "../styles/graficas.css?inline";

/* Gráficas compartidas. Todo se puede leer también con el teclado y sin color: cada columna
   dice su valor al enfocarla y los rankings llevan la cifra escrita. */

/* Dos series: azul lo que entra (o ya está), rojo lo que sale (o falta). Verde y rojo solos
   quedan para "a favor / en contra". */
const AZUL = "var(--blue)",
  ROJO = "var(--red)",
  VERDE = "var(--green)";

function ponerGraficas() {
  if ($("#gx-css")) return;
  const css = document.createElement("style");
  css.id = "gx-css";
  css.textContent = estilos;
  document.head.appendChild(css);
}

/* 1250000 → "1,3 M"; para ejes y etiquetas, donde la cifra completa no cabe */
const corto = (v) => {
  const a = Math.abs(v),
    [n, u] = a >= 999500 ? [a / 1e6, " M"] : a >= 1000 ? [a / 1e3, " k"] : [a];
  return (
    (v < 0 ? "−" : "") +
    n.toLocaleString("es-CO", { maximumFractionDigits: n < 100 && u ? 1 : 0 }) +
    (u || "")
  );
};

/* Escala con marcas redondas que siempre incluye el cero */
function escala(valores, entero) {
  const mx = Math.max(0, ...valores),
    mn = Math.min(0, ...valores),
    bruto = (mx - mn || 1) / 4,
    pot = 10 ** Math.floor(Math.log10(bruto)),
    redondo = [1, 2, 2.5, 5, 10].find((x) => x * pot >= bruto * 0.999) * pot,
    paso = entero ? Math.max(1, Math.ceil(redondo)) : redondo,
    a = Math.floor(mn / paso + 1e-9),
    b = Math.max(Math.ceil(mx / paso - 1e-9), a + 1);
  return {
    min: a * paso,
    max: b * paso,
    marcas: Array.from({ length: b - a + 1 }, (_, i) => (a + i) * paso),
  };
}

/* Los n meses que terminan en `hasta`, del más antiguo al más reciente */
const mesesHasta = (hasta, n) => {
  const [y, m] = hasta.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const t = y * 12 + m - 1 - (n - 1 - i);
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
  });
};

/* Último mes de una ventana de doce: el actual, salvo que el elegido no quepa en ella */
const finVentana = (mes) =>
  !mes || mesesHasta(curYM(), 12).includes(mes) ? curYM() : mes;

/* Mes como punto del eje: el año solo se escribe donde cambia */
const ejeMes = (ym, i) => ({
  k: ym,
  eje: (S.lang === "en" ? MON : MES)[+ym.slice(5) - 1].slice(0, 3),
  sub: !i || ym.endsWith("-01") ? ym.slice(0, 4) : "",
  parcial: ym === curYM(),
});

/* Promedio de los puntos cerrados, desde el primero con datos: ni el mes en curso ni los
   meses anteriores al inicio deben bajarlo. */
function promedio(puntos, i = 0) {
  const ini = puntos.findIndex((p) => p.v[i]),
    L = ini < 0 ? [] : puntos.slice(ini).filter((p) => !p.parcial && !p.futuro);
  return L.length ? L.reduce((s, p) => s + p.v[i], 0) / L.length : 0;
}

/* Columnas. puntos: [{ k, eje, sub, v: [n…], tip, parcial, on }]
   o: series [{ n, c }] · attr (la columna es un botón data-attr="k") · ref { v, n } ·
   apilado · signo (verde/rojo según el valor) · entero (son
   cantidades) · rotulos (la cifra en todas las columnas) · alto · fmt (de ejes y etiquetas) */
function columnas(puntos, o) {
  const { series, attr, ref, apilado, signo, alto = 170, fmt = corto } = o;
  const { entero, rotulos } = o;
  const E = escala(
    puntos
      .flatMap((p) => (apilado ? [p.v.reduce((a, b) => a + b, 0)] : p.v))
      .concat(ref ? [ref.v] : []),
    entero,
  );
  const alt = (v) => ((v - E.min) / (E.max - E.min)) * 100;
  const cero = alt(0);
  /* Con una serie se rotulan el mayor, el menor (si es negativo) y el último; si son pocos, todos */
  const rot = new Set();
  if (series.length === 1) {
    const vs = puntos.map((p) => p.v[0]);
    if (puntos.length <= 7) vs.forEach((v, i) => v && rot.add(i));
    else {
      rot.add(vs.indexOf(Math.max(...vs)));
      if (Math.min(...vs) < 0) rot.add(vs.indexOf(Math.min(...vs)));
      const u = vs.length - 1;
      if (vs[u] && !rot.has(u - 1)) rot.add(u);
    }
  }
  const barra = (ini, fin, c, punta) => {
    const a = Math.min(ini, fin),
      h = Math.abs(fin - ini);
    return h
      ? `<i class="${punta ? (fin < ini ? "neg" : "pos") : ""}" style="bottom:${a}%;height:max(2px,${h}%);background:${c}"></i>`
      : "";
  };
  const col = (p, i) => {
    let b;
    if (apilado) {
      let s = 0;
      const u = p.v.findLastIndex((v) => v);
      b = `<span class="gx-b">${p.v
        .map((v, j) => barra(alt(s), alt((s += v)), series[j].c, j === u))
        .join("")}</span>`;
    } else
      b = p.v
        .map((v, j) => {
          const c = signo ? (v < 0 ? ROJO : VERDE) : series[j].c;
          const r = (rotulos ? v : rot.has(i))
            ? `<em style="${v < 0 ? `top:${100 - alt(v)}%` : `bottom:${alt(v)}%`}">${fmt(v)}</em>`
            : "";
          return `<span class="gx-b">${barra(cero, alt(v), c, 1)}${r}</span>`;
        })
        .join("");
    const cls = `gx-c${p.parcial ? " parcial" : ""}${p.on ? " on" : ""}`,
      tip = esc(p.tip);
    return attr
      ? `<button type="button" class="${cls}" data-${attr}="${esc(p.k)}" data-tip="${tip}" aria-label="${tip}"${p.on ? ' aria-current="true"' : ""}>${b}</button>`
      : `<div class="${cls}" tabindex="0" role="img" data-tip="${tip}" aria-label="${tip}">${b}</div>`;
  };
  const ley = (series.length > 1 ? series : [])
    .map((s) => `<span><i style="background:${s.c}"></i>${s.n}</span>`)
    .concat(
      ref
        ? `<span><i class="raya"></i>${ref.n} <b>${fmt(ref.v)}</b></span>`
        : [],
      puntos.some((p) => p.parcial)
        ? `<span><i class="parcial"></i>${T("En curso", "In progress")}</span>`
        : [],
    );
  return `<div class="gx${puntos.length > 8 ? " muchas" : ""}">${ley.length ? `<div class="gx-ley">${ley.join("")}</div>` : ""}<div class="gx-plot" style="height:${alto}px">${E.marcas
    .map(
      (m) =>
        `<span class="gx-y${m ? "" : " cero"}" style="bottom:${alt(m)}%"><b>${fmt(m)}</b></span>`,
    )
    .join(
      "",
    )}<div class="gx-cols">${puntos.map(col).join("")}</div>${ref ? `<span class="gx-ref" style="bottom:${alt(ref.v)}%"></span>` : ""}</div><div class="gx-x" aria-hidden="true">${puntos
    .map(
      (p) =>
        `<span class="${p.on ? "on" : ""}">${p.eje}${p.sub ? `<small>${p.sub}</small>` : ""}</span>`,
    )
    .join("")}</div></div>`;
}

/* Cambio frente a otro periodo. `inv`: subir es malo (costos) */
function cambio(v, antes, inv) {
  if (antes == null) return "";
  if (!antes)
    return v ? `<span class="gx-d">${T("antes 0", "was 0")}</span>` : "";
  const p = Math.round(((v - antes) / Math.abs(antes)) * 100);
  if (!p) return `<span class="gx-d">=</span>`;
  return `<span class="gx-d ${p > 0 !== !!inv ? "bien" : "mal"}">${p > 0 ? "▲" : "▼"} ${Math.abs(p)}%</span>`;
}

/* Ranking. filas: [{ k, t (html), v, val (html), antes, on }], ya ordenadas.
   Lo que no cabe se suma en "Otros" para que el total siempre cuadre. */
function ranking(filas, o = {}) {
  const { attr, max = 8, c = AZUL, fmt = money, parte = true, signo } = o;
  const { inv, pulsa = true } = o;
  if (!filas.length)
    return `<p class="muted small">${T("Sin datos en el periodo.", "No data in this period.")}</p>`;
  const total = filas.reduce((s, x) => s + x.v, 0);
  /* Un solo sobrante ocupa lo mismo que la fila "Otros": se muestra tal cual */
  const L = filas.length > max + 1 ? filas.slice(0, max) : filas,
    resto = filas.slice(L.length);
  if (resto.length)
    L.push({
      otros: 1,
      t: `${T("Otros", "Others")} (${resto.length})`,
      v: resto.reduce((s, x) => s + x.v, 0),
    });
  /* "Otros" va sin barra: suele ser la suma más grande y aplastaría a las demás */
  const vs = L.filter((x) => !x.otros).map((x) => x.v),
    mx = Math.max(0, ...vs),
    mn = Math.min(0, ...vs),
    amp = mx - mn || 1,
    cero = (-mn / amp) * 100;
  return `<div class="gx-r">${L.map((x) => {
    const w = (Math.abs(x.v) / amp) * 100;
    const color = x.v < 0 ? ROJO : signo ? VERDE : c;
    const pc =
      parte && total > 0
        ? ` <small>${Math.round((x.v / total) * 100)}%</small>`
        : "";
    const h = `<span class="t">${x.t}</span><span class="v">${cambio(x.v, x.antes, inv)}<b>${x.val || fmt(x.v)}</b>${pc}</span>${x.otros ? "" : `<span class="p"><i class="${x.v < 0 ? "neg" : ""}" style="left:${x.v < 0 ? cero - w : cero}%;width:${w}%;background:${color}"></i></span>`}`;
    return attr && !x.otros
      ? `<button type="button" class="f${x.on ? " on" : ""}" data-${attr}="${esc(x.k)}"${pulsa ? ` aria-pressed="${!!x.on}"` : ""}>${h}</button>`
      : `<div class="f">${h}</div>`;
  }).join("")}</div>`;
}

/* Partes de un todo en una sola barra, con la cifra de cada una escrita debajo.
   partes: [{ n, v, c }] */
function reparto(partes) {
  const L = partes.filter((p) => p.v),
    total = L.reduce((s, p) => s + p.v, 0);
  return `<div class="gx-t"><div class="b" aria-hidden="true">${L.map((p) => `<i style="flex:${p.v};background:${p.c}"></i>`).join("")}</div><ul>${L.map((p) => `<li><i style="background:${p.c}"></i><b>${p.v}</b> ${p.n} <small>${Math.round((p.v / total) * 100)}%</small></li>`).join("")}</ul></div>`;
}

export {
  AZUL,
  ROJO,
  VERDE,
  cambio,
  columnas,
  corto,
  ejeMes,
  escala,
  finVentana,
  mesesHasta,
  ponerGraficas,
  promedio,
  ranking,
  reparto,
};
