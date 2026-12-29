import { addD, iso, pd } from "../core/utils.js";

/* ===== Festivos de Colombia y día hábil de pago (lunes a sábado) ===== */
const _fest = {};

function festivosCO(y) {
  if (_fest[y]) return _fest[y];
  const D = (m, d) => new Date(y, m - 1, d);
  const mon = (dt) => {
    const x = new Date(dt);
    const w = x.getDay();
    if (w !== 1) x.setDate(x.getDate() + ((8 - w) % 7));
    return x;
  };
  const a = y % 19,
    b = Math.floor(y / 100),
    c = y % 100,
    d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4),
    k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451),
    mo = Math.floor((h + l - 7 * m + 114) / 31),
    da = ((h + l - 7 * m + 114) % 31) + 1;
  const E = new Date(y, mo - 1, da);
  const add = (n) => {
    const x = new Date(E);
    x.setDate(x.getDate() + n);
    return x;
  };
  const list = [
    D(1, 1),
    D(5, 1),
    D(7, 20),
    D(8, 7),
    D(12, 8),
    D(12, 25),
    mon(D(1, 6)),
    mon(D(3, 19)),
    mon(D(6, 29)),
    mon(D(8, 15)),
    mon(D(10, 12)),
    mon(D(11, 1)),
    mon(D(11, 11)),
    add(-3),
    add(-2),
    mon(add(39)),
    mon(add(60)),
    mon(add(68)),
  ];
  return (_fest[y] = new Set(list.map(iso)));
}

const esFestivo = (f) => festivosCO(+f.slice(0, 4)).has(f);

const diaHabilAntes = (f) => {
  let d = f;
  for (let i = 0; i < 10; i++) {
    const w = pd(d).getDay();
    if (w !== 0 && !esFestivo(d)) return d;
    d = addD(d, -1);
  }
  return d;
};

export { _fest, festivosCO, esFestivo, diaHabilAntes };
