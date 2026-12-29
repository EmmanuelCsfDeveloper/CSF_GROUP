import { diffD, norm, today } from "../../core/utils.js";

/* Orden y agrupación de las alertas: solo datos, sin pantalla. */

/* Tramos de la línea de tiempo, del más atrasado al que aún no vence. n = días hasta la fecha. */
const TRAMOS = ["mas30", "a30", "a7", "hoy", "prox"];
const tramoDe = (n) =>
  n < -30 ? "mas30" : n < -7 ? "a30" : n < 0 ? "a7" : n === 0 ? "hoy" : "prox";

/* Frente de trabajo según el tipo de alerta (el prefijo de su clave). */
const FRENTES = {
  cobro: ["danos", "prestamos", "mulq"],
  pago: ["pago", "depd", "caja"],
  papel: ["soat", "tecno", "seguroVence", "imp"],
  flota: ["ctv", "cth", "esp", "espv", "pyp", "ctrl", "parte"],
  seg: ["mul", "cvl", "cvtr"],
  tarea: ["task"],
};
const frenteDe = (a) => {
  const p = a.key.split(":")[0];
  return Object.keys(FRENTES).find((f) => FRENTES[f].includes(p)) || "seg";
};

const diasDe = (a) => (a.due ? diffD(today(), a.due) : 0);

/* omitir: filtro que no se aplica, para contar las opciones de ese mismo filtro. */
function filtrar(lista, { b, c, t, q }, omitir) {
  const qq = norm(q || "");
  return lista.filter(
    (a) =>
      (omitir === "b" || !b || tramoDe(diasDe(a)) === b) &&
      (omitir === "c" || !c || frenteDe(a) === c) &&
      (!t || a.tipo === t) &&
      (!qq || norm([a.tipo, a.quien, a.placa, a.nota].join(" ")).includes(qq)),
  );
}

const ORD = { high: 0, med: 1, low: 2 };

function resumen(items) {
  return {
    items,
    valor: items.reduce((s, a) => s + (a.valor || 0), 0),
    peor: Math.min(...items.map(diasDe)),
    sev: Math.min(...items.map((a) => ORD[a.sev])),
    confirmables: items.filter((a) => a.sev !== "low").length,
  };
}

/* "asunto": un grupo por tipo de alerta. "quien": uno por persona o moto con varias alertas,
   y al final las que tienen una sola. */
function agrupar(lista, modo) {
  const g = new Map();
  for (const a of lista) {
    const k = modo === "quien" ? a.quien || a.placa || "" : a.tipo;
    if (g.has(k)) g.get(k).push(a);
    else g.set(k, [a]);
  }
  const G = [...g].map(([k, items]) => ({ k, ...resumen(items) }));
  if (modo !== "quien")
    return G.sort((x, y) => x.sev - y.sev || x.peor - y.peor);
  const varias = G.filter((x) => x.items.length > 1).sort(
    (x, y) => y.items.length - x.items.length || x.peor - y.peor,
  );
  const solas = G.filter((x) => x.items.length === 1).flatMap((x) => x.items);
  return solas.length
    ? [...varias, { k: "", solas: true, ...resumen(solas) }]
    : varias;
}

export { TRAMOS, FRENTES, tramoDe, frenteDe, diasDe, filtrar, agrupar };
