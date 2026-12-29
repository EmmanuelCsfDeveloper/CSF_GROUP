import { motoBy } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { S } from "../../core/state.js";
import {
  MES,
  MON,
  curYM,
  esc,
  fd,
  money,
  monthName,
  pd,
  plateH,
  today,
} from "../../core/utils.js";
import {
  AZUL,
  columnas,
  corto,
  ejeMes,
  finVentana,
  mesesHasta,
  ponerGraficas,
  promedio,
  ranking,
} from "../../ui/graficas.js";
import { modal } from "../../ui/modal.js";

/* ===== Ventas e ingresos: análisis por semana y día ===== */
const WD7 = () =>
  S.lang === "en"
    ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    : ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const WDL = () =>
  S.lang === "en"
    ? [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
      ]
    : [
        "lunes",
        "martes",
        "miércoles",
        "jueves",
        "viernes",
        "sábado",
        "domingo",
      ];

const dowIdx = (f) => {
  const d = pd(f);
  return d ? (d.getDay() + 6) % 7 : 0;
};

const M3 = (m) => (S.lang === "en" ? MON : MES)[m].slice(0, 3);

function ingWeeks(rows, tot) {
  const W = {};
  const t = today();
  for (const r of rows) {
    const f = String(r.data.fecha || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) continue;
    const ym = f.slice(0, 7),
      dd = +f.slice(8, 10),
      n = Math.ceil(dd / 7),
      k = `${ym}-${n}`;
    W[k] = W[k] || { k, ym, n, v: 0, cnt: 0, rows: [] };
    W[k].v += tot(r.data);
    W[k].cnt++;
    W[k].rows.push(r);
  }
  const ws = Object.values(W).sort(
    (a, b) => a.ym.localeCompare(b.ym) || a.n - b.n,
  );
  const multi = new Set(ws.map((w) => w.ym)).size > 1;
  for (const w of ws) {
    const [y, m] = w.ym.split("-").map(Number);
    const last = new Date(y, m, 0).getDate();
    w.d1 = (w.n - 1) * 7 + 1;
    w.d2 = Math.min(w.n * 7, last);
    w.f1 = `${w.ym}-${String(w.d1).padStart(2, "0")}`;
    w.f2 = `${w.ym}-${String(w.d2).padStart(2, "0")}`;
    w.dias = w.d2 - w.d1 + 1;
    w.curso = t >= w.f1 && t < w.f2;
    w.diasT = w.curso ? +t.slice(8, 10) - w.d1 + 1 : w.dias;
    w.prom = w.v / Math.max(1, w.diasT);
    w.short = (multi ? M3(m - 1) + " " : "") + T("S", "W") + w.n;
    w.label = `${T("Semana", "Week")} ${w.n} · ${w.d1}–${w.d2} ${M3(m - 1)}${multi ? " " + y : ""}`;
  }
  return ws;
}

const wkStats = (ws) => {
  const ok = ws.filter((w) => w.diasT >= 3);
  const base = ok.length ? ok : ws;
  const avgD =
    base.reduce((s, w) => s + w.v, 0) /
    Math.max(
      1,
      base.reduce((s, w) => s + w.diasT, 0),
    );
  return {
    base,
    avgD,
    best: base.reduce((a, b) => (b.prom > a.prom ? b : a)),
    worst: base.reduce((a, b) => (b.prom < a.prom ? b : a)),
  };
};

/* Promedio de cada día de la semana, sobre los días que tuvieron registros */
function porDiaSemana(rows, tot) {
  const V = Array(7).fill(0),
    F = V.map(() => new Set());
  for (const r of rows) {
    const j = dowIdx(r.data.fecha);
    V[j] += tot(r.data);
    F[j].add(r.data.fecha);
  }
  return V.map((v, j) => (F[j].size ? v / F[j].size : 0));
}

