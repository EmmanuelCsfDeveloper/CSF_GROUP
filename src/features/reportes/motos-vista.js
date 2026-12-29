import { rmCalidad, rmCalidadModal, rmRevisarPlacas } from "./motos-calidad.js";
import {
  RM_TIPOS,
  rmDias,
  rmIndice,
  rmModelos,
  rmNombre,
  rmPartes,
  rmPeriodo,
  rmPrevio,
  rmStats,
} from "./motos.js";
import { bySede, load, loadMotos } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  $$,
  addD,
  curYM,
  debounce,
  esc,
  fd,
  fmtN,
  iso,
  money,
  monthName,
  norm,
  pd,
  plateH,
  r2,
  today,
} from "../../core/utils.js";
import { motosMatriz } from "../motos/rotacion.js";
import { motoVentas } from "../motos/ventas-por-tipo.js";
import { showDetail } from "../../ui/detail.js";
import { csvExport } from "../../ui/list.js";
import { msIs, msOpt } from "../../ui/multi-select.js";
import estilos from "../../styles/moto-report.css?inline";

/* ===================== REPORTE DE MOTOS: pantalla ===================== */
const suma = (L, f) => L.reduce((s, x) => s + f(x), 0);
const nombreDe = (x) => rmNombre(x.m);
const cuantos = (n, uno, varios) => `${fmtN(n)} ${n === 1 ? uno : varios}`;
const alquileres = (n) =>
  cuantos(n, T("alquiler", "rental"), T("alquileres", "rentals"));
const dias = (n) => cuantos(n, T("día", "day"), T("días", "days"));
const corto = (v) =>
  v >= 1e6
    ? `$${(v / 1e6).toLocaleString("es-CO", { maximumFractionDigits: v < 1e8 ? 1 : 0 })} M`
    : v >= 1e3
      ? `$${Math.round(v / 1e3)} k`
      : money(v);

/* Quien nunca se ha alquilado es quien más tiempo lleva parado */
const parada = (x) => (x.idle === null ? 1e9 : x.idle);

/* ---------- Orden: clave = de mayor a menor, "-clave" = al revés ---------- */
const ORDEN = {
  idle: parada,
  alq: (x) => x.alq,
  occ: (x) => x.occ,
  diasC: (x) => x.diasC,
  tot: (x) => x.tot,
  hist: (x) => x.diasTot,
  placa: (x) => x.P,
  estado: (x) => x.m.data.estado || "",
  ult: (x) => (x.last ? x.last.f1 : ""),
};
const ORDEN_MOD = {
  n: (x) => x.n,
  motos: (x) => x.motos,
  disp: (x) => x.disp,
  alq: (x) => x.alq,
  pct: (x) => x.pct,
  diasC: (x) => x.diasC,
  tot: (x) => x.tot,
  prom: (x) => x.prom,
};

function ordenar(L, funcs, orden) {
  const k = orden.replace("-", "");
  const f = funcs[k] || ((x) => x.byT?.[k.slice(2)] || 0);
  const s = orden[0] === "-" ? 1 : -1;
  return L.sort((a, b) => {
    const x = f(a),
      y = f(b);
    return s * (typeof x === "string" ? x.localeCompare(y) : x - y);
  });
}

/* ---------- Piezas ---------- */
function cambio(ahora, antes, puntos) {
  if (antes === null || (!antes && !puntos)) return "";
  const d = puntos ? ahora - antes : Math.round((ahora / antes - 1) * 100);
  const t = d
    ? `${d > 0 ? "▲" : "▼"} ${fmtN(Math.abs(d))}${puntos ? (Math.abs(d) === 1 ? T(" punto", " point") : T(" puntos", " points")) : " %"}`
    : T("= igual", "= same");
  return `<span class="rm-cam ${d > 0 ? "sube" : d < 0 ? "baja" : ""}">${t}</span>`;
}

