import { T, tr } from "../core/i18n.js";
import { diffD, esc, fd, iso, num, pd, today } from "../core/utils.js";

/* ================= SHARED HELPERS ================= */
const sumL = (arr, k = "valor") =>
  (arr || []).reduce((s, x) => s + num(x[k]), 0);

const pagosCols = [
  { k: "fecha", l: ["Fecha", "Date"], t: "date", w: "140px" },
  { k: "valor", l: ["Valor", "Amount"], t: "money" },
  {
    k: "medio",
    l: ["Medio", "Method"],
    t: "sel",
    opts: ["Efectivo", "Transferencia", "Tarjeta", "Descuento nómina", "Otro"],
  },
  { k: "nota", l: ["Nota", "Note"] },
];

function schedule(d) {
  const n = num(d.cuotas),
    vc = num(d.valorCuota),
    ini = d.fInicio;
  if (!n || !vc || !ini) return [];
  const out = [];
  for (let i = 0; i < n; i++) {
    let f = pd(ini);
    if (d.periodicidad === "Semanal") f.setDate(f.getDate() + 7 * i);
    else if (d.periodicidad === "Quincenal") f.setDate(f.getDate() + 15 * i);
    else if (d.periodicidad === "Única") {
      if (i > 0) break;
    } else f.setMonth(f.getMonth() + i);
    out.push({ n: i + 1, fecha: iso(f), valor: vc });
  }
  return out;
}

const TOL = 1000;

function nextDue(d, total) {
  const paidAll = sumL(d.pagos);
  const saldo = num(total) - paidAll;
  if (saldo <= TOL) return null;
  const paid = Math.max(0, paidAll - num(d.cuotaInicial));
  const sch = schedule(d);
  let acc = 0;
  for (const c of sch) {
    acc += c.valor;
    if (acc > paid + 0.5)
      return {
        fecha: c.fecha,
        n: c.n,
        valor: Math.min(c.valor, acc - paid),
        saldo,
      };
  }
  return sch.length
    ? {
        fecha: sch[sch.length - 1].fecha,
        n: sch.length,
        valor: saldo,
        saldo,
      }
    : { fecha: null, saldo };
}

function dueBadge(dt) {
  if (!dt) return "";
  const k = diffD(today(), dt);
  if (k < 0)
    return `<span class="pill red">${T("Vencida hace", "Overdue by")} ${-k} ${T("días", "days")}</span>`;
  if (k === 0)
    return `<span class="pill red">${T("Vence hoy", "Due today")}</span>`;
  if (k <= 8)
    return `<span class="pill amber">${T("Vence en", "Due in")} ${k} ${T("días", "days")}</span>`;
  return `<span class="pill">${fd(dt)}</span>`;
}

const statusPill = (v, map) =>
  v ? `<span class="pill ${map[v] || ""}">${esc(tr(v))}</span>` : "";

export { sumL, pagosCols, schedule, TOL, nextDue, dueBadge, statusPill };
