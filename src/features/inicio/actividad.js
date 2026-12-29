import { ROUTES } from "../../app/routes.js";
import { load, loadStaff, motoBy } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  addD,
  errMsg,
  esc,
  fd,
  fdl,
  fmtN,
  iso,
  money,
  num,
  pd,
  plateH,
  toast,
  today,
} from "../../core/utils.js";
import { cvFicha } from "../compraventa/vista.js";
import { ctFicha } from "../contratos/ficha.js";
import { depFicha } from "../depositos/gestion.js";
import { WD7 } from "../ingresos/analisis-semanal.js";
import { motoProfile } from "../motos/hoja-de-vida.js";
import { rcLoad } from "../revcore/datos.js";
import { rcUnit } from "../revcore/unidad.js";
import { showDetail } from "../../ui/detail.js";

/* ===== Inicio (super): actividad y gestión del equipo ===== */
const ACT_MOD = {
  hv: "Hoja de vida",
  cventa: "Compraventa",
  caja: "Caja menor",
  cajas: "Cajas menores",
  partes: "Partes ordenadas",
  viajegasto: "Gastos de viaje",
  viajes: "Viajes",
  inventario: "Inventario general",
  ack: "Alertas",
  motos_priv: "Motos (datos privados)",
  clientes: "Clientes",
  tareas: "Tareas",
  danos: "Daños",
  multas: "Fotomultas",
  revcore: "Revcore",
  reservas: "Reservas",
  depositos: "Depósitos",
  ingresos: "Ventas e ingresos",
  gastos: "Gastos y costos",
  motos: "Motos",
  control: "Control de motos",
  taller: "Taller interno",
  compras: "Pedidos de motos",
  inversiones: "Inversiones",
  pagos: "Pagos mensuales",
  prestamos: "Préstamos",
  inasistencias: "Inasistencias",
};

const ACT_FLD = {
  estado: "estado",
  total: "total",
  tarifa: "tarifa",
  fRec: "fecha de recogida",
  fDev: "fecha de devolución",
  hRec: "hora de recogida",
  hDev: "hora de devolución",
  placa: "placa",
  cliente: "cliente",
  cel: "celular",
  doc: "documento",
  valor: "valor",
  conIva: "valor",
  precio: "precio",
  pagos: "pagos",
  items: "conceptos",
  clientePago: "pago del cliente",
  reportada: "reportada",
  bajada: "bajada",
  respuesta: "respuesta",
  km: "kilometraje",
  obs: "observaciones",
  notas: "notas",
  venta: "venta",
  interesados: "interesados",
  lineas: "partes",
  acks: "confirmación",
  done: "cumplimiento",
  fecha: "fecha",
  concepto: "concepto",
  tipo: "tipo",
  proveedor: "proveedor",
  deposito: "depósito",
  dias: "días",
  soat: "SOAT",
  tecno: "tecnomecánica",
  precioMin: "precio mínimo",
  historialPrecios: "precio",
  acuerdo: "acuerdo",
  inv: "inventario",
  consumo: "repuestos",
  reparto: "reparto",
  assignees: "asignados",
};

const ACT_VERB = {
  insert: ["Creó", "green"],
  update: ["Editó", "blue"],
  delete: ["Eliminó", "red"],
  entrada: ["Entrada", "green"],
  consumo: ["Consumo", "amber"],
  venta: ["Venta", "dark"],
  traslado: ["Traslado", "blue"],
  ajuste: ["Ajuste", "amber"],
  reporte: ["Reporte", ""],
};