const colsDias = (dw) =>
  columnas(
    dw.map((v, j) => ({
      k: j,
      eje: WD7()[j],
      v: [v],
      tip: `${WDL()[j]}\n${T("Promedio", "Average")}: ${money(v)}`,
    })),
    { series: [{ n: T("Promedio", "Average"), c: AZUL }], alto: 120 },
  );

const colsSemanas = (ws, avgD, alto) =>
  columnas(
    ws.map((w) => ({
      k: w.k,
      eje: w.short,
      sub: `${w.d1}–${w.d2}`,
      parcial: w.curso,
      v: [w.prom],
      tip: `${w.label}${w.curso ? ` (${T("en curso", "ongoing")})` : ""}\n${T("Promedio diario", "Daily average")}: ${money(w.prom)}\n${T("Total", "Total")}: ${money(w.v)} · ${w.cnt} ${T("registros", "records")}`,
    })),
    {
      series: [{ n: T("Promedio diario", "Daily average"), c: AZUL }],
      attr: "wk",
      alto,
      ref: { v: avgD, n: T("Promedio diario del periodo", "Period average") },
    },
  );

/* Doce meses de ventas, con los mismos filtros de la lista. ym: lo elegido en el periodo */
function ingMeses(rows, tot, ym, filtrado) {
  const hoyM = curYM();
  const mes = /^\d{4}-\d{2}$/.test(ym) ? ym : "";
  const fin = ym.startsWith("Y:") ? `${ym.slice(2)}-12` : finVentana(mes);
  const V = {};
  for (const r of rows) {
    const k = String(r.data.fecha || "").slice(0, 7);
    V[k] = V[k] || { v: 0, n: 0 };
    V[k].v += tot(r.data);
    V[k].n++;
  }
  const pts = mesesHasta(fin, 12).map((k, i) => {
    const x = V[k] || { v: 0, n: 0 };
    return {
      ...ejeMes(k, i),
      futuro: k > hoyM,
      on: k === mes,
      v: [x.v],
      tip: `${monthName(k)}${k === hoyM ? ` (${T("en curso", "ongoing")})` : ""}\n${money(x.v)} · ${x.n} ${T("registros", "records")}`,
    };
  });
  if (!pts.some((p) => p.v[0])) return "";
  const prom = promedio(pts);
  const act = pts.find((p) => p.k === (mes || hoyM));
  let lee = "";
  if (act && act.v[0] && prom) {
    const d = +today().slice(8),
      dias = new Date(+act.k.slice(0, 4), +act.k.slice(5), 0).getDate(),
      /* Con menos de una semana el ritmo todavía no dice nada */
      v = !act.parcial ? act.v[0] : d >= 7 ? (act.v[0] / d) * dias : 0,
      p = Math.round((v / prom - 1) * 100);
    if (v)
      lee = `<b>${esc(monthName(act.k).replace(/^./, (c) => c.toUpperCase()))}</b> ${act.parcial ? `${T("va en", "is at")} <b>${money(act.v[0])}</b> ${T("y, al ritmo actual, cerraría cerca de", "and, at this pace, would close near")} <b>$${corto(v)}</b>` : `${T("cerró en", "closed at")} <b>${money(v)}</b>`}: ${p ? `${Math.abs(p)}% ${p > 0 ? T("por encima", "above") : T("por debajo", "below")} ${T("del promedio mensual", "the monthly average")}` : T("igual al promedio mensual", "equal to the monthly average")}. `;
  }
  return `<div class="card pad" style="margin-bottom:10px"><h3>${T("Ventas mes a mes", "Sales month by month")}${filtrado ? ` <span class="pill amber">${T("según el filtro", "filtered")}</span>` : ""}</h3><p class="gx-lee">${lee}${T("Toca un mes para abrirlo.", "Tap a month to open it.")}</p>${columnas(pts, { series: [{ n: T("Ventas", "Sales"), c: AZUL }], attr: "gmes", ref: prom ? { v: prom, n: T("Promedio mensual", "Monthly average") } : null })}</div>`;
}

