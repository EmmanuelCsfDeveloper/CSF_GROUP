import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { $, esc, fd, fdl, fmtN, plateH, today } from "../../core/utils.js";
import { statusPill } from "../../domain/pagos.js";
import { pypFor } from "../motos/pico-y-placa.js";
import { resSec } from "./clasificacion-dia.js";
import { RES_BG, resEstLbl } from "./modulo.js";
import {
  activarPaginador,
  paginar,
  reiniciarPaginador,
} from "../../ui/paginacion.js";
import estilos from "../../styles/reservas-vista.css?inline";

/* ===== Reservas: detalle del día elegido, debajo del calendario ===== */
function ponerEstilos() {
  if ($("#re-css")) return;
  const css = document.createElement("style");
  css.id = "re-css";
  css.textContent = estilos;
  document.head.appendChild(css);
}

/* Primero lo que hay que hacer ese día; al final lo que ya terminó */
const SECCIONES = ["sal", "reg", "cur", "fin"];

const atrasada = (d) =>
  d.estado === "Confirmada" && d.fRec < today()
    ? `${T("Debía salir el", "Was due out")} ${fd(d.fRec)}`
    : d.estado === "Entregada" && d.fDev < today()
      ? `${T("Debía regresar el", "Was due back")} ${fd(d.fDev)}`
      : "";

function reservasDelDia(act, ds) {
  const hora = ({ s, r: { data: d } }) =>
    s === "sal" ? d.fRec + (d.hRec || "") : d.fDev + (d.hDev || "");
  return act
    .map((r) => ({ r, s: resSec(r, ds) }))
    .filter((x) => x.s)
    .sort(
      (a, b) =>
        SECCIONES.indexOf(a.s) - SECCIONES.indexOf(b.s) ||
        hora(a).localeCompare(hora(b)),
    );
}

function motosLibres(L, motos, ds) {
  const ocupadas = new Set(
    L.filter(
      ({ s, r }) => s !== "fin" && (r.data.fDev > ds || r.data.fRec === ds),
    ).map(({ r }) => r.data.placa),
  );
  return motos.filter(
    (m) =>
      !ocupadas.has(m.placa) && ["Disponible", "En venta"].includes(m.estado),
  );
}

function fila({ r }) {
  const d = r.data;
  const edita = lvl("reservas") >= 2;
  const aviso = [atrasada(d), (d.novedades || "").split("\n")[0]].filter(
    Boolean,
  );
  const cuando = (f, h) =>
    `<span class="re-nw">${fd(f)}</span> <b>${esc(h || "")}</b>`;
  const accion =
    edita && d.estado === "Confirmada" && d.fRec <= today()
      ? `<button type="button" class="btn sm pri" data-qe="${esc(r.id)}">${T("Entregar moto", "Deliver")}</button>`
      : edita && d.estado === "Entregada" && d.fDev <= today()
        ? `<button type="button" class="btn sm" data-qf="${esc(r.id)}">${T("Recibir / finalizar", "Receive / finish")}</button>`
        : "";
  return `<tr data-rid="${esc(r.id)}" style="--c:${RES_BG[d.estado] || "#2463ce"}"><td class="re-mo">${plateH(d.placa)} <span class="small muted">${esc(d.modelo || "")}</span></td><td class="re-cl"><button type="button" class="re-n">${esc(d.cliente || "—")}</button>${aviso.map((a) => `<div class="small r">⚠ ${esc(a)}</div>`).join("")}</td><td data-l="${T("Recogida", "Pickup")}">${cuando(d.fRec, d.hRec)}</td><td data-l="${T("Devolución", "Return")}">${cuando(d.fDev, d.hDev)}</td><td class="re-es">${statusPill(resEstLbl(d.estado), { [resEstLbl("Confirmada")]: "blue", [resEstLbl("Entregada")]: "green" })}${d.walkin ? ` <span class="pill" title="${T("Registrado desde Ventas e ingresos", "From Sales & income")}">${T("Sin reserva previa", "No prior booking")}</span>` : ""}</td><td class="re-ac">${accion}</td></tr>`;
}

