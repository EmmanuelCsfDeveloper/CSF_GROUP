import { documentCss } from "../../core/document-css.js";
import { delRec, load, motoBy, saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { LOGO } from "../../core/logo.js";
import { isSuper } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  MES,
  MON,
  curYM,
  errMsg,
  esc,
  fd,
  fmtN,
  mIn,
  money,
  moneyFmt,
  monthName,
  num,
  pd,
  plateH,
  sedeN,
  toast,
  unaVez,
} from "../../core/utils.js";
import { festivosCO } from "../../domain/festivos.js";
import { WD7 } from "../ingresos/analisis-semanal.js";
import { ACT_MOD } from "../inicio/actividad.js";
import { finMonths, finShift } from "./calculo-base.js";
import { FIN_START, finAgg2, finLoad2 } from "./calculo.js";
import { showDetail } from "../../ui/detail.js";
import {
  AZUL,
  ROJO,
  VERDE,
  columnas,
  ejeMes,
  mesesHasta,
  ponerGraficas,
  promedio,
  ranking,
} from "../../ui/graficas.js";
import { csvExport } from "../../ui/list.js";
import { queMovio } from "./que-movio.js";
import { confirmBox, modal } from "../../ui/modal.js";

const finMlabel = (m) => {
  const M = S.lang === "en" ? MON : MES;
  return (
    M[+m.slice(5) - 1].slice(0, 3).replace(/^./, (c) => c.toUpperCase()) +
    "-" +
    m.slice(2, 4)
  );
};