function kpis(D, st) {
  const { R, A, n } = D;
  const s = (c) => suma(R, (x) => x[c]);
  const a = (c) => (A ? suma(A, (x) => x[c]) : null);
  const pct = (occ, d) =>
    R.length ? Math.round((occ / (R.length * d)) * 100) : 0;
  const sin = R.filter((x) => !x.alq);
  return [
    [
      "hoy",
      T("En alquiler hoy", "On rent today"),
      fmtN(R.filter((x) => x.enCurso).length),
      `${T("de", "of")} ${cuantos(R.length, T("moto activa", "active bike"), T("motos activas", "active bikes"))}`,
    ],
    [
      "alq",
      T("Alquileres", "Rentals"),
      fmtN(s("alq")),
      cambio(s("alq"), a("alq")),
    ],
    [
      "occ",
      T("Ocupación", "Occupancy"),
      pct(s("occ"), n) + " %",
      `${dias(s("occ"))} ${cambio(pct(s("occ"), n), A && pct(a("occ"), D.nA), 1)}`,
    ],
    [
      "diasC",
      T("Días cobrados", "Days charged"),
      fmtN(r2(s("diasC"))),
      cambio(s("diasC"), a("diasC")),
    ],
    [
      "tot",
      T("Ingresos", "Income"),
      money(s("tot")),
      cambio(s("tot"), a("tot")),
    ],
    [
      "sin",
      T("Sin alquilar en el periodo", "Not rented in period"),
      fmtN(sin.length),
      cuantos(
        sin.filter((x) => x.m.data.estado === "Disponible").length,
        T("disponible", "available"),
        T("disponibles", "available"),
      ),
    ],
  ]
    .map(
      ([k, l, v, sub]) =>
        `<button type="button" data-rmk="${k}" aria-pressed="${st.kf === k}"><span class="l">${l}</span><span class="v">${v}</span><span class="s">${sub || "&nbsp;"}</span></button>`,
    )
    .join("");
}

/* Las motos que conviene mirar primero */
function destacadas({ R }) {
  const mayor = (L, f) => L.reduce((m, x) => (!m || f(x) > f(m) ? x : m), null);
  const uso = mayor(R, (x) => x.occ),
    alq = mayor(R, (x) => x.alq),
    ing = mayor(R, (x) => x.tot),
    quieta = mayor(
      R.filter((x) => x.m.data.estado === "Disponible" && !x.enCurso),
      parada,
    );
  return [
    [
      T("Más alquilada", "Most rented"),
      alq?.alq && alq,
      (x) => alquileres(x.alq),
    ],
    [
      T("Mayor ocupación", "Highest occupancy"),
      uso?.occ && uso,
      (x) => `${x.pct} % · ${dias(x.occ)}`,
    ],
    [T("Mayores ingresos", "Top income"), ing?.tot && ing, (x) => money(x.tot)],
    [
      T("Disponible, más tiempo sin alquilar", "Available, idle the longest"),
      quieta,
      (x) =>
        x.idle === null ? T("Nunca alquilada", "Never rented") : dias(x.idle),
    ],
  ]
    .map(([t, x, v]) =>
      x
        ? `<button type="button" data-rmf="${esc(x.P)}"><span class="l">${t}</span><span class="m">${plateH(x.P)} ${esc(nombreDe(x))}</span><b>${v(x)}</b></button>`
        : `<div><span class="l">${t}</span><b class="muted">—</b></div>`,
    )
    .join("");
}

/* Evolución de 12 meses: una sola medida a la vez */
function grafica({ F }, st) {
  const now = pd(today());
  const meses = [...Array(12)].map((_, i) =>
    iso(new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)).slice(0, 7),
  );
  const cnt = Object.fromEntries(meses.map((k) => [k, 0]));
  const ing = st.graf === "ing";
  if (ing) for (const k of meses) cnt[k] = suma(F, (x) => x.porMes[k] || 0);
  else
    for (const x of F)
      for (const r of x.past) {
        const k = String(r.f1).slice(0, 7);
        if (k in cnt) cnt[k]++;
      }
  const mx = Math.max(...Object.values(cnt));
  if (!mx)
    return `<p class="muted small">${T("Sin datos en los últimos 12 meses.", "No data in the last 12 months.")}</p>`;
  return `<div class="rm-meses">${meses
    .map((k) => {
      const n = cnt[k];
      const v = ing ? money(n) : alquileres(n);
      return `<button type="button" data-rmes="${k}" class="${st.per === "mes" && st.ym === k ? "on" : ""}" aria-label="${esc(monthName(k))}: ${v}" data-tip="${esc(monthName(k))}: ${v}"><span class="n${n === mx || k === meses[11] ? "" : " sec"}">${n ? (ing ? corto(n) : fmtN(n)) : ""}</span><i style="height:${(n / mx) * 78}px"></i><span class="t">${esc(monthName(k).slice(0, 3))}</span></button>`;
    })
    .join("")}</div>`;
}

