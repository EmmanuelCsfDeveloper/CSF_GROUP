import { tAssignees } from "./confirmacion.js";
import { taskOcc } from "./index.js";
import { addD, iso, pd } from "../../core/utils.js";

/* Qué cae en cada día del calendario: solo datos, sin pantalla. */

const lunesDe = (ds) => addD(ds, -((pd(ds).getDay() + 6) % 7));

/* Días que ocupa la vista. El mes trae solo las semanas que toca, no siempre seis. */
function rango(modo, day) {
  if (modo === "dia") return [day, day];
  if (modo === "semana") return [lunesDe(day), addD(lunesDe(day), 6)];
  const d = pd(day);
  const fin = iso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  return [lunesDe(day.slice(0, 7) + "-01"), addD(lunesDe(fin), 6)];
}

/* Día elegido al pasar de página: al cambiar de mes, hoy si cae en él o el día 1. */
function mover(modo, day, v, hoy) {
  if (modo !== "mes") return addD(day, v * (modo === "semana" ? 7 : 1));
  const d = pd(day);
  const uno = iso(new Date(d.getFullYear(), d.getMonth() + v, 1));
  return hoy.slice(0, 7) === uno.slice(0, 7) ? hoy : uno;
}

function tareasEntre(lista, a, b, persona) {
  return lista
    .filter((r) => !persona || tAssignees(r.data).includes(persona))
    .flatMap((r) => taskOcc(r, a, b))
    .sort(
      (x, y) =>
        x.date.localeCompare(y.date) ||
        x.hora.localeCompare(y.hora) ||
        String(x.r.data.titulo).localeCompare(String(y.r.data.titulo)),
    );
}

/* Alertas con fecha, más los papeles de motos que todavía no llegan a ser alerta. */
function vencimientosEntre(alertas, motos, a, b, abrirMoto) {
  const dentro = (d) => d >= a && d <= b;
  const V = alertas.filter((x) => x.sev !== "low" && dentro(x.due));
  const yaEsta = new Set(
    alertas.map((x) => x.key.split(":").slice(0, 2).join(":")),
  );
  for (const r of motos)
    for (const [k, tipo] of [
      ["soat", "SOAT"],
      ["tecno", "Tecno"],
    ])
      if (dentro(r.data[k]) && !yaEsta.has(`${k}:${r.data.placa}`))
        V.push({
          key: `${k}:${r.data.placa}:${r.data[k]}`,
          due: r.data[k],
          sev: "low",
          tipo,
          placa: r.data.placa,
          go: () => abrirMoto(r),
        });
  return V;
}

const porDia = (lista, campo) => {
  const m = {};
  for (const x of lista) (m[x[campo]] ||= []).push(x);
  return m;
};

/* Horas con algo programado, en orden; "" (sin hora) va primero. */
const horasDe = (tareas) =>
  [...new Set(tareas.map((o) => o.hora.slice(0, 2)))].sort();

export { rango, mover, tareasEntre, vencimientosEntre, porDia, horasDe };
