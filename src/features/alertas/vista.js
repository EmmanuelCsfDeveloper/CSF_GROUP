import { FRENTES, agrupar, filtrar, frenteDe } from "./agrupar.js";
import { ackAlert, alertasIncompletas, computeAlerts } from "./index.js";
import {
  TRAMO_N,
  alDia,
  alertas,
  detalleGrupo,
  filas,
  franja,
  hastaCuando,
  recibida,
} from "./piezas.js";
import { render } from "../../app/shell.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { S } from "../../core/state.js";
import { $, $$, debounce, esc, fmtN, toast, unaVez } from "../../core/utils.js";
import { confirmBox } from "../../ui/modal.js";
import estilos from "../../styles/alertas-vista.css?inline";

/* ================= PANTALLA DE ALERTAS ================= */
/* Filas que muestra cada grupo antes de "Ver las demás" */
const ASOMO = 5;

const FRENTE_N = () => ({
  cobro: ["hand", T("Por cobrar", "To collect")],
  pago: ["cash", T("Por pagar", "To pay")],
  papel: ["shield", T("Papeles de motos", "Bike papers")],
  flota: ["key", T("Entregas y retornos", "Pickups & returns")],
  seg: ["users", T("Seguimientos", "Follow-ups")],
  tarea: ["check", T("Tareas de hoy", "Today's tasks")],
});

let _aviso = null;

function ponerEstilos() {
  if ($("#al-css")) return;
  const css = document.createElement("style");
  css.id = "al-css";
  css.textContent = estilos;
  document.head.appendChild(css);
}

function frentes(lista, st) {
  const L = filtrar(lista, st, "c");
  const nombres = FRENTE_N();
  const item = (k, icono, l, n) =>
    `<button type="button" data-alc="${k}" aria-pressed="${st.c === k}" ${n || !k || st.c === k ? "" : "disabled"}>${ic(icono, 17)}<span>${l}</span><b>${fmtN(n)}</b></button>`;
  return (
    item("", "bolt", T("Todas", "All"), L.length) +
    Object.keys(FRENTES)
      .map((k) =>
        item(k, ...nombres[k], L.filter((a) => frenteDe(a) === k).length),
      )
      .join("")
  );
}

function grupo(g, st) {
  const id = st.modo + ":" + (g.solas ? "solas" : g.k);
  const abierto = st.abiertos.includes(id);
  const resto = g.items.length - ASOMO;
  /* Esconder una o dos filas detrás de un botón no ahorra nada */
  const corta = resto > 2 && !abierto;
  const n = g.solas
    ? T("Con una sola alerta", "With a single alert")
    : tr(g.k) || "—";
  return `<section class="al-g"><header><h2>${ic(st.modo === "quien" ? "user" : g.items[0].icon, 15)}<span>${esc(n)}</span></h2><span class="al-o">${detalleGrupo(g)}</span>${
    g.confirmables > 1 && st.ver === "pend"
      ? `<button type="button" class="al-b ack" data-algr="${esc(id)}">✓ ${T("Recibidas las", "Got all")} ${fmtN(g.confirmables)}</button>`
      : ""
  }</header>${filas(corta ? g.items.slice(0, ASOMO) : g.items, { tipo: !!g.solas, persona: st.modo === "quien" && !g.solas })}${
    resto > 2
      ? `<button type="button" class="al-mas" data-alab="${esc(id)}" aria-expanded="${abierto}">${abierto ? T("Ver menos", "Show less") : `${T("Ver las otras", "Show the other")} ${fmtN(resto)}`}</button>`
      : ""
  }</section>`;
}