function libre(m, ds, sede) {
  const pyp = pypFor(m.placa, ds, sede);
  const h = `${plateH(m.placa)}<span><span>${esc(((m.marca || "") + " " + (m.modelo || "")).trim())}</span>${pyp ? `<small class="r">${T("Pico y placa", "Restricted")}</small>` : ""}</span>`;
  return lvl("reservas") >= 2
    ? `<button type="button" data-np="${esc(m.placa)}" title="${T("Reservar esta moto", "Book this bike")}">${h}</button>`
    : `<div>${h}</div>`;
}

/* Al elegir otro día o pestaña se empieza por el principio */
function primeraPagina() {
  reiniciarPaginador("reservas-dia");
  reiniciarPaginador("reservas-libres");
}

function pintarDia(el, st, sede, act, motos) {
  const ds = st.day;
  const L = reservasDelDia(act, ds);
  const libres = motosLibres(L, motos, ds);
  const n = (s) => L.filter((x) => x.s === s).length;
  const pestanas = [
    ["", T("Todas", "All"), L.length],
    ["sal", T("Por entregar", "To deliver"), n("sal")],
    ["reg", T("Regresan", "Returns"), n("reg")],
    ["cur", T("Con el cliente", "With customer"), n("cur")],
    ["fin", T("Finalizadas", "Finished"), n("fin")],
    ["lib", T("Motos libres", "Free bikes"), libres.length],
  ];
  const ver = pestanas.some(([k]) => k === st.dt) ? st.dt : "";
  const clave = ver === "lib" ? "reservas-libres" : "reservas-dia";
  const lista = ver === "lib" ? libres : L.filter((x) => !ver || x.s === ver);
  const pg = paginar(clave, lista);
  const vacio = {
    "": T("No hay reservas para este día.", "No bookings for this day."),
    sal: T("Nada por entregar este día.", "Nothing to deliver this day."),
    reg: T("Ninguna moto regresa este día.", "No bikes return this day."),
    cur: T(
      "Ninguna moto sigue con un cliente este día.",
      "No bikes stay with a customer this day.",
    ),
    fin: T("Ninguna reserva finalizó este día.", "None finished this day."),
    lib: T("No quedan motos libres este día.", "No bikes free this day."),
  }[ver];
  el.innerHTML = `<header><div class="re-nav"><button type="button" class="btn sm" data-dd="-1" aria-label="${T("Día anterior", "Previous day")}">‹</button><button type="button" class="btn sm" data-dd="1" aria-label="${T("Día siguiente", "Next day")}">›</button></div><h3 aria-live="polite">${esc(ds === today() ? T("Hoy, " + fdl(ds).toLowerCase(), "Today, " + fdl(ds)) : fdl(ds))}</h3>${lvl("reservas") >= 2 ? `<button type="button" class="btn pri sm" data-newd>${ic("plus", 14)} ${T("Reservar este día", "Book this day")}</button>` : ""}</header>
  <div class="re-ta" role="group" aria-label="${T("Qué mostrar del día", "What to show")}">${pestanas.map(([k, l, c]) => `<button type="button" data-dt="${k}" aria-pressed="${ver === k}">${l} <b>${fmtN(c)}</b></button>`).join("")}</div>
  ${
    !lista.length
      ? `<p class="empty">${vacio}</p>`
      : ver === "lib"
        ? `<div class="re-li">${pg.filas.map((m) => libre(m, ds, sede)).join("")}</div>${pg.html}`
        : `<div class="re-tw"><table class="tbl re-t"><thead><tr><th>${T("Moto", "Bike")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Recogida", "Pickup")}</th><th>${T("Devolución", "Return")}</th><th>${T("Estado", "Status")}</th><th><span class="re-oc">${T("Acción", "Action")}</span></th></tr></thead><tbody>${pg.filas.map(fila).join("")}</tbody></table></div>${pg.html}`
  }`;
  activarPaginador(el, clave, () => pintarDia(el, st, sede, act, motos));
}

export { pintarDia, ponerEstilos, primeraPagina };
