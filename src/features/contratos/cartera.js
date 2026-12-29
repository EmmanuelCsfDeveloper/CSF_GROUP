import { T } from "../../core/i18n.js";

/* Antigüedad de los saldos pendientes, en días desde la salida de la moto */
const HASTA = [7, 30, 60, Infinity];

const tramoEdad = (dias) => HASTA.findIndex((h) => dias <= h);

/* deudas: [{ dias, v }] → los cuatro tramos, aunque estén vacíos */
function edadCartera(deudas) {
  const d = T("días", "days");
  const L = [
    `0–7 ${d}`,
    `8–30 ${d}`,
    `31–60 ${d}`,
    T("Más de 60 días", "Over 60 days"),
  ].map((t) => ({ t, n: 0, v: 0 }));
  for (const x of deudas) {
    const g = L[tramoEdad(x.dias)];
    g.n++;
    g.v += x.v;
  }
  return L;
}

export { edadCartera, tramoEdad };
