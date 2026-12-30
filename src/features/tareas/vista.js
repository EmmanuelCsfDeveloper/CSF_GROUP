import {
  horasDe,
  mover,
  porDia,
  rango,
  tareasEntre,
  vencimientosEntre,
} from "./agenda.js";
import { tAssignees } from "./confirmacion.js";
import { toggleDone } from "./index.js";
import { bySede, load, loadStaff, staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  DOW,
  DOWL,
  addD,
  esc,
  fdl,
  fmtN,
  money,
  monthName,
  pd,
  plateH,
  today,
} from "../../core/utils.js";
import { agrupar } from "../alertas/agrupar.js";
import { computeAlerts } from "../alertas/index.js";
import { mostrarDia } from "../reservas/calendario.js";
import { motoProfile } from "../motos/hoja-de-vida.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import estilos from "../../styles/tareas-vista.css?inline";

/* ================= CALENDARIO ================= */
/* Tareas que caben en un día del mes y en una hora de la semana */
const EN_MES = 4;
const EN_HORA = 5;

const CLASES = () => ({
  Tarea: ["ta", T("Tareas", "Tasks")],
  Reunión: ["re", T("Reuniones", "Meetings")],
  Actividad: ["ac", T("Actividades", "Activities")],
  venc: ["ve", T("Vencimientos", "Due dates")],
});
const tipoDe = (o) => (CLASES()[o.r.data.tipo] ? o.r.data.tipo : "Tarea");
const marca = (o) =>
  `${CLASES()[tipoDe(o)][0]}${o.r.data.prioridad === "Alta" ? " alta" : ""}${o.done ? " ya" : ""}`;

const chico = window.matchMedia("(max-width: 760px)");
const corto = (ds) => {
  const [m, a] = monthName(ds.slice(0, 7)).split(" ");
  return { d: pd(ds).getDate(), m: m.slice(0, 3), a };
};
const clasesDia = (ds, st) =>
  `${ds === today() ? " hoy" : ""}${ds < today() ? " pas" : ""}${ds === st.day ? " sel" : ""}${pd(ds).getDay() % 6 ? "" : " fin"}`;
const vencen = (n, ds) =>
  ds < today()
    ? n === 1
      ? T("vencido", "overdue")
      : T("vencidos", "overdue")
    : n === 1
      ? T("vence", "due")
      : T("vencen", "due");
const nTareas = (n) =>
  `${fmtN(n)} ${n === 1 ? T("tarea", "task") : T("tareas", "tasks")}`;
const nVenc = (n) =>
  `${fmtN(n)} ${n === 1 ? T("vencimiento", "due date") : T("vencimientos", "due dates")}`;
const placaVenc = (n, ds) =>
  n
    ? `<span class="ca-v"><b>${fmtN(n)}</b><small>${vencen(n, ds)}</small></span>`
    : "";

function ponerEstilos() {
  if ($("#ca-css")) return;
  const css = document.createElement("style");
  css.id = "ca-css";
  css.textContent = estilos;
  document.head.appendChild(css);
}

function titulo(st, a, b) {
  if (st.mode === "dia") {
    const [dia, ...resto] = fdl(st.day).split(" ");
    return `${dia} <span>${resto.join(" ")}</span>`;
  }
  if (st.mode === "semana") {
    const x = corto(a),
      y = corto(b);
    return `${x.d}${x.m === y.m ? "" : ` ${x.m}`}${x.a === y.a ? "" : ` ${x.a}`} – ${y.d} ${y.m} <span>${y.a}</span>`;
  }
  const [m, y] = monthName(st.day.slice(0, 7)).split(" ");
  return `${m} <span>${y}</span>`;
}

/* ---------- Mes (y tira de la semana en el celular) ---------- */
/* El botón del día cubre la celda; las tareas van encima. Con teclado se entra por el día
   elegido, se camina con las flechas y las tareas se abren desde la agenda. */