/* ===== Inicio (super): gestión del equipo — versión práctica ===== */
const ACT_N = {
  software: ["el registro de CSF Software", "CSF Software"],
  contratos: ["el contrato", "contratos"],
  reservas: ["la reserva", "reservas"],
  ingresos: ["el ingreso", "ingresos"],
  gastos: ["el gasto", "gastos"],
  multas: ["la fotomulta", "fotomultas"],
  danos: ["el daño", "daños"],
  motos: ["la moto", "motos"],
  control: ["el control de moto", "controles de moto"],
  taller: ["el servicio de taller", "servicios de taller"],
  depositos: ["el depósito", "depósitos"],
  tareas: ["la tarea", "tareas"],
  clientes: ["el cliente", "clientes"],
  cventa: ["la moto en compraventa", "motos en compraventa"],
  revcore: ["la unidad Revcore", "unidades Revcore"],
  caja: ["el movimiento de caja menor", "movimientos de caja menor"],
  cajas: ["la caja menor", "cajas menores"],
  partes: ["la orden de partes", "órdenes de partes"],
  hv: ["el registro de hoja de vida", "registros de hoja de vida"],
  compras: ["el pedido de moto", "pedidos de motos"],
  inasistencias: ["la inasistencia", "inasistencias"],
  pagos: ["el pago mensual", "pagos mensuales"],
  prestamos: ["el préstamo", "préstamos"],
  inversiones: ["la inversión", "inversiones"],
  viajes: ["el viaje", "viajes"],
  viajegasto: ["el gasto de viaje", "gastos de viaje"],
};

const FEM = new Set([
  "reservas",
  "multas",
  "tareas",
  "motos",
  "cventa",
  "revcore",
  "cajas",
  "partes",
  "inasistencias",
  "inversiones",
]);

const ACT_INV = {
  entrada: ["registró entrada de", "entradas de inventario"],
  consumo: ["registró consumo de", "consumos de inventario"],
  venta: ["vendió", "ventas de inventario"],
  traslado: ["trasladó", "traslados de inventario"],
  ajuste: ["ajustó existencia de", "ajustes de inventario"],
  reporte: ["reportó novedad de", "reportes de inventario"],
};

const actV = (v) => {
  if (v == null || v === "") return "—";
  if (typeof v === "number" || /^\d+(\.\d+)?$/.test(String(v)))
    return Number(v) >= 1000 ? money(v) : fmtN(v);
  if (/^\d{4}-\d{2}-\d{2}/.test(String(v))) return fd(v);
  return esc(tr(String(v)));
};

