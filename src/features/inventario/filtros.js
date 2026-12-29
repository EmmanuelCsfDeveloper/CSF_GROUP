import { T } from "../../core/i18n.js";
import { norm, num } from "../../core/utils.js";
import { msIs } from "../../ui/multi-select.js";

/* ===== Reglas del listado de inventario =====
   Reciben las existencias en `cx` ({ locs, stock(p, sede), cost }) y no tocan la pantalla. */
const KIND = () => ({
  interno: T("Consumo interno", "Internal use"),
  venta: T("Venta al público", "Retail"),
  mixto: T("Mixto (venta o taller)", "Mixed"),
  mobiliario: T("Activo / equipo", "Asset / equipment"),
});

const seVende = (p) => ["venta", "mixto"].includes(p.kind);
const seConsume = (p) => ["interno", "mixto"].includes(p.kind);
const minimo = (p, l) => num((p.min || {})[l]);
const lugar = (p, l) => (p.ubicacion || {})[l] || "";
const total = (p, cx) => cx.locs.reduce((s, l) => s + cx.stock(p, l), 0);
/* Un saldo negativo es un error de registro: no resta unidades a los totales */
const unidades = (L, cx) =>
  L.reduce((s, p) => s + Math.max(0, total(p, cx)), 0);

/* "nada": la sede no maneja ese artículo (sin mínimo ni ubicación), así que no le falta */
function estadoSede(p, l, cx) {
  const q = cx.stock(p, l);
  const mn = minimo(p, l);
  if (q <= 0) return mn || lugar(p, l) ? "out" : "nada";
  return mn && q <= mn ? "low" : "ok";
}

/* Cada sede se compara con su propio mínimo: lo que sobra en una no tapa lo que falta en otra */
const ESTADOS = {
  stock: (p, cx) => total(p, cx) > 0,
  out: (p, cx) => total(p, cx) <= 0,
  low: (p, cx) =>
    total(p, cx) > 0 &&
    cx.locs.some((l) => minimo(p, l) > 0 && cx.stock(p, l) <= minimo(p, l)),
  noprice: (p, cx) => seVende(p) && !num(p.price) && total(p, cx) > 0,
  nocost: (p, cx) => cx.cost[p.id] == null && total(p, cx) > 0,
};

/* `sin` deja por fuera un filtro, para contar cuántos habría en cada una de sus opciones */
function filtrar(L, st, cx, sin) {
  const q = norm(st.q).trim();
  const ubs = st.ub ? String(st.ub).split("||") : [];
  return L.filter(
    (p) =>
      msIs(st.kind, p.kind) &&
      msIs(st.cat, p.cat) &&
      (!ubs.length ||
        ubs.some((u) => Object.values(p.ubicacion || {}).includes(u))) &&
      (!st.cond || (p.condicion || "Nuevo") === st.cond) &&
      (sin === "stk" || !ESTADOS[st.stk] || ESTADOS[st.stk](p, cx)) &&
      (!q ||
        norm(
          [
            p.desc,
            p.code,
            p.brand,
            p.cat,
            p.subcat,
            (p.app || []).join(" "),
            ...cx.locs.map((l) => lugar(p, l)),
            p.notes,
          ].join(" "),
        ).includes(q)),
  );
}

function ordenar(L, orden, cx) {
  const txt = (a, b) =>
    String(a ?? "").localeCompare(String(b ?? ""), "es", { numeric: true });
  const ub = (p) => cx.locs.map((l) => lugar(p, l)).find(Boolean) || "\uffff";
  const por = {
    cat: (a, b) => txt(a.cat || "\uffff", b.cat || "\uffff"),
    desc: () => 0,
    qd: (a, b) => total(b, cx) - total(a, cx),
    qa: (a, b) => total(a, cx) - total(b, cx),
    ub: (a, b) => txt(ub(a), ub(b)),
  };
  const f = por[orden] || por.cat;
  return [...L].sort((a, b) => f(a, b) || txt(a.desc, b.desc));
}

export {
  KIND,
  seVende,
  seConsume,
  minimo,
  lugar,
  total,
  unidades,
  estadoSede,
  ESTADOS,
  filtrar,
  ordenar,
};
