import { S } from "../../core/state.js";
import { addD, pd } from "../../core/utils.js";

/* ================= PICO Y PLACA ================= */
function pypDigit(placa, rule) {
  const ds = String(placa || "").replace(/\D/g, "");
  if (!ds) return null;
  return rule === "last" ? ds[ds.length - 1] : ds[0];
}

function pypFor(placa, dateStr, sede) {
  const c = (S.cfg.pyp || {})[sede];
  if (!c || !c.on) return false;
  if (c.desde && dateStr < c.desde) return false;
  if (c.hasta && dateStr > c.hasta) return false;
  if ((c.festivos || "").split(/[\s,;]+/).includes(dateStr)) return false;
  const dow = pd(dateStr).getDay();
  const dig = pypDigit(placa, c.rule);
  if (dig == null) return false;
  return String((c.days || {})[dow] || "")
    .split(/[\s,;\-y]+/)
    .filter(Boolean)
    .includes(dig);
}

function pypDates(placa, a, b, sede) {
  const out = [];
  if (!a) return out;
  b = b || a;
  let d = a,
    guard = 0;
  while (d <= b && guard < 120) {
    if (pypFor(placa, d, sede)) out.push(d);
    d = addD(d, 1);
    guard++;
  }
  return out;
}

export { pypDigit, pypFor, pypDates };