function ingWeekCard(rows, tot) {
  const ws = ingWeeks(rows, tot);
  if (!ws.length) return "";
  const { avgD, best, worst } = wkStats(ws);
  const dw = porDiaSemana(rows, tot);
  const act = dw.map((v, j) => ({ v, j })).filter((x) => x.v);
  const alto = act.reduce((a, b) => (b.v > a.v ? b : a), { v: 0, j: 0 }),
    bajo = act.reduce((a, b) => (b.v < a.v ? b : a), alto);
  return `<div class="card pad" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h3>${T("En qué momento del mes se vende más", "When in the month sales are strongest")}</h3><button type="button" class="btn sm" data-wkall>${T("Ver análisis completo", "Full analysis")} ›</button></div>
  <p class="gx-lee">${ws.length > 1 ? `${T("Mejor semana", "Best week")}: <b>${best.short}</b> · ${T("más baja", "lowest")}: <b>${worst.short}</b>. ` : ""}${act.length > 1 ? `${T("Día más fuerte", "Strongest day")}: <b>${WDL()[alto.j]}</b> · ${T("más flojo", "weakest")}: <b>${WDL()[bajo.j]}</b>.` : ""}</p>
  <div class="grid wkg"><div>${colsSemanas(ws.slice(-10), avgD, 120)}</div><div>${colsDias(dw)}</div></div>
  <div class="small muted" style="margin-top:8px">${T("Se compara el promedio por día, no el total, porque la semana 5 (del 29 a fin de mes) es más corta.", "Daily averages are compared, not totals, because week 5 (29 to month end) is shorter.")}</div></div>`;
}