function actSentence(x) {
  const i = x.info || {};
  const name = esc(
    (S.staff.find((s) => s.email === x.who) || { name: x.who }).name,
  );
  if (x.module === "inventario") {
    const v = ACT_INV[x.action] || ["movió", ""];
    return {
      txt: `${v[0]} <b>${fmtN(i.cant)} × ${esc(i.titulo || "")}</b>${i.placa ? ` ${T("para", "for")} ${plateH(i.placa)}` : ""}${i.quien ? ` · ${esc(i.quien)}` : ""}${i.anulado ? ` <span class="pill red">${T("anulado", "voided")}</span>` : ""}`,
      tipo: ACT_INV[x.action] ? ACT_INV[x.action][1] : "inventario",
      cls: "amber",
    };
  }
  if (x.module === "ack")
    return {
      txt: T("revisó una alerta", "reviewed an alert"),
      tipo: T("alertas revisadas", "alerts reviewed"),
      cls: "",
    };
  const n = ACT_N[x.module] || [x.module, x.module];
  const who = [
    i.quien ? `<b>${esc(i.quien)}</b>` : "",
    i.placa ? plateH(i.placa) : "",
    i.titulo && x.module !== "reservas" ? esc(tr(i.titulo)) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  if (x.action === "insert") {
    let extra = "";
    if (x.module === "reservas") {
      extra = `${i.fRec ? ` · ${fd(i.fRec)} → ${fd(i.fDev)}` : ""}${i.tarifa ? ` · ${money(i.tarifa)}/${T("día", "day")}` : ""}${i.tarifaBase && i.tarifa && num(i.tarifaBase) !== num(i.tarifa) ? ` <span class="pill amber">${T("tarifa modificada", "rate changed")}: ${money(i.tarifaBase)} → ${money(i.tarifa)}</span>` : ""}`;
    } else if (i.valor) extra = ` · ${money(i.valor)}`;
    return {
      txt: `${T("creó", "created")} ${n[0]} ${who}${extra}`,
      tipo: `${n[1]} ${FEM.has(x.module) ? T("creadas", "created") : T("creados", "created")}`,
      cls: "green",
      tar:
        x.module === "reservas" &&
        i.tarifaBase &&
        num(i.tarifaBase) !== num(i.tarifa),
    };
  }
  if (x.action === "delete")
    return {
      txt: `${T("eliminó", "deleted")} ${n[0]} ${who}${i.valor ? " · " + money(i.valor) : ""}`,
      tipo: `${n[1]} ${FEM.has(x.module) ? T("eliminadas", "deleted") : T("eliminados", "deleted")}`,
      cls: "red",
    };
  const det = i.det || {};
  const ds = Object.entries(det).map(
    ([k, v]) => `${esc(ACT_FLD[k] || k)}: ${actV(v.de)} → <b>${actV(v.a)}</b>`,
  );
  const others = (i.cambios || [])
    .filter((k) => !det[k])
    .map((k) => esc(ACT_FLD[k] || k));
  const tar = !!det.tarifa;
  let txt = `${T("editó", "edited")} ${n[0]} ${who}`;
  if (
    x.module === "tareas" &&
    (i.cambios || []).includes("acks") &&
    (i.cambios || []).length === 1
  )
    txt = `${T("confirmó la tarea", "acknowledged task")} <b>${esc(i.titulo || "")}</b>`;
  return {
    txt:
      txt +
      (ds.length || others.length
        ? `<div class="small" style="margin-top:2px;color:#555">${[...ds, ...(others.length ? [`${T("también cambió", "also changed")}: ${others.join(", ")}`] : [])].join(" · ")}</div>`
        : ""),
    tipo: `${n[1]} ${FEM.has(x.module) ? T("editadas", "edited") : T("editados", "edited")}`,
    cls: "blue",
    tar,
  };
}

async function actividadPanel(box) {
  const st =
    S.params.act2 || (S.params.act2 = { mode: "hoy", day: today(), open: {} });
  await loadStaff();
  if (st.mode === "hoy") st.day = today();
  if (st.mode === "ayer") st.day = addD(today(), -1);
  box.innerHTML = `<div class="card pad" style="margin-top:16px"><div class="spin"></div></div>`;
  const desde = st.mode === "semana" ? addD(today(), -6) : st.day,
    hasta = st.mode === "semana" ? today() : st.day;
  let A = [];
  try {
    const { data, error } = await SB.rpc("actividad", {
      p_desde: desde,
      p_hasta: hasta,
    });
    if (error) throw error;
    A = data || [];
  } catch (e) {
    box.innerHTML = `<div class="card pad">${esc(errMsg(e))}</div>`;
    return;
  }
  A.forEach((x) => {
    const d = new Date(x.at);
    x.d = iso(d);
    x.hm = d.toTimeString().slice(0, 5);
  });
  A.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const ROL = {
    super: T("Super administrador", "Super admin"),
    admin: T("Alto rango", "Senior"),
    point: T("Administrador de punto", "Point admin"),
    sales: T("Comercial", "Sales"),
    mechanic: T("Mecánico", "Mechanic"),
    staff: T("Personal", "Staff"),
  };
  const sf = (e) =>
    S.staff.find((s) => s.email === e) || {
      name: (e || "").split("@")[0],
      role: "",
    };
  const ini = (n) =>
    String(n || "?")
      .split(" ")
      .map((w) => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  const seg = `<div class="seg">${[
    ["hoy", T("Hoy", "Today")],
    ["ayer", T("Ayer", "Yesterday")],
    ["semana", T("Últimos 7 días", "Last 7 days")],
    ["dia", T("Elegir día", "Pick a day")],
  ]
    .map(
      ([k, l]) =>
        `<button data-am2="${k}" class="${st.mode === k ? "on" : ""}">${l}</button>`,
    )
    .join(
      "",
    )}</div>${st.mode === "dia" ? `<input type="date" data-ad2 value="${st.day}" max="${today()}">` : ""}`;
  let h = `<div class="card pad" style="margin-top:16px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px"><div><h3 style="margin:0">${T("Gestión del equipo", "Team activity")}</h3><div class="small muted">${T("Qué labores hizo cada persona en el sistema. Solo visible para super administradores.", "What each person did in the system. Super admins only.")}</div></div><div class="toolbar" style="margin:0">${seg}</div></div>`;
  if (st.mode === "semana") {
    const days = [...Array(7)].map((_, i) => addD(today(), -6 + i));
    const users = [
      ...new Set(A.filter((x) => x.module !== "ack").map((x) => x.who)),
    ].sort(
      (a, b) =>
        A.filter((x) => x.who === b).length -
        A.filter((x) => x.who === a).length,
    );
    const cell = (u, d) =>
      A.filter((x) => x.who === u && x.d === d && x.module !== "ack").length;
    const mx = Math.max(
      1,
      ...users.flatMap((u) => days.map((d) => cell(u, d))),
    );
    h += users.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Usuario", "User")}</th>${days.map((d) => `<th class="num" style="text-align:center">${WD7()[(pd(d).getDay() + 6) % 7]}<br><span class="small muted">${pd(d).getDate()}</span></th>`).join("")}<th class="num">Total</th></tr></thead><tbody>${users
          .map((u) => {
            const s = sf(u);
            const tot = days.reduce((a, d) => a + cell(u, d), 0);
            return `<tr style="cursor:default"><td><div style="display:flex;gap:8px;align-items:center"><div style="width:30px;height:30px;border-radius:50%;background:#111;color:#fff;display:flex;align-items:center;justify-content:center;font:700 12px var(--fd)">${ini(s.name)}</div><div><b>${esc(s.name)}</b><div class="small muted">${esc(ROL[s.role] || "")}</div></div></div></td>${days
              .map((d) => {
                const c = cell(u, d);
                return `<td style="text-align:center;padding:4px"><button data-cell="${esc(u)}|${d}" style="border:0;width:100%;min-width:38px;padding:8px 0;border-radius:6px;cursor:${c ? "pointer" : "default"};font-weight:700;background:${c ? `rgba(26,155,90,${0.15 + (0.85 * c) / mx})` : "#f5f5f5"};color:${c / mx > 0.55 ? "#fff" : "#333"}">${c || "·"}</button></td>`;
              })
              .join("")}<td class="num b">${tot}</td></tr>`;
          })
          .join(
            "",
          )}</tbody></table></div><div class="small muted" style="margin-top:6px">${T("Número de labores por día. Toca un número para ver qué hizo esa persona ese día.", "Number of tasks per day. Tap a number to see details.")}</div>`
      : `<p class="muted">${T("Sin actividad en los últimos 7 días.", "No activity in the last 7 days.")}</p>`;
  }
  const ITEMS = [];
  box._items = ITEMS;
  if (st.mode === "semana") {
  } else {
    const day = A.filter((x) => x.d === st.day);
    const users = [...new Set(day.map((x) => x.who))].sort(
      (a, b) =>
        day.filter((x) => x.who === b && x.module !== "ack").length -
        day.filter((x) => x.who === a && x.module !== "ack").length,
    );
    h += `<div class="small b" style="margin-bottom:10px">${((s) => s.charAt(0).toUpperCase() + s.slice(1))(fdl(st.day))} · ${users.length} ${T("persona(s) trabajaron en el sistema", "people active")}</div>`;
    if (!users.length)
      h += `<p class="muted">${T("Nadie registró labores este día.", "No activity this day.")}</p>`;
    for (const u of users) {
      const s = sf(u);
      const mine = day.filter((x) => x.who === u);
      const work = mine.filter((x) => x.module !== "ack");
      const S2 = work.map((x) => Object.assign({ x }, actSentence(x)));
      const acks = mine.length - work.length;
      const sum = {};
      for (const z of S2) {
        sum[z.tipo] = sum[z.tipo] || { n: 0, cls: z.cls };
        sum[z.tipo].n++;
      }
      const tars = S2.filter((z) => z.tar).length;
      const hrs = mine.map((x) => x.hm).sort();
      const open = st.open[u] !== false;
      h += `<div style="border:1px solid var(--line);border-radius:12px;margin-bottom:12px;overflow:hidden"><div data-tog="${esc(u)}" style="display:flex;gap:12px;align-items:center;padding:12px 14px;background:#fafafa;cursor:pointer"><div style="width:42px;height:42px;border-radius:50%;background:#111;color:#fff;display:flex;align-items:center;justify-content:center;font:700 15px var(--fd);flex:none">${ini(s.name)}</div><div style="flex:1;min-width:0"><div><b style="font-size:15px">${esc(s.name)}</b> <span class="pill">${esc(ROL[s.role] || s.role || "")}</span></div><div class="small muted">${T("Primera acción", "First action")} ${hrs[0]} · ${T("última", "last")} ${hrs[hrs.length - 1]}${acks ? ` · ${acks} ${T("alertas revisadas", "alerts reviewed")}` : ""}</div></div><div style="text-align:right"><div style="font:700 24px var(--fd);line-height:1">${work.length}</div><div class="small muted">${T("labores", "tasks")}</div></div><span style="font-size:18px;color:#6b6b6b">${open ? "▾" : "▸"}</span></div>
      <div style="padding:10px 14px;display:flex;gap:6px;flex-wrap:wrap;border-top:1px solid #f0f0f0">${Object.entries(
        sum,
      )
        .sort((a, b) => b[1].n - a[1].n)
        .map(
          ([k, v]) =>
            `<span class="pill ${v.cls}" style="font-size:12.5px;padding:4px 10px">${esc(k.charAt(0).toUpperCase() + k.slice(1))}: <b>${v.n}</b></span>`,
        )
        .join(
          "",
        )}${tars ? `<span class="pill amber" style="font-size:12.5px;padding:4px 10px">💲 ${T("Cambios de tarifa", "Rate changes")}: <b>${tars}</b></span>` : ""}</div>
      ${open ? `<div style="border-top:1px solid #f0f0f0">${S2.map((z) => `<div class="actrow" data-ai="${ITEMS.push(z.x) - 1}" title="${T("Abrir este registro", "Open this record")}" style="display:flex;gap:12px;padding:9px 14px;border-bottom:1px solid #f6f6f6;cursor:pointer;${z.tar ? "background:#fff8e6" : ""}"><span style="width:42px;flex:none;font:600 12.5px var(--fb);color:#6b6b6b">${z.x.hm}</span><span style="width:8px;height:8px;border-radius:50%;margin-top:6px;flex:none;background:${{ green: "#147645", blue: "#2463ce", red: "#d3121b", amber: "#955b00" }[z.cls] || "#999"}"></span><div style="flex:1;min-width:0;font-size:13.5px"><span class="muted">${esc(ACT_MOD[z.x.module] || z.x.module)} ·</span> ${z.txt}</div></div>`).join("") || `<p class="muted small" style="padding:10px 14px;margin:0">${T("Solo revisó alertas.", "Only reviewed alerts.")}</p>`}</div>` : ""}</div>`;
    }
  }
  h += `<div class="small muted" style="margin-top:6px">${T("El detalle de cambios (antes → después) se registra desde la actualización del sistema; las acciones anteriores se muestran con la información disponible.", "Before → after details are recorded since the latest update.")}</div></div>`;
  box.innerHTML = h;
  const re = () => actividadPanel(box);
  box.onclick = (e) => {
    const ar = e.target.closest("[data-ai]");
    if (ar) {
      const x = box._items[+ar.dataset.ai];
      if (x) actGo(x);
      return;
    }
    const m2 = e.target.closest("[data-am2]");
    if (m2) {
      st.mode = m2.dataset.am2;
      if (st.mode === "dia" && st.day >= today()) st.day = addD(today(), -2);
      return re();
    }
    const c = e.target.closest("[data-cell]");
    if (c && c.textContent.trim() !== "·") {
      const [u, d] = c.dataset.cell.split("|");
      st.mode = "dia";
      st.day = d;
      st.open = {};
      S.staff.forEach((s) => {
        if (s.email !== u) st.open[s.email] = false;
      });
      st.open[u] = true;
      return re();
    }
    const t = e.target.closest("[data-tog]");
    if (t) {
      const u = t.dataset.tog;
      st.open[u] = st.open[u] === false;
      return re();
    }
  };
  box.onchange = (e) => {
    if (e.target.matches("[data-ad2]")) {
      st.day = e.target.value || today();
      return re();
    }
  };
}

async function actGo(x) {
  const m = x.module,
    id = x.rec;
  if (m === "ack")
    return toast(
      T(
        "Es la revisión de una alerta; no tiene un registro para abrir.",
        "Alert review; nothing to open.",
      ),
    );
  if (x.action === "delete")
    return toast(
      T(
        "Este registro fue eliminado; ya no se puede abrir.",
        "This record was deleted.",
      ),
      1,
    );
  try {
    if (m === "inventario") {
      const st = S.params.inv || (S.params.inv = { tab: "stock" });
      st.tab = "mov";
      location.hash = "#inventario";
      toast(
        T(
          "Abriendo los movimientos del inventario",
          "Opening inventory movements",
        ),
      );
      return;
    }
    if (m === "cventa") {
      location.hash = "#compraventa";
      setTimeout(() => cvFicha(id), 500);
      return;
    }
    if (m === "software") {
      if (lvl("software") < 1) return;
      location.hash = "#software";
      return;
    }
    if (m === "depositos") {
      location.hash = "#depositos";
      setTimeout(() => depFicha(id), 500);
      return;
    }
    if (m === "contratos") {
      if (lvl("contratos") < 1) return;
      location.hash = "#contratos";
      setTimeout(() => ctFicha(id), 500);
      return;
    }
    if (m === "revcore") {
      await rcLoad();
      const r = (S.cache.revcore || []).find((z) => z.id === id);
      if (!r) throw 0;
      location.hash = "#revcore";
      setTimeout(
        () => (r.data.kind === "unit" ? rcUnit(id) : showDetail("revcore", r)),
        500,
      );
      return;
    }
    if (m === "motos" || m === "hv") {
      const rows = await load(m === "hv" ? "hv" : "motos");
      let r = rows.find((z) => z.id === id);
      if (m === "hv" && r) {
        const mo = (await load("motos")).find((z) => z.data.placa === r.ref);
        r = mo;
      }
      if (!r) throw 0;
      location.hash = "#motos";
      setTimeout(() => motoProfile(r), 500);
      return;
    }
    if (m === "viajegasto" || m === "viajes") {
      location.hash = "#gastos";
      return;
    }
    if (!MODS[m])
      return toast(
        T(
          "Esta labor no tiene una vista para abrir.",
          "No view for this item.",
        ),
      );
    const rows = await load(m, true);
    const r = rows.find((z) => z.id === id);
    if (!r) throw 0;
    const route = ROUTES[m]
      ? m
      : m === "caja" || m === "cajas"
        ? "caja"
        : m === "partes"
          ? "danos"
          : m === "clientes"
            ? "clientes"
            : m;
    if (ROUTES[route] && location.hash !== "#" + route) {
      location.hash = "#" + route;
      setTimeout(() => showDetail(m, r), 500);
    } else showDetail(m, r);
  } catch (_) {
    toast(
      T(
        "No se encontró el registro; puede haber sido eliminado o no tienes acceso.",
        "Record not found.",
      ),
      1,
    );
  }
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installInicioActividad() {
  (function () {
    const f = ROUTES.inicio.fn;
    ROUTES.inicio.fn = async (el) => {
      await f(el);
      if (isSuper() && el.isConnected) {
        /* Si Inicio se pintó dos veces a la vez, queda un solo panel */
        el.querySelector("[data-act-panel]")?.remove();
        const box = document.createElement("div");
        box.dataset.actPanel = "";
        el.appendChild(box);
        actividadPanel(box);
      }
    };
  })();

  (function () {
    const M = MODS.reservas;
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      const m = motoBy(d.placa);
      const base = m ? num(m.diaria_ref) || num(m.diaria) : 0;
      if (!rec || rec.data.placa !== d.placa) {
        if (base) d.tarifaBase = base;
        else delete d.tarifaBase;
      }
      if (rec && num(rec.data.tarifa) !== num(d.tarifa))
        d.tarifaCambios = (rec.data.tarifaCambios || []).concat({
          de: num(rec.data.tarifa),
          a: num(d.tarifa),
          por: S.me.email,
          at: new Date().toISOString(),
        });
      return ob ? ob(d, rec, ctx) : d;
    };
  })();
}

export {
  ACT_MOD,
  ACT_FLD,
  ACT_VERB,
  ACT_N,
  FEM,
  ACT_INV,
  actV,
  actSentence,
  actividadPanel,
  actGo,
  installInicioActividad,
};