function porTipo({ R, tipos }) {
  const L = tipos
    .map((t) => [t, suma(R, (x) => x.byT[t] || 0)])
    .sort((a, b) => b[1] - a[1]);
  const tot = suma(L, (x) => x[1]);
  if (!L.length)
    return `<p class="muted small">${T("Sin ingresos en este periodo.", "No income in this period.")}</p>`;
  return `<div class="rm-tipos">${L.map(
    ([t, v]) =>
      `<button type="button" data-rmt="${esc(t)}" title="${T("Ver qué motos lo generaron", "See which bikes earned it")}"><span>${esc(tr(t))}</span><i><u style="width:${(v / L[0][1]) * 100}%"></u></i><b>${money(v)}</b><em>${Math.round((v / tot) * 100)} %</em></button>`,
  ).join("")}</div>`;
}

/* ---------- Lista ---------- */
const th = (st, campo, k, l, num) => {
  const o = st[campo];
  const act = o.replace("-", "") === k;
  return `<th ${num ? 'class="num"' : ""} ${act ? `aria-sort="${o[0] === "-" ? "ascending" : "descending"}"` : ""}><button type="button" data-rmth="${esc(k)}">${l}${act ? (o[0] === "-" ? " ↑" : " ↓") : ""}</button></th>`;
};
const td = (l, v, c = "num") => `<td class="${c}" data-l="${esc(l)}">${v}</td>`;
const medidor = (pct, txt) =>
  `<div class="rm-oc"><b>${pct} %</b><span class="bar ${pct >= 60 ? "ok" : pct >= 30 ? "med" : ""}"><i style="width:${Math.min(100, pct)}%"></i></span><small>${txt}</small></div>`;
const ventas = (x, t, v) =>
  v
    ? `<button type="button" class="lk rm-v" data-rmv="${esc(x.P)}|${esc(t)}">${money(v)}</button>`
    : '<span class="muted">—</span>';
const celdaMoto = (x) =>
  `<td class="rm-mo"><button type="button" class="rm-pl" data-rmf="${esc(x.P)}" aria-label="${T("Hoja de vida de", "History of")} ${esc(x.P)}">${plateH(x.P)}</button><div class="small muted">${esc(nombreDe(x))}</div></td>`;

function tablaUso(L, D, st) {
  const c = {
    est: T("Estado", "Status"),
    ult: T("Último alquiler", "Last rental"),
    idle: T("Días sin alquilar", "Idle days"),
    alq: T("Alquileres", "Rentals"),
    occ: T("Ocupación", "Occupancy"),
    diasC: T("Días cobrados", "Days charged"),
    tot: T("Ingresos", "Income"),
    hist: T("Días históricos", "All-time days"),
  };
  const h = (k, l, n) => th(st, "ord", k, l, n);
  return `<thead><tr>${h("placa", T("Moto", "Bike"))}${h("estado", c.est)}${h("ult", c.ult)}${h("idle", c.idle, 1)}${h("alq", c.alq, 1)}${h("occ", c.occ)}${h("diasC", c.diasC, 1)}${h("tot", c.tot, 1)}${h("hist", c.hist, 1)}</tr></thead><tbody>${L.map(
    (x) => {
      const e = x.m.data.estado;
      return `<tr data-rmf="${esc(x.P)}">${celdaMoto(x)}${td(
        c.est,
        `<span class="pill ${e === "Disponible" ? "green" : ["Accidentada", "Dañada"].includes(e) ? "red" : ""}">${esc(tr(e || "—"))}</span>${x.enCurso ? ` <span class="pill blue">${T("En alquiler", "On rent")}</span>` : ""}`,
        "",
      )}${td(
        c.ult,
        x.last
          ? `${fd(x.last.f1)}<div class="small muted">${esc(
              String(x.last.cliente || "")
                .split(" ")
                .slice(0, 2)
                .join(" "),
            )}</div>`
          : `<span class="muted">${T("Nunca", "Never")}</span>`,
        "nw",
      )}${td(c.idle, x.idle === null ? "—" : fmtN(x.idle), `num ${x.idle > 30 ? "b r" : ""}`)}${td(
        c.alq,
        `${fmtN(x.alq)}${x.futuras ? `<div class="small muted">+${x.futuras} ${T("por salir", "upcoming")}</div>` : ""}`,
      )}${td(c.occ, medidor(x.pct, `${fmtN(x.occ)} ${T("de", "of")} ${dias(D.n)}`), "")}${td(c.diasC, fmtN(x.diasC))}${td(c.tot, ventas(x, "", x.tot), "num b")}${td(c.hist, fmtN(x.diasTot))}</tr>`;
    },
  ).join(
    "",
  )}</tbody><tfoot><tr><td>${T("Totales", "Totals")}</td><td colspan="3"></td>${td(c.alq, fmtN(suma(L, (x) => x.alq)))}${td(c.occ, L.length ? `${Math.round((suma(L, (x) => x.occ) / (L.length * D.n)) * 100)} % · ${dias(suma(L, (x) => x.occ))}` : "", "")}${td(c.diasC, fmtN(r2(suma(L, (x) => x.diasC))))}${td(c.tot, money(suma(L, (x) => x.tot)))}${td(c.hist, fmtN(suma(L, (x) => x.diasTot)))}</tr></tfoot>`;
}