function ingWeekModal(rows, tot, wk) {
  const ws = ingWeeks(rows, tot);
  if (!ws.length) return;
  const { avgD, best, worst } = wkStats(ws);
  const top = (arr, key) => {
    const m = {};
    for (const r of arr) {
      const k = key(r);
      if (!k) continue;
      m[k] = m[k] || { v: 0, n: 0, d: new Set() };
      m[k].v += tot(r.data);
      m[k].n++;
      m[k].d.add(r.data.fecha);
    }
    return Object.entries(m).sort((a, b) => b[1].v - a[1].v);
  };
  const barsL = (arr, fmt, max) =>
    ranking(
      arr.map(([k, x]) => ({ k, t: fmt(k, x), v: x.v })),
      { max },
    );
  const vs = (w) => (avgD ? Math.round(((w.prom - avgD) / avgD) * 100) : 0);
  ponerGraficas();
  let body = "",
    title = "";
  if (wk) {
    const w = ws.find((x) => x.k === wk);
    if (!w) return;
    const i = ws.indexOf(w),
      prev = ws[i - 1];
    title = w.label;
    const days = [];
    for (let d = w.d1; d <= w.d2; d++) {
      const f = `${w.ym}-${String(d).padStart(2, "0")}`;
      const rs = w.rows.filter((r) => r.data.fecha === f);
      days.push({
        f,
        d,
        j: dowIdx(f),
        v: rs.reduce((s, r) => s + tot(r.data), 0),
        n: rs.length,
        fut: f > today(),
      });
    }
    const dv = days.filter((x) => !x.fut);
    const mxd = Math.max(1, ...days.map((x) => x.v));
    const bd = dv.reduce((a, b) => (b.v > a.v ? b : a), dv[0]),
      wd = dv.reduce((a, b) => (b.v < a.v ? b : a), dv[0]);
    const motos = top(
        w.rows.filter((r) => r.data.placa),
        (r) => r.data.placa,
      ),
      clis = top(w.rows, (r) => (r.data.cliente || "").trim()),
      tipos = top(w.rows, (r) => r.data.concepto),
      pagos = top(w.rows, (r) => r.data.pago || "—");
    const d = vs(w);
    const top3 = motos.slice(0, 3).reduce((s, x) => s + x[1].v, 0);
    const rec = [
      w.curso
        ? `<span class="pill amber">${T("Semana en curso", "Ongoing week")}</span> ${T("lleva", "has")} ${w.diasT} ${T("de", "of")} ${w.dias} ${T("días", "days")}.`
        : "",
      `${T("Promedio diario de la semana", "Week daily average")} <b>${money(w.prom)}</b>: <b style="color:${d >= 0 ? "var(--green)" : "var(--red)"}">${d >= 0 ? "+" : ""}${d}%</b> ${T("frente al promedio diario del periodo", "vs. period daily average")} (${money(avgD)}).`,
      prev
        ? `${T("Frente a la", "Vs.")} ${prev.label.split(" · ")[0].toLowerCase()} (${T("promedio diario", "daily avg")} ${money(prev.prom)}): <b style="color:${w.prom >= prev.prom ? "var(--green)" : "var(--red)"}">${w.prom >= prev.prom ? "▲" : "▼"} ${prev.prom ? Math.abs(Math.round(((w.prom - prev.prom) / prev.prom) * 100)) : 0}%</b>.`
        : "",
      bd
        ? `${T("Día más fuerte", "Strongest day")}: <b>${WDL()[bd.j]} ${bd.d}</b> (${money(bd.v)}) · ${T("más bajo", "weakest")}: <b>${WDL()[wd.j]} ${wd.d}</b> (${money(wd.v)}).`
        : "",
      motos.length
        ? `${T("Las 3 motos que más generaron aportaron", "Top 3 bikes contributed")} <b>${Math.round((top3 / (w.v || 1)) * 100)}%</b>: ${motos
            .slice(0, 3)
            .map((x) => x[0])
            .join(", ")}.`
        : "",
      clis[0]
        ? `${T("Cliente que más ingresos dejó", "Top customer")}: <b>${esc(clis[0][0])}</b> (${money(clis[0][1].v)}).`
        : "",
    ].filter(Boolean);
    body = `<div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("Ingresos de la semana", "Week revenue")}</div><div class="v">${money(w.v)}</div><div class="s">${w.diasT} ${T("días", "days")} · ${T("prom. diario", "daily avg")} ${money(w.prom)}</div></div><div class="card kpi"><div class="l">${T("Registros", "Records")}</div><div class="v">${w.cnt}</div><div class="s">${T("Ticket promedio", "Avg ticket")} ${money(w.cnt ? w.v / w.cnt : 0)}</div></div><div class="card kpi"><div class="l">${T("Motos con ingresos", "Bikes with revenue")}</div><div class="v">${motos.length}</div></div><div class="card kpi"><div class="l">${T("Clientes", "Customers")}</div><div class="v">${clis.length}</div></div></div>
    <div class="notice blue" style="margin-bottom:12px">${ic("info")}<div>${rec.map((x) => `<div style="margin:2px 0">• ${x}</div>`).join("")}</div></div>
    <div class="card pad" style="margin-bottom:10px"><h3 style="margin-bottom:8px">${T("Ingresos día por día", "Revenue day by day")}</h3>${columnas(
      days.map((x) => ({
        k: x.f,
        eje: `<b>${x.d}</b> ${WD7()[x.j]}`,
        sub: x.fut ? T("pendiente", "upcoming") : `${x.n} ${T("reg.", "rec.")}`,
        v: [x.v],
        tip: `${fd(x.f)}\n${money(x.v)} · ${x.n} ${T("registros", "records")}`,
      })),
      {
        series: [{ n: T("Ingresos", "Revenue"), c: AZUL }],
        alto: 150,
        ref: {
          v: avgD,
          n: T("Promedio diario del periodo", "Period daily average"),
        },
      },
    )}</div>
    <div class="grid g2" style="align-items:start;margin-bottom:10px"><div class="card pad"><h3 style="margin-bottom:6px">${T("Motos que más generaron", "Top earning bikes")}</h3>${barsL(motos, (k, x) => `${plateH(k)} <span class="small muted">${esc((motoBy(k) || {}).modelo || "")} · ${x.n} ${T("reg.", "rec.")} · ${x.d.size} ${T("día(s)", "day(s)")}</span>`, 10)}</div><div class="card pad"><h3 style="margin-bottom:6px">${T("Clientes que más ingresos dejaron", "Top customers")}</h3>${barsL(clis, (k, x) => `${esc(k)} <span class="small muted">· ${x.n}</span>`, 10)}</div></div>
    <div class="grid g2" style="align-items:start"><div class="card pad"><h3 style="margin-bottom:6px">${T("Por tipo de ingreso", "By income type")}</h3>${barsL(tipos, (k) => esc(tr(k)))}</div><div class="card pad"><h3 style="margin-bottom:6px">${T("Por forma de pago", "By payment")}</h3>${barsL(pagos, (k) => esc(k))}</div></div>`;
  } else {
    title = T(
      "Análisis de ingresos por semana del mes",
      "Revenue by week of the month",
    );
    const mx = Math.max(1, ...ws.map((w) => w.v));
    const dwA = porDiaSemana(rows, tot);
    const act = dwA.map((v, j) => [v, j]).filter((x) => x[0]);
    const bdi = act.length ? act.reduce((a, b) => (b[0] > a[0] ? b : a))[1] : 0,
      wdi = act.length ? act.reduce((a, b) => (b[0] < a[0] ? b : a))[1] : 0;
    const mS = top(
        best.rows.filter((r) => r.data.placa),
        (r) => r.data.placa,
      ),
      mW = top(
        worst.rows.filter((r) => r.data.placa),
        (r) => r.data.placa,
      ),
      motosAll = top(
        rows.filter((r) => r.data.placa),
        (r) => r.data.placa,
      ),
      clisAll = top(rows, (r) => (r.data.cliente || "").trim());
    const rec = [
      `${T("Promedio diario del periodo", "Period daily average")}: <b>${money(avgD)}</b>.`,
      `${T("Mejor semana", "Best week")}: <b>${best.label}</b> (${money(best.v)}, ${money(best.prom)} ${T("por día", "per day")}). ${T("Más baja", "Lowest")}: <b>${worst.label}</b> (${money(worst.v)}, ${money(worst.prom)} ${T("por día", "per day")}).`,
      `${T("En promedio, el día más fuerte es el", "On average the strongest day is")} <b>${WDL()[bdi]}</b> (${money(dwA[bdi])}) ${T("y el más flojo el", "and the weakest")} <b>${WDL()[wdi]}</b> (${money(dwA[wdi])}). ${T("Conviene reforzar promociones y disponibilidad de flota en los días bajos.", "Consider promotions on low days.")}`,
      motosAll[0]
        ? `${T("Moto que más ingresos generó", "Top bike")}: <b>${motosAll[0][0]}</b> (${money(motosAll[0][1].v)}).`
        : "",
    ].filter(Boolean);
    body = `<div class="notice blue" style="margin-bottom:12px">${ic("info")}<div>${rec.map((x) => `<div style="margin:2px 0">• ${x}</div>`).join("")}</div></div>
    <div class="card pad" style="margin-bottom:10px"><h3 style="margin-bottom:8px">${T("Semanas del mes", "Weeks of the month")} <span class="small muted" style="font-weight:500">· ${T("clic en una semana para ver su detalle", "click a week for details")}</span></h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Semana", "Week")}</th><th class="num">${T("Días", "Days")}</th><th style="width:30%"></th><th class="num">${T("Ingresos", "Revenue")}</th><th class="num">${T("Promedio diario", "Daily avg")}</th><th class="num">${T("Registros", "Records")}</th><th class="num">${T("vs. promedio", "vs. avg")}</th></tr></thead><tbody>${ws.map((w) => `<tr data-wkd="${w.k}"><td class="nw"><b>${w.label}</b>${w === best ? ` <span class="pill green">${T("mejor", "best")}</span>` : w === worst ? ` <span class="pill red">${T("más baja", "lowest")}</span>` : ""}${w.curso ? ` <span class="pill amber">${T("en curso", "ongoing")}</span>` : ""}</td><td class="num">${w.curso ? w.diasT + "/" + w.dias : w.dias}</td><td><div style="height:10px;background:#eee;border-radius:5px"><div style="height:10px;width:${(w.v / mx) * 100}%;background:${AZUL};border-radius:5px"></div></div></td><td class="num b">${money(w.v)}</td><td class="num">${money(w.prom)}</td><td class="num">${w.cnt}</td><td class="num small" style="color:${vs(w) >= 0 ? "var(--green)" : "var(--red)"}">${vs(w) >= 0 ? "+" : ""}${vs(w)}%</td></tr>`).join("")}</tbody><tfoot><tr><td>Total</td><td class="num">${ws.reduce((s, w) => s + w.diasT, 0)}</td><td></td><td class="num">${money(ws.reduce((s, w) => s + w.v, 0))}</td><td class="num">${money(avgD)}</td><td class="num">${ws.reduce((s, w) => s + w.cnt, 0)}</td><td></td></tr></tfoot></table></div></div>
    <div class="grid g2" style="align-items:start;margin-bottom:10px"><div class="card pad"><h3 style="margin-bottom:6px">${T("Promedio por día de la semana", "Average by weekday")}</h3>${colsDias(dwA)}<div class="small muted">${T("Promedio de ingresos de cada día de la semana", "Average revenue per weekday")}</div></div><div class="card pad"><h3 style="margin-bottom:6px">${T("Clientes que más ingresos dejaron", "Top customers")}</h3>${barsL(clisAll, (k, x) => `${esc(k)} <span class="small muted">· ${x.n}</span>`, 8)}</div></div>
    <div class="grid g2" style="align-items:start"><div class="card pad"><h3 style="margin-bottom:6px">${T("Motos de la mejor semana", "Bikes in the best week")} <span class="small muted" style="font-weight:500">${best.short}</span></h3>${barsL(mS, (k, x) => `${plateH(k)} <span class="small muted">${esc((motoBy(k) || {}).modelo || "")} · ${x.d.size} ${T("día(s)", "day(s)")}</span>`, 8)}</div><div class="card pad"><h3 style="margin-bottom:6px">${T("Motos de la semana más baja", "Bikes in the lowest week")} <span class="small muted" style="font-weight:500">${worst.short}</span></h3>${barsL(mW, (k, x) => `${plateH(k)} <span class="small muted">${esc((motoBy(k) || {}).modelo || "")} · ${x.d.size} ${T("día(s)", "day(s)")}</span>`, 8)}</div></div>`;
  }
  const m = modal(title, body, {
    size: "lg",
    foot: `${wk ? `<button class="btn" data-wback>‹ ${T("Todas las semanas", "All weeks")}</button><span style="flex:1"></span>` : ""}<button class="btn pri" data-x>${T("Cerrar", "Close")}</button>`,
  });
  m.querySelector(".modal").style.maxWidth = "1080px";
  {
    const mb = m.querySelector(".mb");
    if (mb) {
      mb.style.maxHeight = "calc(100vh - 190px)";
      mb.style.overflowY = "auto";
    }
  }
  m.addEventListener("click", (e) => {
    const d = e.target.closest("[data-wkd]");
    if (d) {
      m.remove();
      ingWeekModal(rows, tot, d.dataset.wkd);
    }
    if (e.target.closest("[data-wback]")) {
      m.remove();
      ingWeekModal(rows, tot, null);
    }
  });
}

export {
  WD7,
  WDL,
  dowIdx,
  M3,
  ingMeses,
  ingWeeks,
  wkStats,
  ingWeekCard,
  ingWeekModal,
};
