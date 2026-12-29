import { bySede, load } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import {
  DOW,
  addD,
  curYM,
  esc,
  fd,
  money,
  monthName,
  num,
  pd,
  r2,
  today,
} from "../../core/utils.js";
import { gEmp } from "../gastos/por-empresa.js";
import { iEmp } from "../ingresos/por-empresa.js";
import { estadoFlota, ocupacion } from "./flota.js";
import {
  AZUL,
  ROJO,
  VERDE,
  columnas,
  ejeMes,
  mesesHasta,
  ponerGraficas,
  reparto,
} from "../../ui/graficas.js";

/* Los registros antiguos no guardaban el total: se calcula igual que en Ventas e ingresos */
const valorIngreso = (d) =>
  num(d.total) ||
  r2(num(d.cantidad || 1) * num(d.precio) * (1 + num(d.ivaPct) / 100));

const tarjeta = (titulo, lee, grafica) =>
  `<div class="card pad"><h3>${titulo}</h3><p class="gx-lee">${lee}</p>${grafica}</div>`;

async function flota() {
  const [motos, reservas] = [
    bySede(await load("motos")).map((r) => r.data),
    bySede(await load("reservas")).map((r) => r.data),
  ];
  const F = estadoFlota(motos, reservas, today());
  if (!F.total) return ["", ""];
  const uso = F.alquilables ? Math.round((F.cliente / F.alquilables) * 100) : 0;
  const a = tarjeta(
    T("Cómo está la flota hoy", "Fleet status today"),
    `${T("De", "Of")} <b>${F.alquilables}</b> ${T("motos que se pueden alquilar,", "bikes available to rent,")} <b>${F.cliente}</b> ${T("están con un cliente", "are with a customer")} (${uso}%).${F.taller ? ` <b>${F.taller}</b> ${T("no producen por estar en taller o dañadas.", "are not earning: in the shop or damaged.")}` : ""}`,
    reparto([
      { n: T("Con el cliente", "With customer"), v: F.cliente, c: AZUL },
      { n: T("Libres", "Free"), v: F.libres, c: VERDE },
      {
        n: T("En taller o dañadas", "In shop or damaged"),
        v: F.taller,
        c: ROJO,
      },
      {
        n: T("Fuera de servicio u otro uso", "Out of service or other use"),
        v: F.otras,
        c: "var(--g5)",
      },
    ]),
  );
  const dias = Array.from({ length: 14 }, (_, i) => addD(today(), i));
  const oc = ocupacion(reservas, dias, today());
  const pts = dias.map((f, i) => ({
    k: f,
    eje: String(+f.slice(8)),
    sub: DOW()[(pd(f).getDay() + 6) % 7].slice(0, 2),
    v: [oc[i]],
    tip: `${fd(f)}\n${oc[i]} ${T("motos ocupadas", "bikes booked")}${F.alquilables ? `\n${Math.max(0, F.alquilables - oc[i])} ${T("libres", "free")}` : ""}`,
  }));
  const mx = Math.max(...oc);
  const b = tarjeta(
    T(
      "Motos ocupadas en los próximos 14 días",
      "Bikes booked over the next 14 days",
    ),
    mx
      ? `${T("Día más lleno", "Busiest day")}: <b>${fd(dias[oc.indexOf(mx)])}</b> (${mx} ${T("motos", "bikes")}). ${T("El espacio hasta la línea son motos que aún puedes alquilar.", "The gap up to the line is bikes you can still rent.")}`
      : T(
          "Todavía no hay reservas para estos días.",
          "No bookings for these days yet.",
        ),
    columnas(pts, {
      series: [{ n: T("Ocupadas", "Booked"), c: AZUL }],
      entero: 1,
      alto: 150,
      ref: F.alquilables
        ? {
            v: F.alquilables,
            n: T("Motos que se pueden alquilar", "Bikes available to rent"),
          }
        : null,
    }),
  );
  return [a, b];
}

async function dinero() {
  const porMes = (rows, f) => {
    const m = {};
    for (const r of rows) {
      const k = String(r.data.fecha || "").slice(0, 7);
      m[k] = (m[k] || 0) + f(r.data);
    }
    return m;
  };
  const I = porMes(
    bySede(await load("ingresos")).filter(
      (r) => iEmp(r.data) === "CSF Rentals",
    ),
    valorIngreso,
  );
  const G = porMes(
    bySede(await load("gastos")).filter((r) => gEmp(r.data) === "CSF Rentals"),
    (d) => num(d.conIva),
  );
  const ym = curYM();
  const frase = (d) =>
    `${money(Math.abs(d))} ${d < 0 ? T("en contra", "short") : T("a favor", "ahead")}`;
  const pts = mesesHasta(ym, 6).map((m, i) => {
    const a = I[m] || 0,
      b = G[m] || 0;
    return {
      ...ejeMes(m, i),
      v: [a, b],
      tip: `${monthName(m)}\n${T("Ingresos", "Income")}: ${money(a)}\n${T("Gastos", "Expenses")}: ${money(b)}\n${frase(a - b)}`,
    };
  });
  if (!pts.some((p) => p.v[0] || p.v[1])) return "";
  const [a, b] = pts[5].v;
  return tarjeta(
    T("Lo que entra y lo que sale", "Money in and money out"),
    `${T("En", "In")} ${esc(monthName(ym))} ${T("van", "so far")} <b>${frase(a - b)}</b>. ${T("Cuenta todos los gastos registrados, también la compra de motos.", "Counts every recorded expense, including bike purchases.")}`,
    columnas(pts, {
      series: [
        { n: T("Ingresos", "Income"), c: AZUL },
        { n: T("Gastos", "Expenses"), c: ROJO },
      ],
      alto: 150,
    }),
  );
}

/* Gráficas del inicio: cada quien ve solo las de los módulos que puede abrir */
async function graficasInicio() {
  ponerGraficas();
  const [estado, dias] =
    lvl("motos") >= 1 && lvl("reservas") >= 1 ? await flota() : ["", ""];
  const plata =
    lvl("ingresos") >= 1 && lvl("gastos") >= 1 ? await dinero() : "";
  const par = [plata, dias].filter(Boolean);
  return `${estado ? `<div style="margin-top:10px" data-gflota>${estado}</div>` : ""}${par.length ? `<div class="grid ${par.length > 1 ? "g2" : ""}" style="margin-top:10px;align-items:start" data-ginicio>${par.join("")}</div>` : ""}`;
}

export { graficasInicio, valorIngreso };
