import { bySede, load } from "../core/data.js";
import { T, tr } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { S } from "../core/state.js";
import {
  MES,
  MON,
  curYM,
  esc,
  money,
  monthName,
  num,
  pad,
  sedeN,
} from "../core/utils.js";
import { viewReportes } from "../features/reportes/vista.js";

/* ================= REPORTES ================= */
async function viewReportesOld(el) {
  el.innerHTML = '<div class="spin"></div>';
  const [g, i] = await Promise.all([load("gastos"), load("ingresos")]);
  const st =
    S.params.rep ||
    (S.params.rep = { y: String(new Date().getFullYear()), ym: curYM() });
  const G = bySede(g),
    I = bySede(i);
  const yrs = [
    ...new Set(
      [...G, ...I]
        .map((r) => String(r.data.fecha || "").slice(0, 4))
        .filter((x) => /^20\d{2}$/.test(x)),
    ),
  ]
    .sort()
    .reverse();
  if (!yrs.includes(st.y)) yrs.unshift(st.y);
  const months = [...Array(12)].map((_, k) => st.y + "-" + pad(k + 1));
  const sumM = (rows, ym, f) =>
    rows
      .filter((r) => String(r.data.fecha).startsWith(ym))
      .reduce((s, r) => s + num(f(r.data)), 0);
  const inc = months.map((m) => sumM(I, m, (d) => d.total)),
    exp = months.map((m) => sumM(G, m, (d) => d.conIva));
  const mx = Math.max(1, ...inc, ...exp);
  const ti = inc.reduce((a, b) => a + b, 0),
    te = exp.reduce((a, b) => a + b, 0);
  let h = `<div class="toolbar"><select data-y>${yrs.map((y) => `<option ${y === st.y ? "selected" : ""}>${y}</option>`).join("")}</select><span class="muted small">${S.sede === "ALL" ? T("Ambas sedes", "Both locations") : sedeN(S.sede)}</span><div class="sp"></div><button class="btn sm" data-print>${ic("dl", 15)} ${T("Imprimir / PDF", "Print / PDF")}</button></div>`;
  h += `<div class="grid g3" style="margin-bottom:14px"><div class="card kpi"><div class="l">${T("Ingresos", "Income")} ${st.y}</div><div class="v">${money(ti)}</div></div><div class="card kpi"><div class="l">${T("Costos y gastos", "Costs & expenses")} ${st.y}</div><div class="v">${money(te)}</div></div><div class="card kpi ${ti - te < 0 ? "hot" : ""}"><div class="l">${T("Resultado", "Result")}</div><div class="v">${money(ti - te)}</div></div></div>`;
  h += `<div class="card pad" style="margin-bottom:14px"><div style="display:flex;gap:14px;align-items:center;margin-bottom:6px;flex-wrap:wrap"><h3 style="flex:1">${T("Ingresos vs. gastos por mes", "Income vs. expenses by month")}</h3><span class="small"><i style="display:inline-block;width:10px;height:10px;background:#000;border-radius:2px"></i> ${T("Ingresos", "Income")} &nbsp;<i style="display:inline-block;width:10px;height:10px;background:var(--red);border-radius:2px"></i> ${T("Gastos", "Expenses")}</span></div><div class="chart">${months.map((m, k) => `<div class="col" title="${monthName(m)}: ${money(inc[k])} / ${money(exp[k])}"><i style="height:${(inc[k] / mx) * 100}%"></i><i class="r" style="height:${(exp[k] / mx) * 100}%"></i></div>`).join("")}</div><div class="chart-l">${months.map((m) => `<span>${(S.lang === "en" ? MON : MES)[+m.slice(5) - 1].slice(0, 3)}</span>`).join("")}</div></div>`;
  h += `<div class="tbl-wrap" style="margin-bottom:14px"><table class="tbl"><thead><tr><th>${T("Mes", "Month")}</th><th class="num">${T("Ingresos", "Income")}</th><th class="num">${T("Gastos", "Expenses")}</th><th class="num">${T("Resultado", "Result")}</th></tr></thead><tbody>${months.map((m, k) => `<tr data-ym="${m}"><td style="text-transform:capitalize">${monthName(m)}</td><td class="num">${money(inc[k])}</td><td class="num">${money(exp[k])}</td><td class="num ${inc[k] - exp[k] < 0 ? "r" : ""}">${money(inc[k] - exp[k])}</td></tr>`).join("")}</tbody><tfoot><tr><td>${T("Total", "Total")}</td><td class="num">${money(ti)}</td><td class="num">${money(te)}</td><td class="num">${money(ti - te)}</td></tr></tfoot></table></div>`;
  const ym = st.ym;
  const gm = G.filter((r) => String(r.data.fecha).startsWith(ym)),
    im = I.filter((r) => String(r.data.fecha).startsWith(ym));
  const grp = (rows, k, v) => {
    const o = {};
    for (const r of rows) {
      const key = r.data[k] || T("Sin clasificar", "Unclassified");
      o[key] = (o[key] || 0) + num(v(r.data));
    }
    return Object.entries(o).sort((a, b) => b[1] - a[1]);
  };
  const bars = (arr) => {
    const m2 = Math.max(1, ...arr.map((x) => x[1]));
    return (
      arr
        .map(
          ([k, v]) =>
            `<div style="margin-bottom:8px"><div style="display:flex;justify-content:space-between;gap:8px;font-size:13.5px"><span>${esc(tr(k))}</span><b>${money(v)}</b></div><div class="bar"><i style="width:${(v / m2) * 100}%"></i></div></div>`,
        )
        .join("") || `<p class="muted small">—</p>`
    );
  };
  const byMoto = {};
  for (const r of gm) {
    if (r.data.multi === "Sí" && (r.data.reparto || []).length) {
      for (const x of r.data.reparto)
        byMoto[x.placa] = (byMoto[x.placa] || 0) + num(x.valor);
    } else if (r.data.placa)
      byMoto[r.data.placa] = (byMoto[r.data.placa] || 0) + num(r.data.conIva);
  }
  h += `<div class="toolbar"><h3>${T("Detalle del mes", "Month detail")}</h3><input type="month" data-ym value="${ym}"></div><div class="grid g3"><div class="card pad"><h3 style="margin-bottom:10px">${T("Gastos por tipo", "Expenses by type")}</h3>${bars(grp(gm, "tipo", (d) => d.conIva))}</div><div class="card pad"><h3 style="margin-bottom:10px">${T("Ingresos por concepto", "Income by item")}</h3>${bars(grp(im, "concepto", (d) => d.total))}</div><div class="card pad"><h3 style="margin-bottom:10px">${T("Motos con más gasto", "Bikes with highest spend")}</h3>${bars(
    Object.entries(byMoto)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10),
  )}</div></div>`;
  el.innerHTML = h;
  el.onchange = (e) => {
    if (e.target.matches("[data-y]")) {
      st.y = e.target.value;
      viewReportes(el);
    }
    if (e.target.matches("[data-ym]")) {
      st.ym = e.target.value || curYM();
      viewReportes(el);
    }
  };
  el.onclick = (e) => {
    if (e.target.closest("[data-print]")) window.print();
    const r = e.target.closest("tr[data-ym]");
    if (r) {
      st.ym = r.dataset.ym;
      viewReportes(el);
    }
  };
}

export { viewReportesOld };
