import { documentCss } from "../core/document-css.js";
import { motoBy } from "../core/data.js";
import { T } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { LOGO } from "../core/logo.js";
import { isSuper } from "../core/permissions.js";
import { S } from "../core/state.js";
import {
  $,
  MES,
  MON,
  esc,
  fdt,
  money,
  monthName,
  plateH,
  sedeN,
  toast,
} from "../core/utils.js";
import {
  finAgg,
  finData,
  finMonths,
  finShift,
} from "../features/reportes/calculo-base.js";
import { viewReportes } from "../features/reportes/vista.js";
import { csvExport } from "../ui/list.js";

async function viewReportesV1(el) {
  if (!isSuper()) {
    el.innerHTML = `<div class="card empty"><h3>${T("Solo para super administradores", "Super admins only")}</h3></div>`;
    return;
  }
  el.innerHTML = '<div class="spin"></div>';
  const now = new Date();
  const st =
    S.params.fin ||
    (S.params.fin = {
      p: "mes",
      y: String(now.getFullYear()),
      i: now.getMonth(),
      cmp: "prev",
    });
  const E = await finData();
  const years = [
    ...new Set(
      E.map((e) => e.ym.slice(0, 4))
        .filter((x) => /^\d{4}$/.test(x))
        .concat([String(now.getFullYear())]),
    ),
  ]
    .sort()
    .reverse();
  const months = finMonths(st);
  const prevM =
    st.cmp === "yoy" ? finShift(months, 12) : finShift(months, months.length);
  const A = finAgg(E, months),
    P = finAgg(E, prevM);
  const lbl = (ms) =>
    ms.length === 1
      ? monthName(ms[0])
      : `${monthName(ms[0])} – ${monthName(ms[ms.length - 1])}`;
  const pct = (a, b) =>
    b ? Math.round(((a - b) / Math.abs(b)) * 1000) / 10 : null;
  const pctTxt = (a, b, inv) => {
    const p = pct(a, b);
    if (p == null) return "";
    const good = inv ? p <= 0 : p >= 0;
    return `<span style="color:${good ? "var(--green)" : "var(--red)"};font-weight:700">${p >= 0 ? "▲" : "▼"} ${Math.abs(p)}%</span>`;
  };
  const mg = (v, b) => (b ? Math.round((v / b) * 1000) / 10 + "%" : "—");
  const idxOpts = { mes: 12, bim: 6, tri: 4, sem: 2, ano: 1 }[st.p] || 1;
  const MESL = S.lang === "en" ? MON : MES;
  const idxLabel = (i) =>
    st.p === "mes"
      ? MESL[i]
      : st.p === "bim"
        ? `${T("Bimestre", "Bimester")} ${i + 1} (${MESL[i * 2].slice(0, 3)}–${MESL[i * 2 + 1].slice(0, 3)})`
        : st.p === "tri"
          ? `${T("Trimestre", "Quarter")} ${i + 1}`
          : st.p === "sem"
            ? `${T("Semestre", "Half")} ${i + 1}`
            : T("Año completo", "Full year");
  let h = `<div class="card pad" style="margin-bottom:14px"><div class="toolbar" style="margin:0;flex-wrap:wrap"><div class="seg">${[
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
   ${st.p === "custom" ? `<input type="month" data-d1 value="${st.d1 || months[0]}"><span class="muted">→</span><input type="month" data-d2 value="${st.d2 || months[months.length - 1]}">` : `<select data-fy>${years.map((y) => `<option ${st.y === y ? "selected" : ""}>${y}</option>`).join("")}</select>${st.p !== "ano" ? `<select data-fi>${[...Array(idxOpts)].map((_, i) => `<option value="${i}" ${+st.i === i ? "selected" : ""}>${idxLabel(i)}</option>`).join("")}</select>` : ""}`}
   <select data-cmp><option value="prev" ${st.cmp === "prev" ? "selected" : ""}>${T("Comparar con el periodo anterior", "Compare with previous period")}</option><option value="yoy" ${st.cmp === "yoy" ? "selected" : ""}>${T("Comparar con el mismo periodo del año anterior", "Compare with same period last year")}</option></select><div class="sp"></div><button class="btn" data-fprint>${ic("file", 15)} ${T("Informe imprimible", "Printable report")}</button><button class="btn sm" data-fcsv>${ic("dl", 15)} CSV</button></div>
   <div class="small muted" style="margin-top:8px">${T("Periodo", "Period")}: <b>${esc(lbl(months))}</b> · ${T("comparado con", "vs.")} ${esc(lbl(prevM))} · ${esc(S.sede === "ALL" ? T("Todas las sedes", "All locations") : sedeN(S.sede))}</div></div><div data-frep>`;
  const kpi = (l, v, p, sub, inv, col) =>
    `<div class="card kpi"><div class="l">${l}</div><div class="v" style="${col ? `color:${v < 0 ? "var(--red)" : "var(--green)"}` : ""}">${money(v)}</div><div class="s">${pctTxt(v, p, inv)} ${sub || ""}</div></div>`;
  const pe = A.tIng
    ? (() => {
        const mc = (A.tIng - (A.tCost + A.tAdm - A.fijos)) / A.tIng;
        return mc > 0 ? A.fijos / mc : null;
      })()
    : null;
  h += `<div class="grid g3" style="margin-bottom:12px">${kpi(T("Ingresos operacionales", "Operating revenue"), A.tIng, P.tIng, `${T("ant.", "prev.")} ${money(P.tIng)}`)}${kpi(T("Costos y gastos operacionales", "Operating costs & expenses"), A.tCost + A.tAdm, P.tCost + P.tAdm, `${T("ant.", "prev.")} ${money(P.tCost + P.tAdm)}`, true)}${kpi(T("Utilidad operacional", "Operating profit"), A.oper, P.oper, `${T("margen", "margin")} ${mg(A.oper, A.tIng)}`, false, true)}</div>
  <div class="grid g3" style="margin-bottom:14px">${kpi(T("Utilidad neta del periodo", "Net profit"), A.neta, P.neta, `${T("margen neto", "net margin")} ${mg(A.neta, A.tIng)}`, false, true)}<div class="card kpi"><div class="l">${T("Gastos fijos / eventuales", "Fixed / one-off costs")}</div><div class="v">${money(A.fijos)}</div><div class="s">${T("Eventuales", "One-off")} ${money(A.even)}${pe ? ` · ${T("punto de equilibrio", "break-even")} ≈ <b>${money(pe)}</b>` : ""}</div></div><div class="card kpi" style="border-style:dashed"><div class="l">${T("Inversión de capital", "Capital investment")}</div><div class="v">${money(A.tCap)}</div><div class="s">${T("No afecta el resultado", "Excluded from profit")}</div></div></div>`;
  // trend chart
  const tm =
    months.length >= 3
      ? months
      : finShift(
          [...Array(6)].map((_, i) => months[months.length - 1]),
          0,
        ).map((_, i) => finShift([months[months.length - 1]], 5 - i)[0]);
  const ser = tm.map((m) => {
    const a = finAgg(E, [m]);
    return { m, i: a.tIng, e: a.tCost + a.tAdm, u: a.oper };
  });
  const mx = Math.max(1, ...ser.map((s) => Math.max(s.i, s.e))),
    mnU = Math.min(0, ...ser.map((s) => s.u));
  const W = 900,
    H = 240,
    padB = 30,
    bw = Math.min(36, (W - 60) / ser.length / 2.6);
  const x = (i) => 50 + ((i + 0.5) * (W - 60)) / ser.length,
    y = (v) => H - padB - (v / mx) * (H - padB - 20);
  const svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${[0, 0.25, 0.5, 0.75, 1].map((t) => `<line x1="45" x2="${W - 10}" y1="${y(mx * t)}" y2="${y(mx * t)}" stroke="#eee"/><text x="40" y="${y(mx * t) + 4}" text-anchor="end" font-size="10" fill="#999">${Math.round((mx * t) / 1e6)}M</text>`).join("")}${ser.map((s, i) => `<rect x="${x(i) - bw - 2}" y="${y(s.i)}" width="${bw}" height="${H - padB - y(s.i)}" fill="#1a9b5a" rx="3"><title>${monthName(s.m)} · ${T("Ingresos", "Revenue")} ${money(s.i)}</title></rect><rect x="${x(i) + 2}" y="${y(s.e)}" width="${bw}" height="${H - padB - y(s.e)}" fill="#d3121b" rx="3"><title>${monthName(s.m)} · ${T("Costos y gastos", "Costs")} ${money(s.e)}</title></rect><text x="${x(i)}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#555">${MESL[+s.m.slice(5) - 1].slice(0, 3)} ${s.m.slice(2, 4)}</text>`).join("")}<polyline fill="none" stroke="#111" stroke-width="2.5" points="${ser.map((s, i) => `${x(i)},${y(Math.max(0, s.u))}`).join(" ")}"/>${ser.map((s, i) => `<circle cx="${x(i)}" cy="${y(Math.max(0, s.u))}" r="4" fill="${s.u < 0 ? "#d3121b" : "#111"}"><title>${T("Utilidad operacional", "Operating profit")} ${money(s.u)}</title></circle>`).join("")}</svg>`;
  h += `<div class="card pad" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3>${T("Evolución mensual", "Monthly trend")}</h3><div class="small"><span style="display:inline-block;width:10px;height:10px;background:#1a9b5a;border-radius:2px"></span> ${T("Ingresos", "Revenue")} &nbsp; <span style="display:inline-block;width:10px;height:10px;background:#d3121b;border-radius:2px"></span> ${T("Costos y gastos", "Costs & expenses")} &nbsp; <span style="display:inline-block;width:14px;height:3px;background:#111;vertical-align:middle"></span> ${T("Utilidad operacional", "Operating profit")}</div></div>${svg}</div>`;
  // P&L
  const line = (l, a, p, cls, ind, inv) =>
    `<tr class="${cls || ""}"><td style="padding-left:${ind ? 28 : 10}px">${l}</td><td class="num">${money(a)}</td><td class="num small muted">${A.tIng ? Math.round((a / A.tIng) * 1000) / 10 + "%" : ""}</td><td class="num">${money(p)}</td><td class="num small">${pctTxt(a, p, inv)}</td></tr>`;
  const block = (title, oa, op, inv) => {
    const ks = [...new Set([...Object.keys(oa), ...Object.keys(op)])].sort(
      (a, b) => (oa[b] || 0) - (oa[a] || 0),
    );
    return ks
      .map((k) => line(esc(k), oa[k] || 0, op[k] || 0, "", 1, inv))
      .join("");
  };
  const tot = (l, a, p, strong, inv) =>
    `<tr style="background:${strong ? "#111;color:#fff" : "#f5f5f5"};font-weight:700"><td>${l}</td><td class="num">${money(a)}</td><td class="num small">${A.tIng && !strong ? Math.round((a / A.tIng) * 1000) / 10 + "%" : A.tIng ? mg(a, A.tIng) : ""}</td><td class="num">${money(p)}</td><td class="num small">${pctTxt(a, p, inv)}</td></tr>`;
  h += `<div class="card pad" style="margin-bottom:14px"><h3 style="margin-bottom:10px">${T("Estado de resultados", "Income statement")}</h3><div class="tbl-wrap"><table class="tbl fin"><thead><tr><th>${T("Concepto", "Item")}</th><th class="num">${esc(lbl(months))}</th><th class="num">% ${T("ingresos", "rev.")}</th><th class="num">${esc(lbl(prevM))}</th><th class="num">${T("Variación", "Change")}</th></tr></thead><tbody>
   <tr><td colspan="5" class="b" style="background:#fafafa">${T("INGRESOS OPERACIONALES", "OPERATING REVENUE")}</td></tr>${block("", A.ing, P.ing)}${block("", A.rcI, P.rcI)}${tot(T("Total ingresos operacionales", "Total operating revenue"), A.tIng, P.tIng)}
   <tr><td colspan="5" class="b" style="background:#fafafa">${T("COSTOS DE OPERACIÓN DE LA FLOTA", "FLEET OPERATING COSTS")}</td></tr>${block("", A.cost, P.cost, true)}${block("", A.rcC, P.rcC, true)}${tot(T("Total costos de operación", "Total operating costs"), A.tCost, P.tCost, false, true)}
   ${tot(T("UTILIDAD BRUTA", "GROSS PROFIT"), A.bruta, P.bruta, true)}
   <tr><td colspan="5" class="b" style="background:#fafafa">${T("GASTOS ADMINISTRATIVOS Y DE VENTAS", "ADMIN & SALES EXPENSES")}</td></tr>${block("", A.adm, P.adm, true)}${tot(T("Total gastos administrativos", "Total admin expenses"), A.tAdm, P.tAdm, false, true)}
   ${tot(T("UTILIDAD OPERACIONAL", "OPERATING PROFIT"), A.oper, P.oper, true)}
   <tr><td colspan="5" class="b" style="background:#fafafa">${T("INGRESOS Y EGRESOS NO OPERACIONALES", "NON-OPERATING ITEMS")}</td></tr>${block("", A.nI, P.nI)}${Object.keys(A.nC).length || Object.keys(P.nC).length ? block("", Object.fromEntries(Object.entries(A.nC).map(([k, v]) => ["(−) " + k, v])), Object.fromEntries(Object.entries(P.nC).map(([k, v]) => ["(−) " + k, v])), true) : ""}${tot(T("Resultado no operacional", "Non-operating result"), A.nonop, P.nonop)}
   ${tot(T("UTILIDAD NETA DEL PERIODO (antes de impuestos)", "NET PROFIT (before taxes)"), A.neta, P.neta, true)}
   </tbody></table></div><div class="small muted" style="margin-top:8px">${T("La inversión de capital (compra de motos y gastos marcados como inversión) se reporta aparte y no afecta el resultado.", "Capital investment is reported separately and excluded from profit.")}</div></div>`;
  // monthly detail (multi-month)
  if (months.length > 1) {
    const rowsM = [
      ["ing", T("Ingresos operacionales", "Operating revenue")],
      ["cost", T("Costos de operación", "Operating costs")],
      ["adm", T("Gastos administrativos", "Admin expenses")],
    ];
    const per = months.map((m) => finAgg(E, [m]));
    h += `<div class="card pad" style="margin-bottom:14px"><h3 style="margin-bottom:10px">${T("Detalle mes a mes", "Month by month")}</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Concepto", "Item")}</th>${months.map((m) => `<th class="num">${MESL[+m.slice(5) - 1].slice(0, 3)} ${m.slice(2, 4)}</th>`).join("")}<th class="num">Total</th></tr></thead><tbody>
    ${[
      [T("Ingresos operacionales", "Operating revenue"), (a) => a.tIng],
      [T("Costos de operación", "Operating costs"), (a) => a.tCost],
      [T("Utilidad bruta", "Gross profit"), (a) => a.bruta, 1],
      [T("Gastos administrativos", "Admin expenses"), (a) => a.tAdm],
      [T("Utilidad operacional", "Operating profit"), (a) => a.oper, 1],
      [T("Resultado no operacional", "Non-operating"), (a) => a.nonop],
      [T("Utilidad neta", "Net profit"), (a) => a.neta, 2],
      [T("Gastos fijos", "Fixed costs"), (a) => a.fijos],
      [T("Gastos eventuales", "One-off costs"), (a) => a.even],
      [T("Inversión de capital", "Capital investment"), (a) => a.tCap],
    ]
      .map(
        ([l, f, s]) =>
          `<tr style="${s === 2 ? "background:#111;color:#fff;font-weight:700" : s ? "background:#f5f5f5;font-weight:700" : ""}"><td>${l}</td>${per.map((a) => `<td class="num ${f(a) < 0 && s ? "r" : ""}">${money(f(a))}</td>`).join("")}<td class="num b">${money(f(A))}</td></tr>`,
      )
      .join("")}</tbody></table></div></div>`;
  }
  // composition
  const bars = (title, obj, color) => {
    const ar = Object.entries(obj)
      .filter((x) => x[1])
      .sort((a, b) => b[1] - a[1]);
    const t = ar.reduce((s, x) => s + x[1], 0) || 1;
    const mx2 = Math.max(1, ...ar.map((x) => x[1]));
    return `<div class="card pad"><h3 style="margin-bottom:8px">${title}</h3>${
      ar
        .slice(0, 10)
        .map(
          ([k, v]) =>
            `<div style="margin:6px 0"><div style="display:flex;justify-content:space-between;font-size:13px"><span>${esc(k)}</span><b>${money(v)} <span class="muted small" style="font-weight:500">${Math.round((v / t) * 100)}%</span></b></div><div style="height:7px;background:#eee;border-radius:4px;margin-top:3px"><div style="height:7px;width:${(v / mx2) * 100}%;background:${color};border-radius:4px"></div></div></div>`,
        )
        .join("") || `<p class="muted small">—</p>`
    }</div>`;
  };
  const allExp = {};
  for (const o of [A.cost, A.rcC, A.adm])
    for (const [k, v] of Object.entries(o)) allExp[k] = (allExp[k] || 0) + v;
  h += `<div class="grid g2" style="margin-bottom:14px;align-items:start">${bars(T("Composición de ingresos", "Revenue mix"), Object.assign({}, A.ing, A.rcI), "#1a9b5a")}${bars(T("Composición de costos y gastos", "Cost mix"), allExp, "#d3121b")}</div>`;
  // fixed vs eventual detail
  const fx = {},
    ev = {};
  for (const e of A.L.filter((e) => ["cost", "adm"].includes(e.sec))) {
    const t = e.fijo ? fx : ev;
    t[e.cat] = (t[e.cat] || 0) + e.val;
  }
  h += `<div class="grid g2" style="margin-bottom:14px;align-items:start">${bars(T("Gastos fijos / recurrentes", "Fixed / recurring"), fx, "#555")}${bars(T("Gastos eventuales", "One-off expenses"), ev, "#e08a00")}</div>`;
  // by location
  if (S.sede === "ALL") {
    const sd = (s) =>
      finAgg(
        E.filter((e) => e.sede === s),
        months,
      );
    const m1 = sd("MED"),
      b1 = sd("BOG");
    h += `<div class="card pad" style="margin-bottom:14px"><h3 style="margin-bottom:10px">${T("Resultado por sede", "Result by location")}</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Concepto", "Item")}</th><th class="num">Medellín</th><th class="num">Bogotá</th><th class="num">Total</th></tr></thead><tbody>${[
      [T("Ingresos operacionales", "Operating revenue"), "tIng"],
      [T("Costos de operación", "Operating costs"), "tCost"],
      [T("Gastos administrativos", "Admin expenses"), "tAdm"],
      [T("Utilidad operacional", "Operating profit"), "oper"],
      [T("Utilidad neta", "Net profit"), "neta"],
      [T("Inversión de capital", "Capital investment"), "tCap"],
    ]
      .map(
        ([l, k]) =>
          `<tr><td>${l}</td><td class="num">${money(m1[k])}</td><td class="num">${money(b1[k])}</td><td class="num b">${money(A[k])}</td></tr>`,
      )
      .join(
        "",
      )}<tr><td>${T("Margen operacional", "Operating margin")}</td><td class="num">${mg(m1.oper, m1.tIng)}</td><td class="num">${mg(b1.oper, b1.tIng)}</td><td class="num b">${mg(A.oper, A.tIng)}</td></tr></tbody></table></div></div>`;
  }
  // profitability per bike
  const pb = {};
  for (const e of A.L) {
    if (!e.placa || !["ing", "cost", "adm"].includes(e.sec)) continue;
    const p = (pb[e.placa] = pb[e.placa] || { i: 0, g: 0 });
    if (e.sec === "ing") p.i += e.val;
    else p.g += e.val;
  }
  const pbl = Object.entries(pb)
    .map(([p, v]) => ({ p, i: v.i, g: v.g, u: v.i - v.g }))
    .sort((a, b) => b.u - a.u);
  const mtbl = (title, arr) =>
    `<div class="card pad"><h3 style="margin-bottom:8px">${title}</h3>${
      arr.length
        ? `<table class="tbl"><thead><tr><th>${T("Moto", "Bike")}</th><th class="num">${T("Ingresos", "Revenue")}</th><th class="num">${T("Gastos", "Costs")}</th><th class="num">${T("Resultado", "Result")}</th></tr></thead><tbody>${arr
            .map((x) => {
              const m = motoBy(x.p);
              return `<tr style="cursor:default"><td>${plateH(x.p)} <span class="small muted">${esc(m ? m.modelo : "")}</span></td><td class="num">${money(x.i)}</td><td class="num">${money(x.g)}</td><td class="num b" style="color:${x.u < 0 ? "var(--red)" : "var(--green)"}">${money(x.u)}</td></tr>`;
            })
            .join("")}</tbody></table>`
        : `<p class="muted small">—</p>`
    }</div>`;
  h += `<div class="grid g2" style="margin-bottom:14px;align-items:start">${mtbl(T("Motos más rentables del periodo", "Most profitable bikes"), pbl.slice(0, 10))}${mtbl(
    T("Motos con menor resultado", "Lowest result bikes"),
    pbl
      .slice(-10)
      .reverse()
      .filter((x) => !pbl.slice(0, 10).includes(x)),
  )}</div>`;
  // capex
  const capL = A.L.filter((e) => e.sec === "capex");
  h += `<div class="card pad" style="margin-bottom:14px;border-style:dashed"><h3 style="margin-bottom:8px">${T("Inversión de capital del periodo (no afecta el resultado)", "Capital investment (excluded from profit)")}</h3>${
    capL.length
      ? `<table class="tbl"><tbody>${Object.entries(A.cap)
          .map(
            ([k, v]) =>
              `<tr style="cursor:default"><td>${esc(k)}</td><td class="num b">${money(v)}</td></tr>`,
          )
          .join("")}</tbody></table>`
      : `<p class="muted small" style="margin:0">${T("Sin inversiones de capital registradas en el periodo.", "No capital investment in this period.")}</p>`
  }</div>
  <div class="small muted" style="margin-bottom:20px">${T("Fuentes: Ventas e ingresos, Gastos y costos, Cajas menores (movimientos sin gasto asociado), Revcore y Compraventa. Los gastos repartidos entre motos se asignan por su parte. La naturaleza fija o eventual sale del tipo de gasto, o de lo que se marque en cada gasto.", "Sources: Sales & income, Expenses, Petty cash (entries without linked expense), Revcore and Dealership.")}</div></div>`;
  el.innerHTML = h;
  const re = () => viewReportes(el);
  el.onclick = (e) => {
    const fp = e.target.closest("[data-fp]");
    if (fp) {
      st.p = fp.dataset.fp;
      st.i = st.p === "mes" ? now.getMonth() : 0;
      if (st.p === "custom") {
        st.d1 = st.d1 || months[0];
        st.d2 = st.d2 || months[months.length - 1];
      }
      return re();
    }
    if (e.target.closest("[data-fprint]")) {
      const w = window.open("", "_blank");
      if (!w)
        return toast(T("Permite las ventanas emergentes", "Allow pop-ups"), 1);
      const css = documentCss();
      w.document.write(
        `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${T("Estado financiero", "Financial statement")} · ${esc(lbl(months))}</title><style>${css}body{background:#fff;padding:24px;height:auto;overflow:auto}.card{break-inside:avoid}@media print{body{padding:8mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><div style="display:flex;justify-content:space-between;align-items:center;background:#000;color:#fff;padding:14px 18px;border-radius:10px;border-bottom:4px solid #d3121b;margin-bottom:16px"><img src="${LOGO}" style="height:40px"><div style="text-align:right"><div style="font:700 22px var(--fd)">${T("Estado financiero", "Financial statement")}</div><div>${esc(lbl(months))} · ${esc(S.sede === "ALL" ? T("Todas las sedes", "All locations") : sedeN(S.sede))} · ${T("generado", "generated")} ${fdt(new Date().toISOString())}</div></div></div>${$("[data-frep]", el).innerHTML}<script>setTimeout(()=>print(),600)<\/script></body></html>`,
      );
      w.document.close();
      return;
    }
    if (e.target.closest("[data-fcsv]")) {
      const rows = [];
      const push = (sec, o, sg) => {
        for (const [k, v] of Object.entries(o))
          rows.push({ data: { sec, cat: k, val: sg * v } });
      };
      push("Ingresos operacionales", A.ing, 1);
      push("Ingresos operacionales", A.rcI, 1);
      push("Costos de operación", A.cost, -1);
      push("Costos de operación", A.rcC, -1);
      push("Gastos administrativos", A.adm, -1);
      push("No operacional", A.nI, 1);
      push("No operacional", A.nC, -1);
      push("Inversión de capital (no afecta)", A.cap, -1);
      rows.push(
        {
          data: {
            sec: "RESULTADO",
            cat: "Utilidad operacional",
            val: A.oper,
          },
        },
        { data: { sec: "RESULTADO", cat: "Utilidad neta", val: A.neta } },
      );
      return csvExport(
        "estado_financiero_" + months[0] + "_" + months[months.length - 1],
        [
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

export { viewReportesV1 };