async function viewReportes(el) {
  if (!isSuper()) {
    el.innerHTML = `<div class="card empty"><h3>${T("Solo para super administradores", "Super admins only")}</h3></div>`;
    return;
  }
  el.innerHTML = '<div class="spin"></div>';
  const now = new Date();
  const st =
    S.params.fin2 ||
    (S.params.fin2 = {
      p: "mes",
      y: String(now.getFullYear()),
      i: Math.max(0, now.getMonth() - 1),
      tab: "res",
      cmp: "prev",
    });
  if (
    st.p === "mes" &&
    st.y === String(now.getFullYear()) &&
    st.i > now.getMonth()
  )
    st.i = now.getMonth();
  const D = await finLoad2();
  const E = D.E;
  const allM = [...new Set(E.map((e) => e.ym))].sort();
  const curM = curYM();
  const years = [
    ...new Set(
      allM.map((m) => m.slice(0, 4)).concat([String(now.getFullYear())]),
    ),
  ]
    .sort()
    .reverse();
  const months = finMonths(st).filter((m) => m <= curM);
  const prevM =
    st.cmp === "yoy" ? finShift(months, 12) : finShift(months, months.length);
  const A = finAgg2(E, months),
    P = finAgg2(E, prevM),
    AM = finAgg2(E, months, "MED"),
    AB = finAgg2(E, months, "BOG");
  const lbl = (ms) =>
    !ms.length
      ? "—"
      : ms.length === 1
        ? monthName(ms[0])
        : `${monthName(ms[0])} – ${monthName(ms[ms.length - 1])}`;
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const pctS = (a, b) => `${fmtN(pct(a, b))}%`;
  const vs = (a, b, inv) => {
    if (!b) return "";
    const p = Math.round(((a - b) / Math.abs(b)) * 1000) / 10;
    const good = inv ? p <= 0 : p >= 0;
    return `<span style="color:${good ? "#1a7f45" : "#b00020"};font-weight:700">${p >= 0 ? "▲" : "▼"} ${Math.abs(p)}%</span> <span class="muted">vs ${esc(lbl(prevM))}</span>`;
  };
  const col = (v) => (v < 0 ? "#b00020" : "#1a7f45");
  const MESL = S.lang === "en" ? MON : MES;
  const isMonth = months.length === 1;
  const idxOpts = { mes: 12, bim: 6, tri: 4, sem: 2, ano: 1 }[st.p] || 1;
  const idxLabel = (i) =>
    st.p === "mes"
      ? MESL[i]
      : st.p === "bim"
        ? `${T("Bimestre", "Bimester")} ${i + 1}`
        : st.p === "tri"
          ? `${T("Trimestre", "Quarter")} ${i + 1}`
          : st.p === "sem"
            ? `${T("Semestre", "Half")} ${i + 1}`
            : "";
  const css = `<style>.fr{--ink:#0b0b0b;--red:#c40000}.fr .hero{background:#0b0b0b;color:#fff;border-radius:12px 12px 0 0;padding:14px 20px 0;position:relative;overflow:hidden}.fr .hero:after{content:"";position:absolute;right:0;top:0;border-style:solid;border-width:0 110px 110px 0;border-color:transparent var(--red) transparent transparent}.fr .eyebrow{color:#ff6b6b;font:800 12px var(--fd);letter-spacing:2px;text-transform:uppercase}.fr h1{font:900 italic 30px var(--fd);margin:4px 0;text-transform:uppercase;letter-spacing:.5px}.fr .tabs2{display:flex;gap:4px;margin-top:10px;background:#161616;border-radius:8px 8px 0 0;overflow-x:auto}.fr .tabs2 button{background:none;border:0;color:#aaa;font:700 13px var(--fd);letter-spacing:1px;text-transform:uppercase;padding:10px 16px;cursor:pointer;border-bottom:3px solid transparent;white-space:nowrap}.fr .tabs2 button.on{color:#fff;border-color:var(--red)}.fr .body{background:#fff;border:1px solid var(--line);border-top:0;border-radius:0 0 12px 12px;padding:4px 20px 16px}.fr .sec2{padding:14px 0;border-bottom:1px solid #eee}.fr .sec2:last-child{border-bottom:0}.fr .h2{font:800 15px var(--fd);letter-spacing:1px;text-transform:uppercase;border-left:4px solid var(--red);padding-left:9px;margin:0 0 4px}.fr .fsub{color:#6b6b6b;font-size:12.5px;margin:0 0 12px 13px}.fr .kpis{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid #e5e5e5;border-radius:10px;overflow:hidden}.fr .kpis>div{padding:11px 10px;text-align:center;border-right:1px solid #eee}.fr .kpis>div:last-child{border-right:0}.fr .kv2{font:900 italic 26px var(--fd);line-height:1.1}.fr .kl{font-size:11.5px;color:#666;text-transform:uppercase;letter-spacing:.5px;margin-top:6px}.fr .ks{font-size:11.5px;margin-top:4px}.fr .bcard{border:1px solid #e5e5e5;border-radius:10px;overflow:hidden}.fr .bcard .bh{background:#0b0b0b;color:#fff;font:900 italic 16px var(--fd);padding:12px 16px;text-transform:uppercase}.fr .row2{display:flex;justify-content:space-between;gap:10px;padding:8px 16px;border-bottom:1px solid #f0f0f0;font-size:13.5px}.fr .row2:last-child{border-bottom:0}.fr table.ft{width:100%;border-collapse:collapse;font-size:13px}.fr table.ft th{background:#0b0b0b;color:#fff;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.5px;padding:9px 10px}.fr table.ft td{padding:8px 10px;border-bottom:1px solid #f0f0f0}.fr table.ft tr:nth-child(even) td{background:#fafafa}.fr table.ft tfoot td{font-weight:800;border-top:2px solid #0b0b0b;background:#fff!important}.fr .n{text-align:right;white-space:nowrap}.fr .hb{display:grid;grid-template-columns:150px 1fr 190px;gap:12px;align-items:center;margin:7px 0;font-size:13px}.fr .hb .tr{height:16px;background:#f3f2ef;border-radius:3px;overflow:hidden}.fr .hb .tr i{display:block;height:100%;border-radius:3px}.fr .q4{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.fr .qc{border:1px solid #e5e5e5;border-radius:10px;padding:12px 14px}.fr .qc .t{font:700 12px var(--fd);color:#6b6b6b;text-transform:uppercase;margin-bottom:6px}.fr .big{font:900 italic 20px var(--fd)}.fr ul.an{margin:0;padding-left:18px}.fr ul.an li{margin:6px 0;font-size:13.5px}@media(max-width:800px){.fr .kpis,.fr .q4{grid-template-columns:repeat(2,1fr)}.fr .hb{grid-template-columns:100px 1fr 120px}.fr .kv2{font-size:20px}.fr h1{font-size:22px}.fr .sec2>table.ft{display:block;overflow-x:auto}}</style>`;
  let h =
    css +
    `<div class="card pad" style="margin-bottom:10px"><div class="toolbar" style="margin:0;flex-wrap:wrap"><div class="seg">${[
      ["mes", T("Mensual", "Monthly")],
      ["bim", T("Bimestral", "Bimonthly")],
      ["tri", T("Trimestral", "Quarterly")],
      ["sem", T("Semestral", "Half-year")],
      ["ano", T("Anual", "Annual")],
      ["custom", T("Personalizado", "Custom")],
    ]
      .map(
        ([k, l]) =>
          `<button data-fp="${k}" class="${st.p === k ? "on" : ""}">${l}</button>`,
      )
      .join("")}</div>
   ${st.p === "custom" ? `<input type="month" data-d1 value="${st.d1 || months[0] || curM}"><span class="muted">→</span><input type="month" data-d2 value="${st.d2 || months[months.length - 1] || curM}">` : `<select data-fy>${years.map((y) => `<option ${st.y === y ? "selected" : ""}>${y}</option>`).join("")}</select>${st.p !== "ano" ? `<select data-fi>${[...Array(idxOpts)].map((_, i) => `<option value="${i}" ${+st.i === i ? "selected" : ""}>${idxLabel(i)}</option>`).join("")}</select>` : ""}`}
   <select data-cmp><option value="prev" ${st.cmp === "prev" ? "selected" : ""}>${T("Comparar con el periodo anterior", "vs previous period")}</option><option value="yoy" ${st.cmp === "yoy" ? "selected" : ""}>${T("Comparar con el mismo periodo del año anterior", "vs same period last year")}</option></select><div class="sp"></div><button class="btn" data-fprint>${ic("file", 15)} ${T("Imprimir / PDF", "Print / PDF")}</button><button class="btn sm" data-fcsv>${ic("dl", 15)} CSV</button></div></div>`;
  h += `<div class="fr"><div class="hero"><img src="${LOGO}" alt="CSF" style="height:34px;filter:brightness(0) invert(1)"><div style="position:absolute;right:26px;top:20px;text-align:right;font-size:11.5px;color:#ddd;z-index:1;line-height:1.5">${T("USO INTERNO · GERENCIA", "INTERNAL USE · MANAGEMENT")}<br>${T("GENERADO POR", "GENERATED BY")} ${esc((S.me.name + " " + (S.me.last || "")).toUpperCase())}<br>${T("CORTE", "CUTOFF")}: ${esc(lbl(months).toUpperCase())}</div>
   <div class="eyebrow" style="margin-top:18px">${T("Estado financiero", "Financial statement")} · ${esc(T("Grupo CSF", "CSF Group"))}</div><h1>${T("Estado financiero", "Financial statement")} — ${esc(lbl(months))}</h1><div style="color:#ccc;font-size:13px;max-width:720px">${T("Resultados de las dos sedes (Medellín y Bogotá) con detalle por sede y comparaciones históricas desde el inicio de operaciones (septiembre 2025). Fuente: datos registrados en el sistema.", "Results of both locations with detail and historical comparisons since Sep 2025.")}</div>
   <div class="tabs2">${[
     ["res", T("Resumen general", "General summary")],
     ["MED", "Medellín"],
     ["BOG", "Bogotá"],
     ["tend", T("Tendencias y comparaciones", "Trends & comparisons")],
     [
       "cal",
       T("Calidad de datos", "Data quality") +
         (D.Q.length ? ` (${D.Q.length})` : ""),
     ],
     ["aj", T("Ajustes manuales", "Manual adjustments")],
   ]
     .map(
       ([k, l]) =>
         `<button data-tb="${k}" class="${st.tab === k ? "on" : ""}">${l}</button>`,
     )
     .join("")}</div></div><div class="body" data-frep>`;
  const kpis = (X, PX) =>
    `<div class="kpis"><div><div class="kv2">${money(X.tI)}</div><div class="kl">${T("Ingresos totales", "Total income")}</div><div class="ks">${vs(X.tI, PX.tI)}</div></div><div><div class="kv2">${money(X.tC)}</div><div class="kl">${T("Costos operativos", "Operating costs")}</div><div class="ks">${vs(X.tC, PX.tC, true)}</div></div><div><div class="kv2" style="color:${col(X.op)}">${money(X.op)}</div><div class="kl">${T("Resultado operativo", "Operating result")}</div><div class="ks">${T("Margen", "Margin")} ${pctS(X.op, X.tI)}</div></div><div><div class="kv2" style="color:#b04700">${money(X.tInv)}</div><div class="kl">${T("Inversión no recurrente", "Non-recurring investment")}</div><div class="ks muted">${T("No afecta el resultado operativo", "Excluded from operating result")}</div></div></div>`;
  const hbars = (obj, antes) =>
    ranking(
      Object.entries(obj)
        .filter((x) => x[1])
        .sort((a, b) => b[1] - a[1])
        .map(([k, v]) => ({
          k,
          t: esc(k),
          v,
          antes: antes ? antes[k] || 0 : null,
        })),
      { max: 10 },
    );
  /* Ingresos contra costos y, aparte, lo que quedó. Sin sede: el consolidado. */
  const tendencia = (ms, sede) => {
    const X = ms.map((m) => finAgg2(E, [m], sede));
    const on = (m) => months.includes(m) && ms.length > months.length;
    const dos = ms.map((m, i) => ({
      ...ejeMes(m, i),
      on: on(m),
      v: [X[i].tI, X[i].tC],
      tip: `${monthName(m)}\n${T("Ingresos", "Income")}: ${money(X[i].tI)}\n${T("Costos", "Costs")}: ${money(X[i].tC)}\n${T("Resultado", "Result")}: ${money(X[i].op)}`,
    }));
    const res = dos.map((p, i) => ({
      ...p,
      v: [X[i].op],
      tip: `${monthName(p.k)}\n${T("Resultado", "Result")}: ${money(X[i].op)}\n${T("Margen", "Margin")}: ${pctS(X[i].op, X[i].tI)}`,
    }));
    const cerr = res.filter((p, i) => !p.parcial && (X[i].tI || X[i].tC)),
      perd = cerr.filter((p) => p.v[0] < 0),
      prom = promedio(res);
    return `<div class="sec2"><div class="h2">${T("Ingresos y costos operativos por mes", "Income and operating costs by month")}</div><div class="fsub">${T("Cuando la columna roja supera a la azul, el mes cerró en pérdida.", "When the red column is taller than the blue one, the month closed at a loss.")}</div>${columnas(
      dos,
      {
        series: [
          { n: T("Ingresos", "Income"), c: AZUL },
          { n: T("Costos operativos", "Operating costs"), c: ROJO },
        ],
      },
    )}</div>
    <div class="sec2"><div class="h2">${T("Resultado operativo por mes", "Operating result by month")}</div><div class="fsub">${cerr.length ? `${T("Meses en pérdida", "Months at a loss")}: <b>${perd.length} ${T("de", "of")} ${cerr.length}</b>${perd.length ? ` (${perd.map((p) => finMlabel(p.k)).join(", ")})` : ""}.` : ""}</div>${columnas(res, { series: [{ n: T("Resultado", "Result"), c: VERDE }], signo: 1, alto: 150, ref: prom ? { v: prom, n: T("Promedio mensual", "Monthly average") } : null })}</div>`;
  };
  const doce = mesesHasta(months[months.length - 1] || curM, 12).filter(
    (m) => m >= FIN_START,
  );
  /* Qué conceptos explican la diferencia con el periodo de comparación */
  const movio = (X, PX) => {
    if (!PX.tI && !PX.tC) return "";
    const L = queMovio(X, PX);
    if (!L.length) return "";
    const dif = X.op - PX.op;
    return `<div class="sec2"><div class="h2">${T("Qué movió el resultado", "What moved the result")}</div><div class="fsub">${T("El resultado operativo", "The operating result")} ${dif >= 0 ? T("subió", "rose") : T("bajó", "fell")} <b>${money(Math.abs(dif))}</b> ${T("frente a", "vs.")} ${esc(lbl(prevM))}. ${T("En verde lo que ayudó y en rojo lo que restó.", "Green helped, red hurt.")}${months.includes(curM) ? ` <b>${T("Ojo: el mes en curso aún no termina.", "Note: the current month is not over.")}</b>` : ""}</div>${ranking(
      L.map((x) => ({
        k: x.k,
        t: `${esc(x.k)} <small>· ${x.ing ? T("ingreso", "income") : T("costo", "cost")} ${money(x.antes)} → ${money(x.v)}</small>`,
        v: x.d,
        val: (x.d > 0 ? "+" : "") + money(x.d),
      })),
      { signo: 1, parte: false, max: 8 },
    )}</div>`;
  };
  ponerGraficas();
  const ctable = (obj, title) => {
    const ar = Object.entries(obj)
      .filter((x) => x[1])
      .sort((a, b) => b[1] - a[1]);
    const t = ar.reduce((s, x) => s + x[1], 0);
    return ar.length
      ? `<table class="ft"><thead><tr><th>${T("Concepto", "Item")}</th><th class="n">${T("Valor", "Amount")}</th><th class="n">% ${T("del total", "of total")}</th></tr></thead><tbody>${ar.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${money(v)}</td><td class="n">${fmtN(pct(v, t))}%</td></tr>`).join("")}</tbody><tfoot><tr><td>TOTAL</td><td class="n">${money(t)}</td><td class="n">100%</td></tr></tfoot></table>`
      : `<p class="muted small" style="margin-left:13px">${T("Sin registros en el periodo.", "No records in this period.")}</p>`;
  };
  const bcard = (name, X) =>
    `<div class="bcard"><div class="bh">${name}</div><div class="row2"><span>${T("Ingresos totales", "Total income")}</span><b>${money(X.tI)}</b></div><div class="row2"><span>${T("Ingresos por alquiler", "Rental income")}</span><b>${money(X.alq)} <span class="muted" style="font-weight:500">(${pctS(X.alq, X.tI)})</span></b></div><div class="row2"><span>${T("Costo fijo", "Fixed cost")}</span><b>${money(X.tF)}</b></div><div class="row2"><span>${T("Costo variable", "Variable cost")}</span><b>${money(X.tV)}</b></div><div class="row2"><span>${T("Inversión no recurrente", "Non-recurring investment")}</span><b>${money(X.tInv)}</b></div><div class="row2" style="background:#fafafa"><b>${T("Resultado operativo", "Operating result")}</b><b style="color:${col(X.op)}">${money(X.op)} <span style="font-weight:500">(${pctS(X.op, X.tI)})</span></b></div></div>`;
  const nomMiss = months.filter(
    (m) =>
      !E.some((e) => e.ym === m && e.cat === "Salarios y seguridad social"),
  );
  const warnNom = nomMiss.length
    ? `<div class="notice amber" style="margin:14px 0 0">${ic("alert")}<div>${T("No hay nómina (salarios y seguridad social) registrada para", "No payroll recorded for")} <b>${nomMiss.map(finMlabel).join(", ")}</b>. ${T("El costo fijo y el resultado de ese periodo no la incluyen. Regístrala en la pestaña", "Fixed cost excludes it. Add it in")} <button type="button" class="lk" data-tb="aj">${T("Ajustes manuales", "Manual adjustments")}</button> ${T("(por sede y mes) o en Gastos y costos con el tipo Nómina.", "(per location and month) or in Expenses.")}</div></div>`
    : "";
  const weeks = (sede) => {
    if (!isMonth) return "";
    const ym = months[0];
    const last = new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();
    const W = [1, 2, 3, 4, 5]
      .map((n) => {
        const a = (n - 1) * 7 + 1,
          b = Math.min(n * 7, last);
        return {
          n,
          a,
          b,
          v: E.filter(
            (e) =>
              e.ym === ym &&
              e.sede === sede &&
              e.k === "ing" &&
              e.cat === "Alquiler" &&
              +e.f.slice(8, 10) >= a &&
              +e.f.slice(8, 10) <= b,
          ).reduce((s, e) => s + e.v, 0),
        };
      })
      .filter((w) => w.a <= last);
    const mx = Math.max(1, ...W.map((w) => w.v));
    const tot = W.reduce((s, w) => s + w.v, 0);
    const M3 = MESL[+ym.slice(5) - 1].slice(0, 3);
    return `<div class="sec2"><div class="h2">${T("Ingreso de alquiler semana a semana", "Rental income week by week")}</div><div class="fsub">${esc(monthName(ym))} · ${W.length} ${T("semanas", "weeks")}</div>${W.map((w) => `<div class="hb"><span>${T("Semana", "Week")} ${w.n} <span class="muted">(${w.a}–${w.b} ${M3})</span></span><div class="tr"><i style="width:${(w.v / mx) * 100}%;background:#1f5fbf"></i></div><b class="n">${money(w.v)}</b></div>`).join("")}<div class="hb" style="border-top:1px solid #eee;padding-top:8px"><b>${T("Total alquiler del mes", "Monthly rental total")}</b><span></span><b class="n">${money(tot)}</b></div></div>`;
  };
  const topMotos = (sede) => {
    const m = {};
    for (const e of E.filter(
      (e) =>
        months.includes(e.ym) &&
        e.sede === sede &&
        e.k === "ing" &&
        e.cat === "Alquiler" &&
        e.placa,
    )) {
      m[e.placa] = (m[e.placa] || 0) + e.v;
    }
    const ar = Object.entries(m)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10);
    if (!ar.length) return "";
    const mx = ar[0][1];
    return `<div class="sec2"><div class="h2">${T("Motos que más ingreso de alquiler generaron", "Top rental earning bikes")}</div><div class="fsub">${T("Top 10 del periodo", "Top 10 in period")}</div>${ar.map(([p, v]) => `<div class="hb"><span>${plateH(p)} <span class="small muted">${esc((motoBy(p) || {}).modelo || "")}</span></span><div class="tr"><i style="width:${(v / mx) * 100}%;background:#1f5fbf"></i></div><b class="n">${money(v)}</b></div>`).join("")}</div>`;
  };
  const analisis = () => {
    const L = [];
    if (A.tI) {
      L.push(
        `${esc(lbl(months))} ${T("cerró con un resultado operativo consolidado de", "closed with a consolidated operating result of")} <b style="color:${col(A.op)}">${money(A.op)}</b> (${T("margen", "margin")} ${pctS(A.op, A.tI)})${P.tI ? `, ${A.op >= P.op ? T("mejor", "better") : T("menor", "lower")} ${T("que el periodo anterior", "than the previous period")} (${money(P.op)})` : ""}.`,
      );
      L.push(
        `${T("Resultado operativo por sede", "Operating result by branch")}: Medellín <b style="color:${col(AM.op)}">${money(AM.op)}</b> · Bogotá <b style="color:${col(AB.op)}">${money(AB.op)}</b>.` +
          (AB.op < 0 && AB.tI
            ? ` ${T("Bogotá opera con pérdida en el periodo", "Bogotá operates at a loss")}${AB.fijo["Alquiler del local"] ? ` (${T("el arriendo equivale al", "rent equals")} ${pctS(AB.fijo["Alquiler del local"], AB.tI)} ${T("de sus ingresos", "of its income")})` : ""}.`
            : ""),
      );
      L.push(
        `${T("El alquiler es el núcleo del negocio", "Rental is the core")}: ${pctS(AM.alq, AM.tI)} ${T("de los ingresos de Medellín y", "of Medellín income and")} ${pctS(AB.alq, AB.tI)} ${T("de Bogotá.", "of Bogotá.")}`,
      );
      L.push(
        `${T("Medellín aporta", "Medellín contributes")} ${pctS(AM.tI, A.tI)} ${T("de los ingresos totales y Bogotá", "of total income and Bogotá")} ${pctS(AB.tI, A.tI)}.`,
      );
      const topV = Object.entries(Object.assign({}, A.var)).sort(
        (a, b) => b[1] - a[1],
      )[0];
      if (topV)
        L.push(
          `${T("El mayor costo variable fue", "Largest variable cost")} <b>${esc(topV[0])}</b> (${money(topV[1])}, ${pctS(topV[1], A.tV)} ${T("del costo variable", "of variable cost")}).`,
        );
      if (A.tInv)
        L.push(
          `${T("La inversión no recurrente fue de", "Non-recurring investment")} <b>${money(A.tInv)}</b>${A.tC ? ` (${fmtN(Math.round((A.tInv / A.tC) * 10) / 10)}× ${T("los costos operativos", "operating costs")})` : ""}: ${Object.entries(
            A.inv,
          )
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => `${esc(k)} ${money(v)}`)
            .join(", ")}.`,
        );
      if (A.tOI)
        L.push(
          `${T("Otras líneas de negocio (Revcore y Compraventa) dejaron", "Other business lines left")} <b style="color:${col(A.otro)}">${money(A.otro)}</b>, ${T("fuera del resultado operativo del alquiler.", "outside rental operating result.")}`,
        );
      if (nomMiss.length)
        L.push(
          `<span style="color:#b04700">${T("Atención: falta registrar la nómina de", "Note: payroll missing for")} ${nomMiss.map(finMlabel).join(", ")}; ${T("el resultado real será menor.", "real result will be lower.")}</span>`,
        );
    }
    return `<div class="sec2"><div class="h2">${T("Análisis del periodo", "Period analysis")}</div><ul class="an">${
      L.filter(Boolean)
        .map((x) => `<li>${x}</li>`)
        .join("") ||
      `<li class="muted">${T("Sin datos en el periodo.", "No data.")}</li>`
    }</ul></div>`;
  };
  if (st.tab === "res") {
    h += `<div class="sec2"><div class="h2">${T("Cifras clave", "Key figures")} · ${esc(lbl(months))}</div><div class="fsub">${T("Consolidado de las dos sedes (Medellín + Bogotá).", "Both locations consolidated.")}</div>${kpis(A, P)}${warnNom}</div>
    ${movio(A, P)}
    <div class="sec2"><div class="h2">${T("Comparación por sede", "Branch comparison")}</div><div class="fsub">${T("Cada sede maneja sus propios ingresos, costos y resultado.", "Each branch manages its own income, costs and result.")}</div><div class="grid g2" style="gap:10px">${bcard("Medellín", AM)}${bcard("Bogotá", AB)}</div></div>
    <div class="sec2"><div class="h2">${T("Participación de cada sede", "Share of each branch")}</div>${[
      [T("Ingresos", "Income"), AM.tI, AB.tI],
      [T("Costos operativos", "Operating costs"), AM.tC, AB.tC],
    ]
      .map(
        ([l, a, b]) =>
          `<div class="hb"><span>${l}</span><div class="tr" style="display:flex"><i style="width:${pct(a, a + b)}%;background:#0b0b0b;border-radius:3px 0 0 3px"></i><i style="width:${pct(b, a + b)}%;background:#c40000;border-radius:0 3px 3px 0"></i></div><b class="n">${fmtN(pct(a, a + b))}% / ${fmtN(pct(b, a + b))}%</b></div>`,
      )
      .join(
        "",
      )}<div class="small" style="margin-top:6px"><span style="display:inline-block;width:10px;height:10px;background:#0b0b0b"></span> Medellín &nbsp; <span style="display:inline-block;width:10px;height:10px;background:#c40000"></span> Bogotá</div></div>
    <div class="sec2"><div class="h2">${T("Estado de resultados consolidado", "Consolidated income statement")}</div><div class="fsub">${T("Ingresos − costo fijo − costo variable = resultado operativo. La inversión no recurrente se muestra aparte.", "Income − fixed − variable = operating result.")}</div><table class="ft"><thead><tr><th>${T("Concepto", "Item")}</th><th class="n">Medellín</th><th class="n">Bogotá</th><th class="n">${T("Total", "Total")}</th><th class="n">% ${T("ingresos", "income")}</th></tr></thead><tbody>
      ${[
        [T("Ingresos operacionales", "Operating income"), "tI", 1],
        [T("(−) Costo fijo", "(−) Fixed cost"), "tF"],
        [T("(−) Costo variable", "(−) Variable cost"), "tV"],
        [T("= Resultado operativo", "= Operating result"), "op", 1],
        [T("Otras líneas (Revcore + Compraventa)", "Other lines"), "otro"],
        [
          T(
            "= Resultado después de otras líneas",
            "= Result after other lines",
          ),
          "neto",
          1,
        ],
        [
          T(
            "Inversión no recurrente (aparte)",
            "Non-recurring investment (separate)",
          ),
          "tInv",
        ],
        [T("Flujo después de inversión", "Cash after investment"), null, 1],
      ]
        .map(([l, k, b]) => {
          const g = (X) => (k ? X[k] : X.neto - X.tInv);
          return `<tr style="${b ? "font-weight:800" : ""}"><td>${l}</td><td class="n" style="${b ? `color:${col(g(AM))}` : ""}">${money(g(AM))}</td><td class="n" style="${b ? `color:${col(g(AB))}` : ""}">${money(g(AB))}</td><td class="n" style="${b ? `color:${col(g(A))}` : ""}">${money(g(A))}</td><td class="n">${pctS(g(A), A.tI)}</td></tr>`;
        })
        .join("")}</tbody></table></div>
    ${A.tOI ? `<div class="sec2"><div class="h2">${T("Otras líneas de negocio", "Other business lines")}</div><div class="fsub">${T("Revcore y Compraventa se muestran aparte para no mezclarlas con la operación de alquiler.", "Shown separately from rental operations.")}</div><div class="grid g2" style="gap:10px"><div>${ctable(A.oi)}</div><div>${ctable(A.oc)}</div></div><div class="row2" style="font-weight:800;margin-top:6px"><span>${T("Resultado de otras líneas", "Other lines result")}</span><span style="color:${col(A.otro)}">${money(A.otro)}</span></div></div>` : ""}
    ${analisis()}`;
  } else if (st.tab === "MED" || st.tab === "BOG") {
    const X = st.tab === "MED" ? AM : AB,
      PX = finAgg2(E, prevM, st.tab),
      nm = sedeN(st.tab);
    h += `<div class="sec2"><div class="h2">${T("Resumen", "Summary")} ${esc(nm)}</div>${kpis(X, PX)}${warnNom}</div>
    ${movio(X, PX)}${tendencia(doce, st.tab)}
    <div class="sec2"><div class="h2">${T("Ingresos por categoría", "Income by category")}</div><div class="fsub">${X.tI ? `${T("El alquiler representa el", "Rental is")} ${pctS(X.alq, X.tI)} ${T("de los ingresos de la sede.", "of income.")}` : ""}</div>${hbars(X.ing, PX.tI ? PX.ing : null)}</div>
    <div class="sec2"><div class="h2">${T("Costo fijo", "Fixed cost")}</div><div class="fsub">${T("Arriendo, nómina y seguridad social, servicios públicos y otros costos recurrentes.", "Rent, payroll and recurring costs.")}</div>${ctable(X.fijo)}</div>
    <div class="sec2"><div class="h2">${T("Costo variable", "Variable cost")}</div><div class="fsub">${T("Costos que dependen de la operación del mes.", "Costs depending on operations.")}</div>${ctable(X.var)}</div>
    <div class="sec2"><div class="h2">${T("Inversión no recurrente", "Non-recurring investment")}</div><div class="fsub">${T("Compra de motos, seguros de motos, adecuaciones e impuestos y trámites. No afecta el resultado operativo.", "Not included in operating result.")}</div>${X.tInv ? ctable(X.inv) : `<p class="muted small" style="margin-left:13px">${T("Esta sede no tuvo inversión no recurrente en el periodo.", "No investment in this period.")}</p>`}</div>
    <div class="sec2"><div class="h2">${T("Resultado de la sede", "Branch result")}</div><table class="ft"><tbody><tr><td>${T("Ingresos totales", "Total income")}</td><td class="n">${money(X.tI)}</td></tr><tr><td>${T("(−) Costo fijo", "(−) Fixed cost")}</td><td class="n">${money(X.tF)}</td></tr><tr><td>${T("(−) Costo variable", "(−) Variable cost")}</td><td class="n">${money(X.tV)}</td></tr></tbody><tfoot><tr><td>${T("Resultado operativo", "Operating result")}</td><td class="n" style="color:${col(X.op)}">${money(X.op)} (${pctS(X.op, X.tI)})</td></tr></tfoot></table></div>
    ${weeks(st.tab)}${topMotos(st.tab)}`;
  } else if (st.tab === "tend") {
    const end = months[months.length - 1] || curM;
    const ms = allM.filter((m) => m <= end && m >= FIN_START);
    const per = ms.map((m) => ({ m, a: finAgg2(E, [m]) }));
    h += `${tendencia(ms)}
    <div class="sec2"><div class="h2">${T("Detalle mes a mes", "Month by month")}</div><div class="tbl-wrap"><table class="ft"><thead><tr><th>${T("Mes", "Month")}</th><th class="n">${T("Ingresos", "Income")}</th><th class="n">${T("Alquiler", "Rental")}</th><th class="n">${T("Costo fijo", "Fixed")}</th><th class="n">${T("Costo variable", "Variable")}</th><th class="n">${T("Resultado operativo", "Op. result")}</th><th class="n">${T("Margen", "Margin")}</th><th class="n">${T("Inversión", "Investment")}</th></tr></thead><tbody>${per.map((x) => `<tr><td>${finMlabel(x.m)}${!E.some((e) => e.ym === x.m && e.cat === "Salarios y seguridad social") ? ` <span title="${T("Sin nómina registrada", "No payroll recorded")}" style="color:#b04700">*</span>` : ""}</td><td class="n">${money(x.a.tI)}</td><td class="n">${money(x.a.alq)}</td><td class="n">${money(x.a.tF)}</td><td class="n">${money(x.a.tV)}</td><td class="n" style="color:${col(x.a.op)};font-weight:700">${money(x.a.op)}</td><td class="n">${pctS(x.a.op, x.a.tI)}</td><td class="n">${money(x.a.tInv)}</td></tr>`).join("")}</tbody><tfoot><tr><td>Total</td>${["tI", "alq", "tF", "tV", "op"].map((k) => `<td class="n">${money(per.reduce((s, x) => s + x.a[k], 0))}</td>`).join("")}<td class="n">${pctS(
      per.reduce((s, x) => s + x.a.op, 0),
      per.reduce((s, x) => s + x.a.tI, 0),
    )}</td><td class="n">${money(per.reduce((s, x) => s + x.a.tInv, 0))}</td></tr></tfoot></table></div><div class="small muted" style="margin-top:4px">* ${T("Mes sin nómina registrada: su costo fijo está incompleto.", "Month without payroll recorded.")}</div></div>`;
    const qOf = (m) => {
      const [y, mo] = m.split("-").map(Number);
      const fy = mo >= 9 ? y : y - 1;
      const q = Math.floor(((mo - 9 + 12) % 12) / 3) + 1;
      return { k: `${fy}-Q${q}`, fy, q };
    };
    const Qs = {};
    for (const x of per) {
      const q = qOf(x.m);
      (Qs[q.k] = Qs[q.k] || { q, ms: [] }).ms.push(x.m);
    }
    const qcard = (t, ms2) => {
      const a = finAgg2(E, ms2);
      return `<div class="qc"><div class="t">${t}</div><div class="row2" style="padding:5px 0"><span>${T("Ingresos", "Income")}</span><b>${money(a.tI)}</b></div><div class="row2" style="padding:5px 0"><span>${T("Costos", "Costs")}</span><b>${money(a.tC)}</b></div><div class="big" style="color:${col(a.op)};margin-top:6px">${money(a.op)}</div><div class="small muted">${ms2.length} ${T("mes(es)", "month(s)")} · ${T("margen", "margin")} ${pctS(a.op, a.tI)}</div></div>`;
    };
    h += `<div class="sec2"><div class="h2">${T("Comparación trimestral", "Quarterly comparison")}</div><div class="fsub">${T("Trimestres fiscales desde el inicio de operaciones en septiembre.", "Fiscal quarters since September.")}</div><div class="q4">${Object.values(
      Qs,
    )
      .map((o) => qcard(`Q${o.q.q} · ${o.ms.map(finMlabel).join(" · ")}`, o.ms))
      .join("")}</div></div>`;
    const Ss = {};
    for (const x of per) {
      const [y, mo] = x.m.split("-").map(Number);
      const fy = mo >= 9 ? y : y - 1;
      const s = mo >= 9 || mo <= 2 ? 1 : 2;
      const k = `${s === 1 ? fy : fy}-${s}`;
      (Ss[k] = Ss[k] || { s, fy, ms: [] }).ms.push(x.m);
    }
    h += `<div class="sec2"><div class="h2">${T("Comparación semestral", "Semester comparison")}</div><div class="grid g2" style="gap:10px">${Object.values(
      Ss,
    )
      .map((o) =>
        qcard(
          `${T("Semestre", "Semester")} ${o.s} · ${finMlabel(o.ms[0])} – ${finMlabel(o.ms[o.ms.length - 1])}`,
          o.ms,
        ),
      )
      .join("")}</div></div>`;
    const Ys = {};
    for (const x of per)
      (Ys[x.m.slice(0, 4)] = Ys[x.m.slice(0, 4)] || []).push(x.m);
    h += `<div class="sec2"><div class="h2">${T("Comparación anual", "Year-over-year comparison")}</div><div class="fsub">${T("Comparables por promedio mensual, no por magnitud total, cuando los años tienen distinto número de meses.", "Compare by monthly average.")}</div><div class="grid g2" style="gap:10px">${Object.entries(
      Ys,
    )
      .map(([y, ms2]) => {
        const a = finAgg2(E, ms2);
        return `<div class="bcard"><div class="bh" style="${y === String(now.getFullYear()) ? "" : "background:#666"}">${y} <span style="font:600 12px var(--fb);font-style:normal">(${ms2.length} ${T("meses", "months")})</span></div><div class="row2"><span>${T("Ingresos totales", "Total income")}</span><b>${money(a.tI)}</b></div><div class="row2"><span>${T("Costos operativos", "Operating costs")}</span><b>${money(a.tC)}</b></div><div class="row2"><b>${T("Resultado operativo", "Operating result")}</b><b style="color:${col(a.op)}">${money(a.op)}</b></div><div class="row2"><span>${T("Promedio mensual de ingresos", "Monthly avg income")}</span><b>${money(a.tI / ms2.length)}</b></div><div class="row2"><span>${T("Promedio mensual de resultado", "Monthly avg result")}</span><b style="color:${col(a.op)}">${money(a.op / ms2.length)}</b></div></div>`;
      })
      .join("")}</div></div>`;
    const inv = finAgg2(
      E,
      per.map((x) => x.m),
    ).inv;
    h += `<div class="sec2"><div class="h2">${T("Inversión no recurrente acumulada", "Accumulated non-recurring investment")}</div><div class="fsub">${T("Compra de motos, seguros, adecuaciones e impuestos, acumulado en", "Accumulated over")} ${per.length} ${T("meses.", "months.")}</div>${ctable(inv)}</div>`;
    const fest = (m) =>
      [...festivosCO(+m.slice(0, 4))].filter((f) => f.startsWith(m)).sort();
    const fm = per.map((x) => ({ m: x.m, f: fest(x.m), v: x.a.tI }));
    const wf = fm.filter((x) => x.f.length),
      nf = fm.filter((x) => !x.f.length);
    const avg = (a) =>
      a.length ? a.reduce((s, x) => s + x.v, 0) / a.length : 0;
    h += `<div class="sec2"><div class="h2">${T("Meses con festivos y su desempeño", "Months with holidays")}</div><table class="ft"><thead><tr><th>${T("Mes", "Month")}</th><th>${T("Festivos", "Holidays")}</th><th class="n">${T("Ingresos", "Income")}</th></tr></thead><tbody>${fm.map((x) => `<tr><td>${finMlabel(x.m)}</td><td>${x.f.length ? x.f.map((f) => `<span class="pill" style="margin:1px">${pd(f).getDate()} ${MESL[pd(f).getMonth()].slice(0, 3)} · ${WD7()[(pd(f).getDay() + 6) % 7]}</span>`).join(" ") : `<span class="muted small">${T("Sin festivos", "No holidays")}</span>`}</td><td class="n">${money(x.v)}</td></tr>`).join("")}</tbody></table><div class="small muted" style="margin-top:6px">${T("Promedio de meses CON festivo", "Average WITH holiday")}: <b>${money(avg(wf))}</b> (${wf.length}) · ${T("SIN festivo", "WITHOUT")}: <b>${money(avg(nf))}</b> (${nf.length})</div></div>`;
  } else if (st.tab === "cal") {
    const qs = D.Q.slice().sort((a, b) => b.v - a.v);
    const inPer = A.L;
    const pv = inPer
      .filter((e) => e.cat === "Pagos varios")
      .sort((a, b) => b.v - a.v);
    h += `<div class="sec2"><div class="h2">${T("Calidad de los datos", "Data quality")}</div><div class="fsub">${T("Registros que no entran en el informe porque tienen problemas, y puntos a revisar para que las cifras sean exactas.", "Records excluded and items to check.")}</div>
    <div class="grid g3" style="gap:10px;margin-bottom:10px"><div class="qc"><div class="t">${T("Excluidos del informe", "Excluded")}</div><div class="big">${qs.length}</div><div class="small muted">${money(qs.reduce((s, x) => s + x.v, 0))}</div></div><div class="qc"><div class="t">${T("Meses sin nómina", "Months without payroll")}</div><div class="big" style="color:${nomMiss.length ? "#b04700" : "#1a7f45"}">${allM.filter((m) => m >= FIN_START && m <= curM && !E.some((e) => e.ym === m && e.cat === "Salarios y seguridad social")).length}</div><div class="small muted">${T("desde sep 2025", "since Sep 2025")}</div></div><div class="qc"><div class="t">${T("“Pagos varios” en el periodo", "“Misc payments” in period")}</div><div class="big">${money(pv.reduce((s, x) => s + x.v, 0))}</div><div class="small muted">${pv.length} ${T("registros sin categoría específica", "uncategorized")}</div></div></div>
    ${
      qs.length
        ? `<div class="tbl-wrap"><table class="ft"><thead><tr><th>${T("Problema", "Issue")}</th><th>${T("Fecha", "Date")}</th><th>${T("Sección", "Section")}</th><th>${T("Detalle", "Detail")}</th><th class="n">${T("Valor", "Amount")}</th></tr></thead><tbody>${qs
            .slice(0, 200)
            .map(
              (x, i) =>
                `<tr data-qi="${i}" style="cursor:pointer"><td><span class="pill amber">${esc(x.prob)}</span></td><td class="nw">${esc(x.f || "—")}</td><td>${esc(ACT_MOD[x.mod] || x.mod)}</td><td class="small">${esc(x.desc || x.cat)}</td><td class="n">${money(x.v)}</td></tr>`,
            )
            .join(
              "",
            )}</tbody></table></div><div class="small muted" style="margin-top:4px">${T("Toca un registro para abrirlo y corregir su fecha o sede.", "Tap to open and fix.")}</div>`
        : `<p style="color:#1a7f45;margin-left:13px">✓ ${T("No hay registros con problemas.", "No problem records.")}</p>`
    }</div>
    ${
      pv.length
        ? `<div class="sec2"><div class="h2">${T("Registros en “Pagos varios” del periodo", "“Misc payments” records")}</div><div class="fsub">${T("Si alguno pertenece a otra categoría, cambia su tipo en Gastos y costos y el informe se ajusta solo.", "Change their type in Expenses to reclassify.")}</div><table class="ft"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Detalle", "Detail")}</th><th>${T("Sede", "Location")}</th><th class="n">${T("Valor", "Amount")}</th></tr></thead><tbody>${pv
            .slice(0, 60)
            .map(
              (x, i) =>
                `<tr data-pv="${i}" style="cursor:pointer"><td class="nw">${fd(x.f)}</td><td class="small">${esc(x.desc)}</td><td>${esc(sedeN(x.sede))}</td><td class="n">${money(x.v)}</td></tr>`,
            )
            .join("")}</tbody></table></div>`
        : ""
    }`;
    S._finQ = { qs, pv };
  } else if (st.tab === "aj") {
    const aj = (S.cache.fin_ajuste || [])
      .slice()
      .sort((a, b) => String(b.data.ym).localeCompare(String(a.data.ym)));
    h += `<div class="sec2"><div class="h2">${T("Ajustes manuales", "Manual adjustments")}</div><div class="fsub">${T("Para costos o ingresos que no se registran en otras secciones del sistema (por ejemplo, la nómina mensual por sede). Solo los ven y editan los super administradores.", "For items not recorded elsewhere, e.g. monthly payroll per location.")}</div>
    <div class="toolbar"><button class="btn pri" data-ajnew>${ic("plus", 16)} ${T("Nuevo ajuste", "New adjustment")}</button><button class="btn" data-ajnom>${T("Registrar nómina de un mes", "Record a month payroll")}</button></div>
    ${aj.length ? `<table class="ft"><thead><tr><th>${T("Mes", "Month")}</th><th>${T("Sede", "Location")}</th><th>${T("Tipo", "Type")}</th><th>${T("Concepto", "Item")}</th><th class="n">${T("Valor", "Amount")}</th><th>${T("Nota", "Note")}</th><th></th></tr></thead><tbody>${aj.map((r) => `<tr><td>${finMlabel(r.data.ym)}</td><td>${esc(sedeN(r.data.sede))}</td><td>${esc({ fijo: T("Costo fijo", "Fixed cost"), var: T("Costo variable", "Variable cost"), inv: T("Inversión", "Investment"), ing: T("Ingreso", "Income") }[r.data.grupo] || "")}</td><td>${esc(r.data.concepto)}</td><td class="n">${money(r.data.valor)}</td><td class="small">${esc(r.data.nota || "")}</td><td class="nw"><button class="btn sm ghost" data-ajed="${r.id}">${ic("edit", 13)}</button><button class="btn sm ghost" data-ajdel="${r.id}">${ic("trash", 13)}</button></td></tr>`).join("")}</tbody></table>` : `<p class="muted small" style="margin-left:13px">${T("Aún no hay ajustes.", "No adjustments yet.")}</p>`}</div>`;
  }
  h += `<div class="small muted" style="margin-top:14px;border-top:1px solid #eee;padding-top:10px">${T("Fuentes: Ventas e ingresos, Gastos y costos (clasificados por su tipo original), Cajas menores sin gasto o venta asociada, Revcore, Compraventa y ajustes manuales. Las ventas de motos de Compraventa no se cuentan como ingreso operativo. Valores con IVA, tal como se registraron.", "Sources: income, expenses, petty cash, Revcore, dealership and manual adjustments.")}</div></div></div>`;
  el.innerHTML = h;
  const re = () => viewReportes(el);
  el.onclick = async (e) => {
    const tb = e.target.closest("[data-tb]");
    if (tb) {
      st.tab = tb.dataset.tb;
      return re();
    }
    const fp = e.target.closest("[data-fp]");
    if (fp) {
      st.p = fp.dataset.fp;
      st.i = st.p === "mes" ? Math.max(0, now.getMonth() - 1) : 0;
      return re();
    }
    const qi = e.target.closest("[data-qi]");
    if (qi) {
      const x = S._finQ.qs[+qi.dataset.qi];
      const rr = (S.cache[x.mod] || []).find((r) => r.id === x.id);
      if (rr) showDetail(x.mod, rr);
      return;
    }
    const pvv = e.target.closest("tr[data-pv]");
    if (pvv) {
      const x = S._finQ.pv[+pvv.dataset.pv];
      const rr = (S.cache[x.mod] || []).find((r) => r.id === x.id);
      if (rr) showDetail(x.mod, rr);
      return;
    }
    if (e.target.closest("[data-ajnew]") || e.target.closest("[data-ajed]")) {
      const id = (e.target.closest("[data-ajed]") || {}).dataset;
      const rec =
        id && id.ajed
          ? (S.cache.fin_ajuste || []).find((r) => r.id === id.ajed)
          : null;
      return finAjForm(rec, re);
    }
    if (e.target.closest("[data-ajnom]")) return finNomForm(re);
    const del = e.target.closest("[data-ajdel]");
    if (del) {
      if (!(await confirmBox(T("¿Eliminar este ajuste?", "Delete?")))) return;
      await delRec("fin_ajuste", del.dataset.ajdel);
      S.cache.fin_ajuste = (S.cache.fin_ajuste || []).filter(
        (r) => r.id !== del.dataset.ajdel,
      );
      return re();
    }
    if (e.target.closest("[data-fprint]")) {
      const w = window.open("", "_blank");
      if (!w)
        return toast(T("Permite las ventanas emergentes", "Allow pop-ups"), 1);
      const cssAll = documentCss();
      w.document.write(
        `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${T("Estado financiero", "Financial statement")} · ${esc(lbl(months))}</title><style>${cssAll}body{background:#fff;padding:20px;height:auto;overflow:auto}.tabs2 button:not(.on){display:none}.sec2,.bcard,.qc{break-inside:avoid}@media print{body{padding:6mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>${el.querySelector(".fr").outerHTML}<script>setTimeout(()=>print(),700)<\/script></body></html>`,
      );
      w.document.close();
      return;
    }
    if (e.target.closest("[data-fcsv]")) {
      const rows = [];
      const add = (sec, o, sd) => {
        for (const [k, v] of Object.entries(o))
          rows.push({ data: { sede: sd, sec, cat: k, val: v } });
      };
      for (const [sd, X] of [
        ["Medellín", AM],
        ["Bogotá", AB],
        ["Total", A],
      ]) {
        add("Ingresos", X.ing, sd);
        add("Costo fijo", X.fijo, sd);
        add("Costo variable", X.var, sd);
        add("Inversión no recurrente", X.inv, sd);
        add("Otras líneas · ingresos", X.oi, sd);
        add("Otras líneas · costos", X.oc, sd);
        rows.push({
          data: {
            sede: sd,
            sec: "RESULTADO",
            cat: "Resultado operativo",
            val: X.op,
          },
        });
      }
      return csvExport(
        "estado_financiero_" +
          (months[0] || "") +
          "_" +
          (months[months.length - 1] || ""),
        [
          { k: "sede", l: ["Sede", "Location"] },
          { k: "sec", l: ["Sección", "Section"] },
          { k: "cat", l: ["Concepto", "Item"] },
          { k: "val", l: ["Valor", "Amount"] },
        ],
        rows,
      );
    }
  };
  el.onchange = (e) => {
    const t = e.target;
    if (t.matches("[data-fy]")) st.y = t.value;
    else if (t.matches("[data-fi]")) st.i = +t.value;
    else if (t.matches("[data-cmp]")) st.cmp = t.value;
    else if (t.matches("[data-d1]")) st.d1 = t.value;
    else if (t.matches("[data-d2]")) st.d2 = t.value;
    else return;
    if (st.d1 && st.d2 && st.d1 > st.d2) [st.d1, st.d2] = [st.d2, st.d1];
    re();
  };
}

