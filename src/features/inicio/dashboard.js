import { bySede, load } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  addD,
  curYM,
  esc,
  fd,
  fdl,
  money,
  num,
  sedeN,
  today,
} from "../../core/utils.js";
import { danoEstado, danoTotal, multaStage } from "../../domain/estados.js";
import { sumL } from "../../domain/pagos.js";
import { ackAlert, computeAlerts } from "../alertas/index.js";
import { filas } from "../alertas/piezas.js";
import { gEmp } from "../gastos/por-empresa.js";
import { iEmp } from "../ingresos/por-empresa.js";
import { graficasInicio, valorIngreso } from "./graficas.js";
import { RES_ACTIVE } from "../reservas/modulo.js";
import { taskOcc } from "../tareas/index.js";

/* ================= DASHBOARD ================= */
async function viewDash(el) {
  const td = today(),
    ym = curYM();
  const me = S.me;
  const hour = new Date().getHours();
  let h = `<div class="page-h"><div><h1>${hour < 12 ? T("Buenos días", "Good morning") : hour < 19 ? T("Buenas tardes", "Good afternoon") : T("Buenas noches", "Good evening")}, ${esc(me.name.split(" ")[0])}</h1><p style="">${fdl(td)}${S.sede !== "ALL" ? " · " + sedeN(S.sede) : ""}</p></div></div>`;
  /* El saludo no depende de los datos: se ve mientras llegan */
  el.innerHTML = h + '<div class="spin"></div>';
  const k = [];
  if (isSuper() && !(await load("motos")).length)
    h += `<div class="notice blue">${ic("upload")}<div><b>${T("Primer paso: carga tus datos.", "First step: load your data.")}</b> ${T("Entra a “Importar datos” y sube tus libros de Excel (motos, gastos, reservas, multas, depósitos…).", "Go to “Import data” and upload your Excel workbooks.")} <a href="#importar">${T("Ir a importar", "Go to import")}</a></div></div>`;
  if (lvl("motos") >= 1) {
    const ms = bySede(await load("motos")).filter(
      (r) => r.data.estado !== "Vendida",
    );
    k.push([
      T("Motos activas", "Active bikes"),
      ms.length,
      `${ms.filter((r) => r.data.estado === "Disponible").length} ${T("disponibles", "available")} · ${ms.filter((r) => r.data.estado === "En taller").length} ${T("en taller", "in shop")}`,
      "#motos",
    ]);
  }
  if (lvl("reservas") >= 1) {
    const rs = bySede(await load("reservas")).filter((r) => RES_ACTIVE(r.data));
    k.push([
      T("Reservas hoy", "Bookings today"),
      rs.filter(
        (r) =>
          r.data.fRec <= td &&
          r.data.fDev >= td &&
          r.data.estado !== "Finalizada",
      ).length,
      `${rs.filter((r) => r.data.fRec === td).length} ${T("salen", "out")} · ${rs.filter((r) => r.data.fDev === td).length} ${T("regresan", "in")}`,
      "#reservas",
    ]);
  }
  if (lvl("ingresos") >= 1) {
    const is = bySede(await load("ingresos")).filter(
      (r) =>
        String(r.data.fecha).startsWith(ym) && iEmp(r.data) === "CSF Rentals",
    );
    k.push([
      T("Ingresos del mes", "Income this month"),
      money(is.reduce((s, r) => s + valorIngreso(r.data), 0)),
      `${is.length} ${T("ventas", "sales")}`,
      "#ingresos",
    ]);
  }
  if (lvl("gastos") >= 1) {
    const gs = bySede(await load("gastos")).filter(
      (r) =>
        String(r.data.fecha).startsWith(ym) && gEmp(r.data) === "CSF Rentals",
    );
    k.push([
      T("Gastos del mes", "Expenses this month"),
      money(gs.reduce((s, r) => s + num(r.data.conIva), 0)),
      `${gs.length} ${T("registros", "entries")}`,
      "#gastos",
    ]);
  }
  if (lvl("multas") >= 1) {
    const mu = bySede(await load("multas")).filter(
      (r) => multaStage(r.data) !== "Cerrada",
    );
    k.push([
      T("Fotomultas en gestión", "Active fines"),
      mu.length,
      `${mu.filter((r) => r.data.clientePago !== "Sí").length} ${T("sin pago del cliente", "unpaid by customer")}`,
      "#multas",
    ]);
  }
  if (lvl("depositos") >= 1) {
    const dp = bySede(await load("depositos")).filter(
      (r) => r.data.estado === "Retenido",
    );
    k.push([
      T("Depósitos retenidos", "Held deposits"),
      money(dp.reduce((s, r) => s + num(r.data.valor), 0)),
      `${dp.length} ${T("clientes", "customers")}`,
      "#depositos",
    ]);
  }
  if (lvl("control") >= 1) {
    const c = bySede(await load("control")).filter(
      (r) => r.data.estado !== "Culminada",
    );
    k.push([
      T("Atenciones abiertas", "Open tickets"),
      c.length,
      `${c.filter((r) => r.data.estado === "En taller").length} ${T("en taller", "in shop")}`,
      "#control",
    ]);
  }
  if (lvl("taller") >= 1) {
    const t = bySede(await load("taller"));
    k.push([
      T("Servicios de taller hoy", "Shop services today"),
      t.filter((r) => r.data.fecha === td).length,
      `${t.filter((r) => String(r.data.fecha).startsWith(ym)).length} ${T("en el mes", "this month")}`,
      "#taller",
    ]);
  }
  if (lvl("danos") >= 1) {
    const d = bySede(await load("danos"));
    const s = d
      .filter((r) => !r.data.estadoManual)
      .reduce(
        (a, r) => a + Math.max(0, danoTotal(r.data) - sumL(r.data.pagos)),
        0,
      );
    k.push([
      T("Daños por cobrar", "Damages receivable"),
      money(s),
      `${d.filter((r) => danoEstado(r.data) === "En mora").length} ${T("en mora", "overdue")}`,
      "#danos",
    ]);
  }
  h += `<div class="grid g4">${k
    .slice(0, 8)
    .map(
      (x) =>
        `<div class="card kpi"><div class="l">${x[0]}</div><div class="v">${x[1]}</div><div class="s">${x[2]}</div><button data-href="${x[3]}" aria-label="${esc(x[0])}"></button></div>`,
    )
    .join("")}</div>`;
  h += await graficasInicio();
  await computeAlerts();
  const al = S.alerts.slice(0, 8);
  h += `<div class="grid g2" style="margin-top:16px;align-items:start"><div class="card"><div style="display:flex;align-items:center;padding:14px 14px 4px"><h2 style="flex:1;font-size:18px">${T("Alertas", "Alerts")}</h2><a class="btn sm ghost" href="#alertas">${T("Ver todas", "See all")}</a></div>${al.length ? filas(al, { tipo: true, sinFecha: true }) : `<div class="empty">${T("Sin alertas pendientes.", "No pending alerts.")}</div>`}</div><div class="card" data-today></div></div>`;
  el.innerHTML = h;
  el.onclick = async (e) => {
    const b = e.target.closest("[data-href]");
    if (b) {
      location.hash = b.dataset.href;
      return;
    }
    const a = e.target.closest("[data-ack]");
    if (a) {
      await ackAlert([a.dataset.ack]);
      viewDash(el);
      return;
    }
    const g = e.target.closest("[data-go]");
    if (g) {
      const x = S.alerts.find((z) => z.key === g.dataset.go);
      x && x.go();
    }
  };
  const tb = $("[data-today]", el);
  const ts = await load("tareas");
  const occ = [];
  for (const r of ts) for (const o of taskOcc(r, td, addD(td, 6))) occ.push(o);
  occ.sort((a, b) => (a.date + a.hora).localeCompare(b.date + b.hora));
  tb.innerHTML = `<div style="display:flex;align-items:center;padding:14px 14px 4px"><h2 style="flex:1;font-size:18px">${T("Agenda de los próximos 7 días", "Next 7 days")}</h2><a class="btn sm ghost" href="#tareas">${T("Calendario", "Calendar")}</a></div>${
    occ.length
      ? occ
          .slice(0, 10)
          .map(
            (o) =>
              `<div class="alert-row"><div class="ic">${ic(o.r.data.tipo === "Reunión" ? "users" : "check")}</div><div><div class="t" style="${o.done ? "text-decoration:line-through;opacity:.6" : ""}">${esc(o.r.data.titulo)}</div><div class="d">${fd(o.date)} ${esc(o.hora || "")} · ${esc(tr(o.r.data.tipo || "Tarea"))}</div></div></div>`,
          )
          .join("")
      : `<div class="empty">${T("Nada agendado.", "Nothing scheduled.")}</div>`
  }`;
}

export { viewDash };