function cuadricula(st, a, b, tareas, venc) {
  const mes = st.day.slice(0, 7);
  let h = `<div class="ca-m"><div class="ca-dw">${DOW()
    .map((d) => `<span>${d}</span>`)
    .join("")}</div><div class="ca-g">`;
  for (let ds = a; ds <= b; ds = addD(ds, 1)) {
    const t = tareas[ds] || [],
      v = (venc[ds] || []).length;
    const caben = t.length > EN_MES ? EN_MES - 1 : EN_MES;
    h += `<div class="ca-d${clasesDia(ds, st)}${st.mode === "mes" && ds.slice(0, 7) !== mes ? " out" : ""}"><button type="button" class="ca-n" data-day="${ds}" tabindex="${ds === st.day ? 0 : -1}" ${ds === st.day ? 'aria-current="date"' : ""} aria-label="${esc(fdl(ds))}: ${nTareas(t.length)}, ${nVenc(v)}"><b>${pd(ds).getDate()}</b></button>${placaVenc(v, ds)}${t
      .slice(0, caben)
      .map(
        (o) =>
          `<button type="button" class="ca-e ${marca(o)}" data-ev="${o.i}" tabindex="-1" title="${esc([o.hora, o.r.data.titulo].filter(Boolean).join(" · "))}">${o.hora ? `<i>${esc(o.hora)}</i> ` : ""}${esc(o.r.data.titulo)}</button>`,
      )
      .join(
        "",
      )}${t.length > caben ? `<span class="ca-mas">+${fmtN(t.length - caben)} ${T("tareas", "tasks")}</span>` : ""}</div>`;
  }
  return h + "</div></div>";
}

/* ---------- Semana ---------- */
/* Solo aparecen las horas con algo programado: una semana cabe en la pantalla */
function semana(st, a, tareas, venc) {
  const dias = Array.from({ length: 7 }, (_, i) => addD(a, i));
  const todas = dias.flatMap((d) => tareas[d] || []);
  const celda = (ds, hora) => {
    const t = (tareas[ds] || []).filter((o) => o.hora.slice(0, 2) === hora);
    const caben = t.length > EN_HORA ? EN_HORA - 1 : EN_HORA;
    return `<div class="ca-c${clasesDia(ds, st)}">${t
      .slice(0, caben)
      .map(
        (o) =>
          `<div class="ca-t ${marca(o)}">${chk(o)}<button type="button" data-ev="${o.i}"><b>${esc(o.r.data.titulo)}</b><small>${esc([enPunto(o) ? "" : horario(o), gente(o.r.data)].filter(Boolean).join(" · "))}</small></button></div>`,
      )
      .join(
        "",
      )}${t.length > caben ? `<button type="button" class="ca-mas" data-ver="${ds}">+${fmtN(t.length - caben)} ${T("tareas", "tasks")}</button>` : ""}</div>`;
  };
  return `<div class="ca-s"><span class="ca-esq"></span>${dias
    .map((ds, i) => {
      const v = (venc[ds] || []).length;
      return `<button type="button" class="ca-sd${clasesDia(ds, st)}" data-ver="${ds}" aria-label="${esc(fdl(ds))}: ${nTareas((tareas[ds] || []).length)}, ${nVenc(v)}"><span><b>${pd(ds).getDate()}</b>${DOW()[i]}</span>${placaVenc(v, ds)}</button>`;
    })
    .join("")}${horasDe(todas)
    .map(
      (h) =>
        `<span class="ca-hr">${h ? `${h}:00` : T("Sin hora", "No time")}</span>${dias.map((ds) => celda(ds, h)).join("")}`,
    )
    .join(
      "",
    )}${todas.length ? "" : `<p class="ca-nada">${T("No hay tareas esta semana.", "No tasks this week.")}</p>`}</div>`;
}

/* ---------- Agenda del día ---------- */
const chk = (o) =>
  `<input type="checkbox" data-chk="${o.i}" ${o.done ? "checked" : ""} aria-label="${T("Hecha", "Done")}: ${esc(o.r.data.titulo)}">`;
const horario = (o) =>
  o.hora + (o.hora && o.r.data.horaFin ? "–" + o.r.data.horaFin : "");
const enPunto = (o) => o.hora.endsWith(":00") && !o.r.data.horaFin;
const gente = (d) => {
  const g = tAssignees(d);
  return g.length
    ? staffName(g[0]) + (g.length > 1 ? ` +${g.length - 1}` : "")
    : "";
};