const FIN_AJ_CON = {
  fijo: [
    "Salarios y seguridad social",
    "Personal publicidad y fotografía",
    "Alquiler del local",
    "Servicios públicos",
    "Otros costos fijos",
  ],
  var: [
    "Campañas publicitarias",
    "Mantenimientos y servicios técnicos",
    "Repuestos",
    "Celular e internet",
    "Pagos varios",
  ],
  inv: [
    "Compra de motos",
    "Seguros de motos",
    "Adecuación de locales y equipos",
    "Impuestos, matrículas y trámites",
    "Otras inversiones",
  ],
  ing: ["Alquiler", "Otros ingresos"],
};

function finAjForm(rec, done) {
  const d = rec
    ? rec.data
    : {
        ym: curYM(),
        sede: "MED",
        grupo: "fijo",
        concepto: "Salarios y seguridad social",
      };
  const m = modal(
    rec
      ? T("Editar ajuste", "Edit adjustment")
      : T("Nuevo ajuste", "New adjustment"),
    `<form class="form"><div class="f w2"><label>${T("Mes", "Month")}</label><input type="month" data-a="ym" value="${esc(d.ym)}"></div><div class="f w2"><label>${T("Sede", "Location")}</label><select data-a="sede"><option value="MED" ${d.sede === "MED" ? "selected" : ""}>Medellín</option><option value="BOG" ${d.sede === "BOG" ? "selected" : ""}>Bogotá</option></select></div><div class="f w2"><label>${T("Tipo", "Type")}</label><select data-a="grupo">${[
      ["fijo", T("Costo fijo", "Fixed cost")],
      ["var", T("Costo variable", "Variable cost")],
      ["inv", T("Inversión no recurrente", "Investment")],
      ["ing", T("Ingreso", "Income")],
    ]
      .map(
        ([k, l]) =>
          `<option value="${k}" ${d.grupo === k ? "selected" : ""}>${l}</option>`,
      )
      .join(
        "",
      )}</select></div><div class="f w3"><label>${T("Concepto", "Item")}</label><input data-a="concepto" list="dlaj" value="${esc(d.concepto || "")}"><datalist id="dlaj">${Object.values(
      FIN_AJ_CON,
    )
      .flat()
      .map((x) => `<option value="${esc(x)}">`)
      .join(
        "",
      )}</datalist></div><div class="f w3"><label>${T("Valor", "Amount")}</label><input data-a="valor" data-money value="${num(d.valor) ? mIn(d.valor) : ""}"></div><div class="f w6"><label>${T("Nota / soporte", "Note")}</label><input data-a="nota" value="${esc(d.nota || "")}"></div></form>`,
    {
      size: "sm",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Guardar", "Save")}</button>`,
    },
  );
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) {
      moneyFmt(e.target, e);
    }
  });
  $("[data-ok]", m).onclick = unaVez(async () => {
    const g = (k) => $(`[data-a="${k}"]`, m).value;
    const nd = {
      ym: g("ym"),
      sede: g("sede"),
      grupo: g("grupo"),
      concepto: g("concepto").trim(),
      valor: num(g("valor")),
      nota: g("nota"),
    };
    if (!nd.ym || !nd.concepto || !nd.valor)
      return toast(
        T("Completa mes, concepto y valor", "Fill month, item and amount"),
        1,
      );
    try {
      await saveRec("fin_ajuste", rec, nd, null, nd.ym);
      m.remove();
      toast(T("Ajuste guardado", "Saved"));
      done();
    } catch (err) {
      toast(errMsg(err), 1);
    }
  });
}