function tablaIngresos(L, D, st) {
  const h = (k, l, n) => th(st, "ord", k, l, n);
  const total = T("Total", "Total");
  return `<thead><tr>${h("placa", T("Moto", "Bike"))}${h("tot", total, 1)}${D.tipos.map((t) => h("t:" + t, esc(tr(t)), 1)).join("")}</tr></thead><tbody>${L.map(
    (x) =>
      `<tr data-rmf="${esc(x.P)}">${celdaMoto(x)}${td(total, ventas(x, "", x.tot), "num b")}${D.tipos.map((t) => td(tr(t), ventas(x, t, x.byT[t]), x.byT[t] ? "num" : "num sin")).join("")}</tr>`,
  ).join(
    "",
  )}</tbody><tfoot><tr><td>${T("Totales", "Totals")}</td>${td(total, money(suma(L, (x) => x.tot)))}${D.tipos.map((t) => td(tr(t), money(suma(L, (x) => x.byT[t] || 0)))).join("")}</tr></tfoot>`;
}

function tablaModelos(L, D, st) {
  const c = {
    motos: T("Motos", "Bikes"),
    disp: T("Disponibles", "Available"),
    alq: T("Alquileres", "Rentals"),
    pct: T("Ocupación", "Occupancy"),
    diasC: T("Días cobrados", "Days charged"),
    tot: T("Ingresos", "Income"),
    prom: T("Ingreso por moto", "Income per bike"),
  };
  const h = (k, l, n) => th(st, "ordM", k, l, n);
  return `<thead><tr>${h("n", T("Modelo", "Model"))}${h("motos", c.motos, 1)}${h("disp", c.disp, 1)}${h("alq", c.alq, 1)}${h("pct", c.pct)}${h("diasC", c.diasC, 1)}${h("tot", c.tot, 1)}${h("prom", c.prom, 1)}</tr></thead><tbody>${L.map(
    (x) =>
      `<tr data-rmmod="${esc(x.k)}"><td class="rm-mo"><button type="button" class="lk rm-v b" data-rmmod="${esc(x.k)}">${esc(x.n)}</button></td>${td(c.motos, fmtN(x.motos))}${td(c.disp, fmtN(x.disp))}${td(c.alq, fmtN(x.alq))}${td(c.pct, medidor(x.pct, dias(x.occ)), "")}${td(c.diasC, fmtN(x.diasC))}${td(c.tot, money(x.tot))}${td(c.prom, money(x.prom), "num b")}</tr>`,
  ).join("")}</tbody>`;
}