function agenda(st, tareas, venc) {
  const ds = st.day,
    d = pd(ds),
    t = tareas[ds] || [],
    v = venc[ds] || [];
  const fila = (o) => {
    const x = o.r.data;
    const nota = [
      tr(tipoDe(o)),
      x.prioridad === "Alta" && T("prioridad alta", "high priority"),
      gente(x),
      x.lugar,
      x.repetir && x.repetir !== "Única" && tr(x.repetir),
    ];
    return `<div class="ca-t ${marca(o)}">${chk(o)}<button type="button" data-ev="${o.i}"><b>${esc(x.titulo)}</b><small>${esc(nota.filter(Boolean).join(" · "))}</small></button><time>${esc(o.hora)}${x.horaFin ? `<small>${esc(x.horaFin)}</small>` : ""}</time></div>`;
  };
  const grupos = agrupar(v, "asunto");
  /* En la vista de un día la fecha ya es el título de la pantalla */
  const cab =
    st.mode === "dia"
      ? ""
      : `<header class="${ds === today() ? "hoy" : ""}"><b>${d.getDate()}</b><div><strong>${ds === today() ? T("Hoy, ", "Today, ") : ""}${ds === today() ? DOWL()[d.getDay()].toLowerCase() : DOWL()[d.getDay()]}</strong><small>${[t.length && nTareas(t.length), v.length && nVenc(v.length)].filter(Boolean).join(" · ") || T("Día libre", "Nothing planned")}</small></div><button type="button" class="btn sm" data-addd="${ds}" aria-label="${T("Agregar tarea este día", "Add task on this day")}" title="${T("Agregar tarea este día", "Add task on this day")}">${ic("plus", 15)}</button></header>`;
  return `${cab}<div class="ca-pc"><div>${
    t.map(fila).join("") ||
    `<p class="ca-nada">${T("Sin tareas para este día.", "No tasks on this day.")}</p>`
  }</div>${
    v.length
      ? `<div class="ca-ve"><h3>${T("Vencimientos", "Due dates")}</h3>${grupos
          .map(
            (g) =>
              `<details ${st.mode === "dia" || grupos.length === 1 ? "open" : ""}><summary><span>${esc(tr(g.k))}</span><b>${fmtN(g.items.length)}</b></summary>${g.items
                .map(
                  (x) =>
                    `<button type="button" data-ve="${esc(x.key)}">${x.placa ? plateH(x.placa) : ""}<span>${esc(x.quien || x.nota || "")}</span>${x.valor ? `<b>${money(x.valor)}</b>` : ""}</button>`,
                )
                .join("")}</details>`,
          )
          .join("")}</div>`
      : ""
  }</div>`;
}