async function finNomForm(done) {
  const ps = await load("pagos").catch(() => []);
  const nom = ps
    .filter(
      (r) =>
        r.data.activo !== "No" &&
        ["Salarios", "Honorarios", "Seguridad social"].includes(
          r.data.concepto,
        ),
    )
    .reduce((s, r) => s + num(r.data.valor), 0);
  const m = modal(
    T("Registrar nómina del mes", "Record monthly payroll"),
    `<div class="notice blue" style="margin-bottom:10px">${ic("info")}<div>${T("Escribe el total de salarios y seguridad social pagado en cada sede ese mes. Como referencia, la nómina mensual registrada hoy en Pagos mensuales suma", "Enter payroll per location. Current Pagos mensuales payroll total:")} <b>${money(nom)}</b>.</div></div><form class="form"><div class="f w2"><label>${T("Mes", "Month")}</label><input type="month" data-n="ym" value="${curYM()}"></div><div class="f w2"><label>Medellín</label><input data-n="MED" data-money></div><div class="f w2"><label>Bogotá</label><input data-n="BOG" data-money></div><div class="f w6"><label>${T("Nota", "Note")}</label><input data-n="nota" placeholder="${T("Ej. Nómina según planilla y comprobantes", "e.g. Payroll per payslips")}"></div></form>`,
    {
      size: "sm",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Guardar", "Save")}</button>`,
    },
  );
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) {
      moneyFmt(e.target, e);
    }
  });
  $("[data-ok]", m).onclick = unaVez(async () => {
    const ym = $('[data-n="ym"]', m).value,
      nota = $('[data-n="nota"]', m).value;
    const ex = S.cache.fin_ajuste || [];
    let n = 0;
    for (const sd of ["MED", "BOG"]) {
      const v = num($(`[data-n="${sd}"]`, m).value);
      if (!v) continue;
      const old = ex.find(
        (r) =>
          r.data.ym === ym &&
          r.data.sede === sd &&
          r.data.concepto === "Salarios y seguridad social",
      );
      if (
        old &&
        !(await confirmBox(
          T(
            `Ya hay nómina de ${sedeN(sd)} para ${finMlabel(ym)} (${money(old.data.valor)}). ¿Reemplazarla?`,
            `Replace existing payroll?`,
          ),
        ))
      )
        continue;
      await saveRec(
        "fin_ajuste",
        old || null,
        {
          ym,
          sede: sd,
          grupo: "fijo",
          concepto: "Salarios y seguridad social",
          valor: v,
          nota,
        },
        null,
        ym,
      );
      n++;
    }
    m.remove();
    if (n) toast(T("Nómina registrada", "Payroll recorded"));
    done();
  });
}

export { finMlabel, viewReportes, FIN_AJ_CON, finAjForm, finNomForm };
