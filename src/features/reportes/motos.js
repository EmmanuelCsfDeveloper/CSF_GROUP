import { S } from "../../core/state.js";
import {
  addD,
  curYM,
  diffD,
  iso,
  num,
  pd,
  r2,
  today,
} from "../../core/utils.js";
import { ingParts } from "../ingresos/conceptos-multiples.js";
import { indiceAlquileres, motoRentals } from "../motos/alquileres.js";
import { rmDiasC, rmPlaca } from "./motos-calidad.js";

/* ===================== REPORTE DE MOTOS: cálculo (la pantalla está en motos-vista.js) ===================== */
const RM_TIPOS = [
  ["Alquiler", "#147645"],
  ["Damage Waiver", "#2463ce"],
  ["Horas extra", "#0b7a75"],
  ["Lavada", "#7b3fe4"],
  ["Combustible", "#955b00"],
  ["Daños", "#d3121b"],
  ["Multa", "#b04700"],
  ["Venta accesorio", "#555"],
  ["Otros", "#999"],
];

const rmTipo = (c) =>
  ({ "Depósito afectado": "Daños" })[c] ||
  (RM_TIPOS.some((t) => t[0] === c) ? c : "Otros");

const rmTot = (d) =>
  num(d.total) ||
  r2(num(d.cantidad || 1) * num(d.precio) * (1 + num(d.ivaPct) / 100));

function rmPartes(d) {
  const out = [];
  for (const p of ingParts(d, rmTot)) {
    let v = p.v;
    if (p.main && num(d.dwValor) > 0) {
      const dw = r2(num(d.dwValor) * (1 + num(d.ivaPct) / 100));
      out.push({ t: "Damage Waiver", v: dw });
      v = r2(v - dw);
    }
    out.push({ t: rmTipo(p.c), v });
  }
  return out;
}

/* Ventas que cuentan como ingreso de operación de una moto */
const rmCuenta = (r) =>
  !["Venta moto", "Comisión venta moto"].includes(r.data.concepto);

const rmIngMoto = (P) =>
  (S.cache.ingresos || []).filter((r) => rmCuenta(r) && rmPlaca(r) === P);

/* Alquileres y ventas de cada moto, leyendo los registros una sola vez para toda la flota. */
function rmIndice(motos) {
  const alq = indiceAlquileres();
  const ing = new Map();
  for (const r of S.cache.ingresos || []) {
    if (!rmCuenta(r)) continue;
    const P = rmPlaca(r);
    if (ing.has(P)) ing.get(P).push(r);
    else ing.set(P, [r]);
  }
  const td = today();
  return motos.map((m) => {
    const P = String(m.data.placa).toUpperCase();
    const L = motoRentals(P, alq);
    return {
      m,
      P,
      past: L.filter((x) => x.f1 <= td && x.estado !== "Confirmada"),
      futuras: L.filter((x) => x.estado === "Confirmada" && x.f1 >= td).length,
      ings: ing.get(P) || [],
    };
  });
}

/* Días del periodo que ya pasaron: los que faltan no pueden contar como desocupados. */
const rmDias = (d1, d2) => {
  const td = today();
  return Math.max(1, diffD(d1, d2 < td ? d2 : td) + 1);
};