async function viewAlertas(el) {
  ponerEstilos();
  const st = (S.params.alr = {
    ver: "pend",
    modo: "asunto",
    b: "",
    c: "",
    t: "",
    q: "",
    abiertos: [],
    ...S.params.alr,
  });
  /* Se espera el cálculo: antes de tenerlo no se sabe si está todo al día */
  await computeAlerts();
  if (!el.isConnected) return;

  const seg = (k, L) =>
    `<div class="seg">${L.map(([v, l]) => `<button type="button" data-${k}="${v}">${l}</button>`).join("")}</div>`;
  el.innerHTML = `<div class="alr"><div class="al-top"><div class="al-n1" data-aln></div><div data-alf></div></div>
  <div data-alerr></div>
  <div class="al-cu"><aside><div class="al-fre" role="group" aria-label="${T("Frente de trabajo", "Area")}" data-alfr></div><div class="al-pie">${
    "Notification" in window && Notification.permission === "default"
      ? `<button type="button" class="btn sm" data-np>${ic("bolt", 15)} ${T("Avisarme en este equipo", "Notify me on this device")}</button>`
      : ""
  }<details><summary>${T("¿Qué se revisa?", "What is checked?")}</summary><p>${T("SOAT, técnico-mecánica, seguro e impuesto (8 días antes), pagos y nómina, cuotas de daños, préstamos y fotomultas, depósitos por devolver, cajas menores, contratos y retornos atrasados, lista de espera, pico y placa en reservas, partes, compraventa y tus tareas de hoy.", "SOAT, inspection, insurance and tax (8 days ahead), payments and payroll, damage, loan and fine installments, deposits to refund, petty cash, overdue contracts and returns, waitlist, plate restrictions, parts, trading and today's tasks.")}</p></details></div></aside>
  <div class="al-ma"><div class="toolbar">${seg("alver", [
    ["pend", T("Pendientes", "Pending")],
    ["rec", T("Recibidas", "Acknowledged")],
  ])}<div class="search">${ic("search")}<input data-alq aria-label="${T("Buscar alerta", "Search alerts")}" placeholder="${T("Placa, persona, contrato…", "Plate, person, contract…")}" value="${esc(st.q)}"></div>${seg(
    "almo",
    [
      ["asunto", T("Por asunto", "By topic")],
      ["quien", T("Por persona o moto", "By person or bike")],
    ],
  )}</div><div class="al-res" data-alres></div><div data-allista></div></div></div></div>`;

  let visibles = [];
  let grupos = [];
  let firma = "";

  const pintar = () => {
    firma = S.alerts.map((a) => a.key + (recibida(a) ? 1 : 0)).join();
    const lista = S.alerts.filter((a) => !!recibida(a) === (st.ver === "rec"));
    const porConfirmar = S.alerts.filter(
      (a) => a.sev !== "low" && !recibida(a),
    ).length;
    visibles = filtrar(lista, st);
    grupos = agrupar(visibles, st.modo);
    const poner = (k, h) => {
      $(`[data-${k}]`, el).innerHTML = h;
    };
    poner(
      "aln",
      `<b>${fmtN(porConfirmar)}</b><span>${T("por confirmar", "to acknowledge")}<small>${T("Al confirmarlas no avisan más hasta", "Once acknowledged, quiet until")} ${hastaCuando()}</small></span>`,
    );
    poner("alf", franja(filtrar(lista, st, "b"), st));
    poner(
      "alerr",
      alertasIncompletas()
        ? `<div class="notice red">${ic("alert")}<div>${T("No se pudo revisar toda la información: pueden faltar alertas.", "Some information could not be checked: alerts may be missing.")} <button type="button" class="btn sm" data-alre>${T("Reintentar", "Retry")}</button></div></div>`
        : "",
    );
    poner("alfr", frentes(lista, st));
    const hayFiltro = st.b || st.c || st.t || st.q;
    const conf = visibles.filter((a) => a.sev !== "low").length;
    poner(
      "alres",
      `<span class="small muted" role="status">${alertas(visibles.length)}${st.b ? ` · ${TRAMO_N()[st.b]}` : ""}${st.t ? ` · ${esc(st.t)}` : ""}</span>${hayFiltro ? `<button type="button" class="lk small" data-allim>${T("Quitar filtros", "Clear filters")}</button>` : ""}${
        st.ver === "pend" && conf
          ? `<button type="button" class="btn sm" data-altodas>${T("Confirmar", "Acknowledge")} ${hayFiltro ? T("estas", "these") : T("todas", "all")} (${fmtN(conf)})</button>`
          : ""
      }`,
    );
    poner(
      "allista",
      grupos.length
        ? grupos.map((g) => grupo(g, st)).join("")
        : lista.length
          ? `<div class="card empty"><h3>${T("Nada con esos filtros", "Nothing matches")}</h3>${T("Prueba con otro tramo o quita los filtros.", "Try another range or clear the filters.")}</div>`
          : st.ver === "rec"
            ? `<div class="card empty">${T("Aún no has confirmado ninguna en este turno.", "You have not acknowledged any yet.")}</div>`
            : alertasIncompletas()
              ? ""
              : `<div class="card">${alDia()}</div>`,
    );
    for (const [k, v] of [
      ["alver", st.ver],
      ["almo", st.modo],
    ])
      for (const b of $$(`[data-${k}]`, el)) {
        const on = b.getAttribute("data-" + k) === v;
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", on);
      }
  };
  pintar();

  /* Se recalculan solas cada minuto: solo se repinta si algo cambió */
  document.removeEventListener("csf:alertas", _aviso);
  _aviso = () => {
    if (!el.isConnected)
      return document.removeEventListener("csf:alertas", _aviso);
    const f = S.alerts.map((a) => a.key + (recibida(a) ? 1 : 0)).join();
    if (f !== firma || !!$("[data-alre]", el) !== !!alertasIncompletas())
      pintar();
  };
  document.addEventListener("csf:alertas", _aviso);

  $("[data-alq]", el).oninput = debounce((e) => {
    st.q = e.target.value;
    pintar();
  }, 200);

  const confirmar = unaVez(async (lista) => {
    const claves = lista.filter((a) => a.sev !== "low").map((a) => a.key);
    if (
      claves.length > 1 &&
      !(await confirmBox(
        `${T("¿Marcar como recibidas", "Acknowledge")} <b>${alertas(claves.length)}</b>? ${T("No volverán a avisarte hasta", "They stay quiet until")} ${hastaCuando()}. ${T("Los pendientes no se dan por resueltos.", "This does not resolve them.")}`,
      ))
    )
      return;
    if (!(await ackAlert(claves))) return;
    pintar();
    if (claves.length > 1)
      toast(`${alertas(claves.length)} ${T("por recibidas", "acknowledged")}`);
  });

  /* Tras repintar, el foco vuelve al mismo control */
  const foco = (s) => $(s, el)?.focus({ preventScroll: true });
  el.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if ("ack" in d) {
      const i = $$("[data-ack]", el).indexOf(b);
      b.disabled = true;
      if (!(await ackAlert([d.ack]))) return void (b.disabled = false);
      pintar();
      const q = $$("[data-ack]", el);
      q[Math.min(i, q.length - 1)]?.focus({ preventScroll: true });
    } else if ("go" in d) S.alerts.find((x) => x.key === d.go)?.go();
    else if ("algr" in d)
      confirmar(
        grupos.find((g) => st.modo + ":" + (g.solas ? "solas" : g.k) === d.algr)
          ?.items || [],
      );
    else if ("altodas" in d) confirmar(visibles);
    else if ("alb" in d) {
      st.b = st.b === d.alb ? "" : d.alb;
      pintar();
      foco(`[data-alb="${d.alb}"]`);
    } else if ("alc" in d) {
      st.c = d.alc;
      pintar();
      foco(`[data-alc="${d.alc}"]`);
    } else if ("alver" in d || "almo" in d) {
      if (d.alver) st.ver = d.alver;
      else st.modo = d.almo;
      pintar();
    } else if ("allim" in d) {
      Object.assign(st, { b: "", c: "", t: "", q: "" });
      $("[data-alq]", el).value = "";
      pintar();
    } else if ("alab" in d) {
      const si = !st.abiertos.includes(d.alab);
      st.abiertos = st.abiertos.filter((x) => x !== d.alab);
      if (si) st.abiertos.push(d.alab);
      pintar();
      const m = $$("[data-alab]", el).find((x) => x.dataset.alab === d.alab);
      m?.focus({ preventScroll: true });
      if (!si) m?.scrollIntoView({ block: "nearest" });
    } else if ("alre" in d) {
      for (const m of Object.keys(S.loadErr)) {
        delete S.loadErr[m];
        delete S.cache[m];
      }
      render();
    } else if ("np" in d) {
      await Notification.requestPermission();
      if (Notification.permission !== "default") b.remove();
    }
  };
}

export { viewAlertas };