const NOMBRE_ORDEN = () => ({
  idle: T("Más tiempo sin alquilar", "Longest idle"),
  alq: T("Más alquiladas", "Most rented"),
  "-alq": T("Menos alquiladas", "Least rented"),
  occ: T("Más días alquiladas", "Most days rented"),
  diasC: T("Más días cobrados", "Most days charged"),
  tot: T("Mayores ingresos", "Top income"),
  hist: T("Más días alquilada (histórico)", "Most days (all time)"),
});
const NOMBRE_FILTRO = () => ({
  hoy: T("En alquiler hoy", "On rent today"),
  alq: T("Con alquileres en el periodo", "Rented in the period"),
  tot: T("Con ingresos en el periodo", "With income in the period"),
  sin: T("Sin alquilar en el periodo", "Not rented in the period"),
});

function filtrar({ R }, st) {
  const q = norm(st.q);
  const kf = {
    hoy: (x) => x.enCurso,
    alq: (x) => x.alq > 0,
    tot: (x) => x.tot > 0,
    sin: (x) => !x.alq,
  }[st.kf];
  return R.filter(
    (x) =>
      (!q || norm([x.P, nombreDe(x)].join(" ")).includes(q)) &&
      (!st.mod || (nombreDe(x) || "—").toUpperCase() === st.mod) &&
      (!st.tipo || x.byT[st.tipo]) &&
      msIs(st.est, x.m.data.estado || "") &&
      (!kf || kf(x)),
  );
}

function filas(D, st) {
  const L = filtrar(D, st);
  return st.vista === "mod"
    ? ordenar(rmModelos(L, D.n), ORDEN_MOD, st.ordM)
    : ordenar(L, ORDEN, st.ord);
}

function lista(D, st) {
  const L = filas(D, st);
  const mod = st.vista === "mod";
  const chips = [
    ["kf", NOMBRE_FILTRO()[st.kf]],
    ["mod", st.mod],
    [
      "tipo",
      st.tipo && T("Con ingresos por ", "With income from ") + tr(st.tipo),
    ],
  ].filter((x) => x[1]);
  return `<div class="rm-res"><span class="small muted" role="status">${
    mod
      ? cuantos(L.length, T("modelo", "model"), T("modelos", "models"))
      : cuantos(L.length, T("moto", "bike"), T("motos", "bikes"))
  }</span>${chips
    .map(
      ([k, l]) =>
        `<button type="button" class="pill dark" data-rmx="${k}" aria-label="${T("Quitar filtro", "Clear filter")}: ${esc(l)}">${esc(l)} ✕</button>`,
    )
    .join("")}</div>${
    L.length
      ? `<div class="tbl-wrap"><table class="tbl rm-t">${{ uso: tablaUso, ing: tablaIngresos, mod: tablaModelos }[st.vista](L, D, st)}</table></div>`
      : `<div class="card empty"><h3>${T("Ninguna moto coincide", "No bikes match")}</h3>${T("Prueba con otro periodo o quita algún filtro.", "Try another period or clear a filter.")}</div>`
  }`;
}

function exportar(D, st) {
  const L = filas(D, st);
  const c = (es, en, f) => ({ k: es, l: [es, en], csv: f });
  if (st.vista === "mod")
    return csvExport(
      "reporte_modelos",
      [
        c("Modelo", "Model", (x) => x.n),
        c("Motos", "Bikes", (x) => x.motos),
        c("Disponibles", "Available", (x) => x.disp),
        c("Alquileres", "Rentals", (x) => x.alq),
        c("Días alquiladas", "Days rented", (x) => x.occ),
        c("Ocupación %", "Occupancy %", (x) => x.pct),
        c("Días cobrados", "Days charged", (x) => x.diasC),
        c("Ingresos", "Income", (x) => x.tot),
        c("Ingreso por moto", "Income per bike", (x) => x.prom),
      ],
      L,
    );
  return csvExport(
    "reporte_motos",
    [
      c("Placa", "Plate", (x) => x.P),
      c("Moto", "Bike", nombreDe),
      c("Estado", "Status", (x) => x.m.data.estado),
      c("Último alquiler", "Last rental", (x) => (x.last ? x.last.f1 : "")),
      c("Días sin alquilar", "Idle days", (x) => x.idle),
      c("Alquileres", "Rentals", (x) => x.alq),
      c("Días alquilada", "Days rented", (x) => x.occ),
      c("Ocupación %", "Occupancy %", (x) => x.pct),
      c("Días cobrados", "Days charged", (x) => x.diasC),
      ...RM_TIPOS.map(([t]) => c(t, tr(t), (x) => x.byT[t] || 0)),
      c("Total ingresos", "Total income", (x) => x.tot),
      c("Días alquilada histórico", "All-time days", (x) => x.diasTot),
    ],
    L,
  );
}