function rmStats({ m, P, past, futuras, ings }, d1, d2) {
  const td = today();
  const dias = rmDias(d1, d2);
  /* Primer día fuera del periodo: quien sigue alquilado al cierre ocupa también el último */
  const fin = addD(d1, dias);
  const inP = past.filter((x) => x.f1 <= d2 && x.f2 >= d1);
  let occ = 0;
  for (const x of inP) {
    const a = x.f1 > d1 ? x.f1 : d1,
      b = x.f2 < fin ? x.f2 : fin;
    occ += Math.max(0, diffD(a, b), x.f1 === x.f2 ? 1 : 0);
  }
  occ = Math.min(occ, dias);
  const V = ings.filter((r) => r.data.fecha >= d1 && r.data.fecha <= d2);
  const byT = {};
  let tot = 0,
    diasC = 0;
  for (const r of V) {
    for (const p of rmPartes(r.data)) {
      byT[p.t] = (byT[p.t] || 0) + p.v;
      tot += p.v;
    }
    if (r.data.concepto === "Alquiler") diasC += rmDiasC(r.data);
  }
  const last = past[0];
  const enCurso = past.some((x) => x.f2 >= td);
  return {
    m,
    P,
    alq: inP.length,
    occ,
    pct: Math.round((occ / dias) * 100),
    diasC: r2(diasC),
    byT,
    tot: r2(tot),
    last,
    /* null = nunca se ha alquilado */
    idle: enCurso ? 0 : last ? Math.max(0, diffD(last.f2, td)) : null,
    enCurso,
    futuras,
    diasTot: past.reduce((s, x) => s + x.dias, 0),
    nIng: V.length,
  };
}

const finMes = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  return iso(new Date(y, m, 0));
};

/* primera: fecha del registro más antiguo, donde empieza "Todo". */
function rmPeriodo(st, primera) {
  const td = today();
  if (st.per === "mes") {
    const ym = st.ym || curYM();
    return [ym + "-01", finMes(ym)];
  }
  if (st.per === "90") return [addD(td, -89), td];
  if (st.per === "ano") {
    const y = st.y || td.slice(0, 4);
    return [y + "-01-01", y + "-12-31"];
  }
  if (st.per === "rango") {
    const r = [st.d1 || addD(td, -29), st.d2 || td];
    return r[0] > r[1] ? r.reverse() : r;
  }
  if (st.per === "todo") return [primera && primera < td ? primera : td, td];
  return [addD(td, -29), td];
}

/* Periodo con el que se compara: los mismos días del mes o año anterior, o el tramo
   inmediatamente anterior de igual duración. null si no hay con qué comparar. */
function rmPrevio(st, d1, d2) {
  const td = today();
  if (st.per === "todo" || d1 > td) return null;
  const fin = d2 < td ? d2 : td;
  if (st.per === "mes") {
    const x = pd(d1);
    const ym = iso(new Date(x.getFullYear(), x.getMonth() - 1, 1)).slice(0, 7);
    const mismo = ym + fin.slice(7);
    const ultimo = finMes(ym);
    return [
      ym + "-01",
      fin === finMes(d1.slice(0, 7)) || mismo > ultimo ? ultimo : mismo,
    ];
  }
  if (st.per === "ano") {
    const y = +d1.slice(0, 4) - 1;
    const f = fin.slice(4);
    return [y + "-01-01", y + (f === "-02-29" ? "-02-28" : f)];
  }
  return [addD(d1, -rmDias(d1, d2)), addD(d1, -1)];
}

const rmNombre = (m) =>
  [m.data.marca, m.data.modelo]
    .map((v) => String(v || "").trim())
    .filter(Boolean)
    .join(" ");

/* Una fila por marca y modelo, para comparar qué motos rinden más. */
function rmModelos(R, dias) {
  const g = new Map();
  for (const x of R) {
    const n = rmNombre(x.m) || "—";
    const k = n.toUpperCase();
    if (!g.has(k))
      g.set(k, { k, n, motos: 0, disp: 0, alq: 0, occ: 0, diasC: 0, tot: 0 });
    const y = g.get(k);
    y.motos++;
    if (x.m.data.estado === "Disponible" && !x.enCurso) y.disp++;
    for (const c of ["alq", "occ", "diasC", "tot"]) y[c] += x[c];
  }
  return [...g.values()].map((y) => ({
    ...y,
    diasC: r2(y.diasC),
    pct: Math.round((y.occ / (y.motos * dias)) * 100),
    prom: Math.round(y.tot / y.motos),
  }));
}

export {
  RM_TIPOS,
  rmTipo,
  rmTot,
  rmPartes,
  rmIngMoto,
  rmIndice,
  rmDias,
  rmStats,
  rmPeriodo,
  rmPrevio,
  rmModelos,
  rmNombre,
};