/* ---------- Pantalla ---------- */
async function viewTareas(el) {
  ponerEstilos();
  await Promise.all([load("tareas"), loadStaff()]);
  const st = (S.params.tk = {
    mode: "mes",
    day: today(),
    per: "",
    sin: [],
    ...S.params.tk,
  });

  el.innerHTML = `<div class="ca"><div class="toolbar"><div class="seg">${[
    ["mes", T("Mes", "Month")],
    ["semana", T("Semana", "Week")],
    ["dia", T("Día", "Day")],
  ]
    .map((x) => `<button type="button" data-md="${x[0]}">${x[1]}</button>`)
    .join(
      "",
    )}</div><select data-per aria-label="${T("Tareas de", "Tasks of")}"></select><div class="sp"></div><button type="button" class="btn pri" data-newt>${ic("plus", 16)} ${T("Nueva tarea o reunión", "New task or meeting")}</button></div>
  <div class="ca-h"><div class="ca-nv"><button type="button" data-nv="-1" aria-label="${T("Anterior", "Previous")}">‹</button><button type="button" data-nv="0">${T("Hoy", "Today")}</button><button type="button" data-nv="1" aria-label="${T("Siguiente", "Next")}">›</button></div><h2 aria-live="polite" data-tit></h2><div class="ca-f" role="group" aria-label="${T("Qué se muestra", "What is shown")}" data-fil></div></div>
  <div class="ca-cu" data-cu></div></div>`;
  const raiz = el.firstElementChild;
  let tareas = [],
    venc = [];

  const pintar = () => {
    const [a, b] = rango(st.mode, st.day);
    const lista = S.cache.tareas || [];
    const personas = [...new Set(lista.flatMap((r) => tAssignees(r.data)))]
      .filter((p) => p !== S.me.email)
      .sort((x, y) => staffName(x).localeCompare(staffName(y)));
    /* La agenda de un día fuera del rango no existe: el día elegido siempre está adentro */
    const todas = tareasEntre(lista, a, b, st.per);
    const todosV = vencimientosEntre(
      S.alerts,
      lvl("motos") >= 1 ? bySede(S.cache.motos || []) : [],
      a,
      b,
      motoProfile,
    );
    tareas = todas.filter((o) => !st.sin.includes(tipoDe(o)));
    tareas.forEach((o, i) => (o.i = i));
    venc = st.sin.includes("venc") ? [] : todosV;
    const tD = porDia(tareas, "date"),
      vD = porDia(venc, "due");

    raiz
      .querySelectorAll("[data-md]")
      .forEach((x) => x.classList.toggle("on", x.dataset.md === st.mode));
    const per = $("[data-per]", raiz);
    per.innerHTML = [
      ["", T("Tareas de todos", "Everyone's tasks")],
      [S.me.email, T("Mis tareas", "My tasks")],
      ...personas.map((p) => [p, staffName(p)]),
    ]
      .map((x) => `<option value="${esc(x[0])}">${esc(x[1])}</option>`)
      .join("");
    per.value = st.per;
    $("[data-tit]", raiz).innerHTML = titulo(st, a, b);
    $("[data-fil]", raiz).innerHTML = Object.entries(CLASES())
      .map(([k, [c, l]]) => {
        const n =
          k === "venc"
            ? todosV.length
            : todas.filter((o) => tipoDe(o) === k).length;
        return `<button type="button" data-ti="${k}" aria-pressed="${!st.sin.includes(k)}"><i class="${c}"></i>${l} <b>${fmtN(n)}</b></button>`;
      })
      .join("");
    const cu = $("[data-cu]", raiz);
    cu.className = `ca-cu ${st.mode}`;
    /* En pantallas altas las semanas se reparten el espacio que sobra */
    cu.style.setProperty("--filas", Math.ceil((pd(b) - pd(a)) / 6048e5));
    const panel = `<section class="ca-p">${agenda(st, tD, vD)}</section>`;
    cu.innerHTML =
      st.mode === "dia"
        ? panel
        : st.mode === "semana" && !chico.matches
          ? semana(st, a, tD, vD)
          : cuadricula(st, a, b, tD, vD) + panel;
  };
  pintar();

  /* El mes se ve de una vez; los vencimientos llegan cuando termina su cálculo */
  const firma = () => S.alerts.map((x) => x.key).join();
  const antes = firma();
  computeAlerts().then(() => {
    if (!raiz.isConnected || firma() === antes) return;
    const dia = document.activeElement?.dataset.day;
    pintar();
    if (dia) $(`[data-day="${dia}"]`, raiz)?.focus({ preventScroll: true });
  });
  const alCambiar = () => {
    if (raiz.isConnected) pintar();
    else chico.removeEventListener("change", alCambiar);
  };
  chico.addEventListener("change", alCambiar);

  const ir = (day, mode = st.mode) => {
    st.day = day;
    st.mode = mode;
    pintar();
  };
  const nueva = (fecha) => openForm("tareas", null, { preset: { fecha } });
  el.onclick = (e) => {
    const de = (k) => {
      const x = e.target.closest(`[data-${k}]`);
      return x && x.dataset[k];
    };
    let v;
    if ((v = de("md"))) ir(st.day, v);
    else if ((v = de("nv")))
      ir(+v ? mover(st.mode, st.day, +v, today()) : today());
    else if ((v = de("ti"))) {
      st.sin = st.sin.includes(v)
        ? st.sin.filter((x) => x !== v)
        : [...st.sin, v];
      pintar();
      $(`[data-ti="${v}"]`, raiz).focus();
    } else if (e.target.closest("[data-newt]")) nueva(st.day);
    else if ((v = de("addd"))) nueva(v);
    else if ((v = de("ev"))) showDetail("tareas", tareas[+v].r);
    else if ((v = de("ve"))) venc.find((x) => x.key === v).go();
    else if ((v = de("ver"))) ir(v, "dia");
    else if ((v = de("day"))) {
      ir(v);
      $(`[data-day="${v}"]`, raiz).focus({ preventScroll: true });
      mostrarDia($(".ca-p", raiz));
    }
  };
  el.onkeydown = (e) => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[
      e.key
    ];
    if (!n || !e.target.matches("[data-day]")) return;
    e.preventDefault();
    ir(addD(e.target.dataset.day, n));
    $(`[data-day="${st.day}"]`, raiz).focus();
  };
  el.onchange = async (e) => {
    if (e.target.matches("[data-per]")) {
      st.per = e.target.value;
      pintar();
    }
    if (e.target.matches("[data-chk]")) {
      const i = e.target.dataset.chk;
      const o = tareas[+i];
      e.target.disabled = true;
      try {
        await toggleDone(o.r, o.date);
      } catch {
        /* toggleDone ya avisó; se vuelve a pintar como estaba */
      }
      if (!raiz.isConnected) return;
      pintar();
      $(`[data-chk="${i}"]`, raiz)?.focus({ preventScroll: true });
    }
  };
}

export { viewTareas };