/* ---------- Cálculo del periodo ---------- */
function calcular(st) {
  rmRevisarPlacas();
  const motos = bySede(S.cache.motos || []).filter(
    (m) =>
      !["Vendida", "Uso personal"].includes(m.data.estado) &&
      m.data.uso !== "Uso personal",
  );
  const F = rmIndice(motos);
  let primera = "";
  for (const x of F)
    for (const f of [
      ...x.past.map((r) => r.f1),
      ...x.ings.map((r) => r.data.fecha),
    ])
      if (f >= "2000" && (!primera || f < primera)) primera = f;
  const [d1, d2] = rmPeriodo(st, primera);
  const R = F.map((x) => rmStats(x, d1, d2));
  const ant = rmPrevio(st, d1, d2);
  if (st.graf === "ing") porMes(F);
  return {
    motos,
    F,
    d1,
    d2,
    n: rmDias(d1, d2),
    R,
    ant,
    A: ant && F.map((x) => rmStats(x, ...ant)),
    nA: ant && rmDias(...ant),
    tipos: RM_TIPOS.map(([t]) => t).filter((t) => R.some((x) => x.byT[t])),
  };
}

function porMes(F) {
  for (const x of F) {
    x.porMes = {};
    for (const r of x.ings) {
      const k = String(r.data.fecha || "").slice(0, 7);
      x.porMes[k] = (x.porMes[k] || 0) + suma(rmPartes(r.data), (p) => p.v);
    }
  }
}

/* Los estilos llegan con la pantalla: quien no abre el reporte no los descarga */
function ponerEstilos() {
  if ($("#rm-css")) return;
  const css = document.createElement("style");
  css.id = "rm-css";
  css.textContent = estilos;
  document.head.appendChild(css);
}

async function viewRepMotos(el) {
  ponerEstilos();
  if (!S.cache.motos || !S.cache.ingresos || !S.cache.reservas)
    el.innerHTML = '<div class="spin"></div>';
  await Promise.all([
    load("motos"),
    loadMotos(),
    load("reservas").catch(() => []),
    load("ingresos").catch(() => []),
    lvl("contratos") >= 1 ? load("contratos").catch(() => []) : null,
  ]);
  const st =
    S.params.rmot ||
    (S.params.rmot = {
      per: "30",
      vista: "uso",
      graf: "alq",
      ord: "idle",
      ordM: "prom",
      q: "",
      est: "",
      kf: "",
      mod: "",
      tipo: "",
      ym: curYM(),
      y: today().slice(0, 4),
    });
  const D = calcular(st);
  const Q = rmCalidad();
  const seg = (attr, v, L) =>
    `<div class="seg">${L.map(([k, l]) => `<button type="button" ${attr}="${k}" class="${v === k ? "on" : ""}" aria-pressed="${v === k}">${l}</button>`).join("")}</div>`;
  const ests = [
    ...new Set(D.motos.map((m) => m.data.estado).filter(Boolean)),
  ].sort();
  const anos = [0, 1, 2, 3].map((i) => String(+today().slice(0, 4) - i));
  el.innerHTML = `<div class="ctw rm"><div class="hero"><h2>${T("Reporte de motos", "Fleet report")}</h2><p>${T("Qué motos se alquilan, cuáles están quietas y cuánto deja cada una.", "Which bikes rent, which sit idle and what each one earns.")}</p><div class="hact"><span class="small rm-per"><b>${fd(D.d1)} – ${fd(D.d2)}</b>${D.ant ? `<br>${T("comparado con", "compared to")} ${fd(D.ant[0])} – ${fd(D.ant[1])}` : ""}</span></div></div>
   <div class="toolbar">${seg("data-rmp", st.per, [
     ["30", T("30 días", "30 days")],
     ["mes", T("Mes", "Month")],
     ["90", T("90 días", "90 days")],
     ["ano", T("Año", "Year")],
     ["rango", T("Rango", "Range")],
     ["todo", T("Todo", "All")],
   ])}${st.per === "mes" ? `<input type="month" data-rmym aria-label="${T("Mes", "Month")}" value="${st.ym}">` : ""}${
     st.per === "ano"
       ? `<select data-rmy aria-label="${T("Año", "Year")}">${anos.map((y) => `<option ${st.y === y ? "selected" : ""}>${y}</option>`).join("")}</select>`
       : ""
   }${st.per === "rango" ? `<input type="date" data-rmd1 aria-label="${T("Desde", "From")}" value="${D.d1}"><span class="muted small">→</span><input type="date" data-rmd2 aria-label="${T("Hasta", "To")}" value="${D.d2}">` : ""}<div class="sp"></div><button class="btn sm" data-rmmat>${T("Matriz mensual", "Monthly matrix")}</button><button class="btn sm" data-rmcsv>${ic("dl", 15)} CSV</button></div>
   <div class="rm-kp">${kpis(D, st)}</div>
   ${
     Q.sinPl.length || Q.malPl.length || Q.diasMal.length
       ? `<div class="rm-cal">${ic("alert", 16)}<span><b>${T("Datos por revisar", "Data to review")}:</b> ${[
           [Q.sinPl.length, T("alquileres sin placa", "rentals without plate")],
           [
             Q.malPl.length,
             T("placas mal escritas", "misspelled plates") +
               (Q.conSug.length
                 ? ` (${Q.conSug.length} ${T("asignadas por sugerencia", "auto-matched")})`
                 : ""),
           ],
           [
             Q.diasMal.length,
             T("con días cobrados inválidos", "with invalid days"),
           ],
         ]
           .filter(([n]) => n)
           .map(([n, l]) => `${fmtN(n)} ${l}`)
           .join(
             " · ",
           )}</span><button class="btn sm" data-rmq2>${T("Revisar", "Review")}</button></div>`
       : ""
   }
   <div class="rm-des">${destacadas(D)}</div>
   <div class="rm-gr"><section class="card pad"><div class="rm-h"><h3>${T("Últimos 12 meses", "Last 12 months")}</h3>${seg(
     "data-rmg",
     st.graf,
     [
       ["alq", T("Alquileres", "Rentals")],
       ["ing", T("Ingresos", "Income")],
     ],
   )}</div>${grafica(D, st)}</section><section class="card pad"><div class="rm-h"><h3>${T("Ingresos por tipo", "Income by type")}</h3><span class="small muted">${T("en el periodo", "in the period")}</span></div>${porTipo(D)}</section></div>
   <div class="toolbar rm-fil">${seg("data-rmvi", st.vista, [
     ["uso", T("Uso", "Usage")],
     ["ing", T("Ingresos", "Income")],
     ["mod", T("Por modelo", "By model")],
   ])}<div class="search">${ic("search")}<input data-rmq aria-label="${T("Buscar moto", "Search bike")}" placeholder="${T("Placa, marca o modelo…", "Plate, make, model…")}" value="${esc(st.q)}"></div><select data-rmest><option value="">${T("Todos los estados", "All statuses")}</option>${msOpt(st.est)}${ests.map((e) => `<option ${st.est === e ? "selected" : ""} value="${esc(e)}">${esc(tr(e))}</option>`).join("")}</select><select data-rmord aria-label="${T("Ordenar por", "Sort by")}"></select></div>
   <div data-rmlista></div>
   <p class="small muted">${T("Alquileres y días salen de Reservas, alquileres directos y contratos (cada alquiler cuenta una vez). Ingresos y días cobrados salen de Ventas e ingresos. La ocupación solo cuenta los días que ya pasaron. No incluye motos vendidas ni de uso personal.", "Rentals and days come from bookings, direct rentals and contracts (each counted once). Income and days charged come from Sales. Occupancy only counts elapsed days. Sold and personal bikes are excluded.")}</p></div>`;

  /* Filtrar u ordenar solo cambia la lista: el resto de la pantalla no se mueve */
  const pintarLista = () => {
    $("[data-rmlista]", el).innerHTML = lista(D, st);
    for (const b of $$("[data-rmk]", el))
      b.setAttribute("aria-pressed", b.dataset.rmk === st.kf);
    for (const b of $$("[data-rmvi]", el)) {
      const on = b.dataset.rmvi === st.vista;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", on);
    }
    const o = $("[data-rmord]", el);
    const nom = NOMBRE_ORDEN();
    o.hidden = st.vista === "mod";
    o.innerHTML =
      (nom[st.ord]
        ? ""
        : `<option value="${esc(st.ord)}">${T("Por columna", "By column")}</option>`) +
      Object.entries(nom)
        .map(([k, l]) => `<option value="${k}">${l}</option>`)
        .join("");
    o.value = st.ord;
  };
  const verLista = () =>
    $("[data-rmlista]", el).scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  /* Cambiar el periodo recalcula todo; el foco vuelve al control usado */
  const re = async (foco) => {
    await viewRepMotos(el);
    if (foco) $(foco, el)?.focus({ preventScroll: true });
  };
  pintarLista();

  $("[data-rmq]", el).oninput = debounce((e) => {
    st.q = e.target.value;
    pintarLista();
  }, 200);
  el.onchange = (e) => {
    const t = e.target;
    if (t.matches("[data-rmest]")) st.est = t.value;
    else if (t.matches("[data-rmord]")) st.ord = t.value;
    else {
      if (t.matches("[data-rmym]")) st.ym = t.value || curYM();
      else if (t.matches("[data-rmy]")) st.y = t.value;
      else if (t.matches("[data-rmd1],[data-rmd2]")) {
        st.d1 = $("[data-rmd1]", el).value || addD(today(), -29);
        st.d2 = $("[data-rmd2]", el).value || today();
      } else return;
      return re();
    }
    pintarLista();
  };
  el.onclick = (e) => {
    const b = (k) => e.target.closest(`[data-${k}]`);
    let x;
    if ((x = b("rmp"))) {
      st.per = x.dataset.rmp;
      return re(`[data-rmp="${st.per}"]`);
    }
    if ((x = b("rmes"))) {
      Object.assign(st, { per: "mes", ym: x.dataset.rmes });
      return re(`[data-rmes="${st.ym}"]`);
    }
    if ((x = b("rmg"))) {
      st.graf = x.dataset.rmg;
      return re(`[data-rmg="${st.graf}"]`);
    }
    if ((x = b("rmk"))) {
      const k = x.dataset.rmk;
      const quitar = st.kf === k;
      st.kf = quitar ? "" : k;
      if (!quitar && k !== "hoy") st.ord = k === "sin" ? "idle" : k;
      if (st.vista === "mod") st.vista = "uso";
      pintarLista();
      return verLista();
    }
    if ((x = b("rmt"))) {
      const t = x.dataset.rmt;
      Object.assign(st, { tipo: t, vista: "ing", ord: "t:" + t });
      pintarLista();
      return verLista();
    }
    if ((x = b("rmvi"))) {
      st.vista = x.dataset.rmvi;
      return pintarLista();
    }
    if ((x = b("rmx"))) {
      st[x.dataset.rmx] = "";
      return pintarLista();
    }
    if ((x = b("rmth"))) {
      const c = st.vista === "mod" ? "ordM" : "ord";
      const k = x.dataset.rmth;
      /* Los textos empiezan por la A; las cifras, por la mayor */
      const ini = ["placa", "estado", "n"].includes(k) ? "-" + k : k;
      st[c] = st[c] !== ini ? ini : ini[0] === "-" ? k : "-" + k;
      pintarLista();
      return $$("[data-rmth]", el)
        .find((y) => y.dataset.rmth === k)
        .focus();
    }
    if ((x = b("rmmod"))) {
      Object.assign(st, { mod: x.dataset.rmmod, vista: "uso" });
      return pintarLista();
    }
    if ((x = b("rmv"))) {
      const [p, t] = x.dataset.rmv.split("|");
      return motoVentas(p, t, D.d1, D.d2);
    }
    if (b("rmmat")) return motosMatriz(D.motos);
    if (b("rmcsv")) return exportar(D, st);
    if (b("rmq2")) return rmCalidadModal();
    if ((x = b("rmf"))) {
      const r = D.R.find((y) => y.P === x.dataset.rmf);
      if (r) showDetail("motos", r.m);
    }
  };
}

export { viewRepMotos };
