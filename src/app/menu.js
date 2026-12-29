import {
  moverApartado,
  moverSeccion,
  ordenarMenu,
  pasoApartado,
  pasoSeccion,
  porDefecto,
} from "./menu-orden.js";
import { ROUTES } from "./routes.js";
import { L, T } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { S } from "../core/state.js";
import { LS } from "../core/storage.js";
import { $, $$, esc } from "../core/utils.js";
import { confirmBox } from "../ui/modal.js";

const GROUPS = [
  ["General", "General"],
  ["Operación", "Operations"],
  ["Inventarios", "Inventories"],
  ["Administración", "Administration"],
  ["Sistema", "System"],
];

/* Correo de quien está organizando su menú; si entra otra persona, el modo no se hereda. */
let _organiza = null;
const organizando = () => !!S.me && _organiza === S.me.email;

/* ---------- Orden guardado (por usuario, en este navegador) ---------- */
const clave = () => "csf_menu_" + S.me.email;
const rutas = () => Object.entries(ROUTES).map(([k, r]) => ({ k, g: r.g }));

function menuActual() {
  let guardado = null;
  try {
    guardado = JSON.parse(LS.getItem(clave()));
  } catch (e) {}
  return ordenarMenu(rutas(), GROUPS.length, guardado);
}

function guardarMenu(menu) {
  const x = JSON.stringify(menu);
  if (x === JSON.stringify(porDefecto(rutas(), GROUPS.length)))
    LS.removeItem(clave());
  else LS.setItem(clave(), x);
}

/* Lo que el usuario ve. Al organizar también aparecen los apartados que dejó vacíos,
   para poder devolverles secciones. */
function menuVisible() {
  const ve = (k) => ROUTES[k].show();
  const propios = new Set(
    rutas()
      .filter((r) => ve(r.k))
      .map((r) => r.g),
  );
  return menuActual()
    .map(({ g, k }) => ({ g, k: k.filter(ve) }))
    .filter(({ g, k }) => k.length || (organizando() && propios.has(g)));
}

/* ---------- Pintar ---------- */
function buildNav() {
  const menu = menuVisible();
  $("#side").classList.toggle("organiza", organizando());
  $("#nav").innerHTML = organizando()
    ? menu.map((x) => apartadoEditable(menu, x)).join("")
    : menu
        .map(
          ({ g, k }) =>
            `<div class="grp">${L(GROUPS[g])}</div>${k.map(enlace).join("")}`,
        )
        .join("");
  pintarPie();
}

function enlace(k) {
  const r = ROUTES[k];
  /* El contador repite el de la campana, que ya está calculado */
  const n = $("#bellN");
  const cnt = r.cnt
    ? `<span class="cnt${n.classList.contains("hide") ? " hide" : ""}">${n.textContent || 0}</span>`
    : "";
  return `<a href="./#${k}" data-r="${k}"${k === S.route ? ' class="on"' : ""}>${ic(r.icon)}<span>${esc(L(r.t))}</span>${cnt}</a>`;
}

const AGARRE =
  '<svg class="agarre" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.8"/><circle cx="15" cy="5" r="1.8"/><circle cx="9" cy="12" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="9" cy="19" r="1.8"/><circle cx="15" cy="19" r="1.8"/></svg>';

function flechas(nombre, puede) {
  return [
    [-1, T("Subir", "Move up"), "M6 15l6-6 6 6"],
    [1, T("Bajar", "Move down"), "M6 9l6 6 6-6"],
  ]
    .map(
      ([d, t, p]) =>
        `<button type="button" data-paso="${d}" aria-label="${t} ${esc(nombre)}" title="${t}"${puede(d) ? "" : " disabled"}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="${p}"/></svg></button>`,
    )
    .join("");
}

function apartadoEditable(menu, { g, k }) {
  const nombre = L(GROUPS[g]);
  const filas = k.map((c) => {
    const n = L(ROUTES[c].t);
    return `<div class="mi" data-sec="${c}">${AGARRE}${ic(ROUTES[c].icon)}<span title="${esc(n)}">${esc(n)}</span>${flechas(n, (d) => pasoSeccion(menu, c, d))}</div>`;
  });
  return `<section data-ap="${g}"><div class="grp">${AGARRE}<span>${nombre}</span>${flechas(nombre, (d) => pasoApartado(menu, g, d))}</div>${filas.join("") || `<div class="vacio">${T("Vacío: arrastra aquí una sección", "Empty: drag a section here")}</div>`}</section>`;
}

function pintarPie() {
  $("#navPie").innerHTML = organizando()
    ? `<p>${T("Arrastra o usa las flechas. Se guarda solo, para tu usuario en este navegador.", "Drag or use the arrows. Saved automatically, for your user in this browser.")}</p><button type="button" data-orden="reset"${LS.getItem(clave()) ? "" : " disabled"}>${T("Restablecer", "Reset")}</button><button type="button" class="listo" data-orden="fin">${T("Listo", "Done")}</button>`
    : `<button type="button" data-orden="ini">${ic("swap", 16)}<span>${T("Organizar menú", "Organize menu")}</span></button>`;
}

function organizar(si) {
  _organiza = si ? S.me.email : null;
  buildNav();
  $(`#navPie [data-orden=${si ? "fin" : "ini"}]`).focus({
    preventScroll: true,
  });
}

/* ---------- Mover ---------- */
const selector = ({ sec, ap }) =>
  sec ? `[data-sec="${sec}"]` : `[data-ap="${ap}"] > .grp`;

const quePieza = (el) => {
  const mi = el.closest(".mi");
  if (mi) return { sec: mi.dataset.sec };
  const grp = el.closest(".grp");
  return grp && { ap: +grp.parentElement.dataset.ap };
};

function aplicar(pieza, destino) {
  const menu = menuActual();
  guardarMenu(
    pieza.sec
      ? moverSeccion(menu, pieza.sec, destino.g, destino.antes)
      : moverApartado(menu, pieza.ap, destino.antes),
  );
  buildNav();
  const el = $("#nav " + selector(pieza));
  el.classList.add("movida");
  el.scrollIntoView({ block: "nearest" });
  anunciar(pieza);
}

/* Para lectores de pantalla: dónde quedó. */
function anunciar({ sec, ap }) {
  const menu = menuVisible();
  const i = menu.findIndex((x) => (sec ? x.k.includes(sec) : x.g === ap));
  const { g, k } = menu[i];
  const de = T("de", "of");
  $("#navAviso").textContent = sec
    ? `${L(ROUTES[sec].t)}: ${L(GROUPS[g])}, ${k.indexOf(sec) + 1} ${de} ${k.length}`
    : `${L(GROUPS[g])}: ${i + 1} ${de} ${menu.length}`;
}

function darPaso(b) {
  const pieza = quePieza(b);
  const d = +b.dataset.paso;
  const menu = menuVisible();
  const destino = pieza.sec
    ? pasoSeccion(menu, pieza.sec, d)
    : pasoApartado(menu, pieza.ap, d);
  if (!destino) return;
  aplicar(pieza, destino);
  /* El foco sigue a la pieza para poder repetir con el teclado */
  const fila = $("#nav " + selector(pieza));
  const mismo = $(`[data-paso="${d}"]`, fila);
  (mismo.disabled ? $(`[data-paso="${-d}"]`, fila) : mismo).focus({
    preventScroll: true,
  });
}

/* ---------- Arrastrar (ratón, lápiz y dedo) ---------- */
/* El primer hermano cuya mitad queda debajo del puntero: ahí se inserta. */
const debajo = (els, y) =>
  els.find((e) => {
    const r = e.getBoundingClientRect();
    return y < r.top + r.height / 2;
  });

function destinoEn(pieza, y) {
  const aps = $$("#nav [data-ap]");
  if (!pieza.sec) {
    const s = debajo(aps, y);
    const fin = aps[aps.length - 1].getBoundingClientRect().bottom;
    return {
      antes: s && +s.dataset.ap,
      y: s ? s.getBoundingClientRect().top + 6 : fin,
    };
  }
  const s = aps.find((e) => y < e.getBoundingClientRect().bottom) || aps.at(-1);
  const filas = $$(".mi", s);
  const f = debajo(filas, y);
  const ultima = filas.at(-1) || $(".grp", s);
  return {
    g: +s.dataset.ap,
    antes: f && f.dataset.sec,
    y: (f || ultima).getBoundingClientRect()[f ? "top" : "bottom"],
  };
}

function arrastrar(ev) {
  if (!organizando() || ev.button || !ev.isPrimary) return;
  if (ev.target.closest("button")) return;
  const pieza = quePieza(ev.target);
  if (!pieza) return;
  /* Con el dedo, solo desde el agarre: el resto de la fila sirve para desplazar la lista */
  if (ev.pointerType === "touch" && !ev.target.closest(".agarre")) return;
  ev.preventDefault();

  const nav = $("#nav");
  const el = $(selector(pieza), nav);
  const linea = document.createElement("div");
  linea.className = "nav-linea";
  const ficha = document.createElement("div");
  ficha.className = "nav-ficha";
  ficha.textContent = $("span", el).textContent;
  const y0 = ev.clientY;
  let x = ev.clientX;
  let y = y0;
  let destino = null;
  let cuadro = 0;

  const paso = () => {
    const c = nav.getBoundingClientRect();
    /* Cerca del borde la lista se desplaza sola */
    if (y < c.top + 40) nav.scrollTop -= Math.min(14, (c.top + 40 - y) / 3);
    else if (y > c.bottom - 40)
      nav.scrollTop += Math.min(14, (y - c.bottom + 40) / 3);
    destino = destinoEn(pieza, y);
    linea.style.cssText = `left:${c.left + 10}px;width:${nav.clientWidth - 20}px;top:${Math.max(c.top, Math.min(c.bottom - 2, destino.y)) - 1}px`;
    ficha.style.transform = `translate(${x + 14}px,${y - 14}px)`;
    cuadro = requestAnimationFrame(paso);
  };
  const mover = (e) => {
    if (e.pointerId !== ev.pointerId) return;
    x = e.clientX;
    y = e.clientY;
    if (cuadro || Math.abs(y - y0) < 5) return;
    document.body.append(linea, ficha);
    document.body.classList.add("arrastra");
    (pieza.sec ? el : el.parentElement).classList.add("llevada");
    paso();
  };
  const fin = (e) => {
    if (
      e.type === "keydown" ? e.key !== "Escape" : e.pointerId !== ev.pointerId
    )
      return;
    /* Escape cancela solo el arrastre, no la organización */
    if (e.type === "keydown") e.stopPropagation();
    cancelAnimationFrame(cuadro);
    document.removeEventListener("pointermove", mover);
    for (const t of ["pointerup", "pointercancel"])
      document.removeEventListener(t, fin);
    document.removeEventListener("keydown", fin, true);
    linea.remove();
    ficha.remove();
    document.body.classList.remove("arrastra");
    $(".llevada", nav)?.classList.remove("llevada");
    if (e.type === "pointerup" && cuadro && organizando())
      aplicar(pieza, destinoEn(pieza, y));
  };
  document.addEventListener("pointermove", mover);
  for (const t of ["pointerup", "pointercancel"])
    document.addEventListener(t, fin);
  document.addEventListener("keydown", fin, true);
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installAppMenu() {
  $("#nav").addEventListener("pointerdown", arrastrar);
  /* Sin esto el navegador toma el arrastre por un desplazamiento y puede ignorar el toque siguiente */
  $("#nav").addEventListener(
    "touchstart",
    (e) => {
      if (e.cancelable && e.target.closest(".agarre")) e.preventDefault();
    },
    { passive: false },
  );
  $("#nav").addEventListener("click", (e) => {
    const b = e.target.closest("[data-paso]");
    if (b) darPaso(b);
  });
  $("#navPie").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-orden]");
    if (!b) return;
    if (b.dataset.orden !== "reset")
      return organizar(b.dataset.orden === "ini");
    const si = await confirmBox(
      T(
        "El menú volverá a su orden original. ¿Continuar?",
        "The menu will go back to its original order. Continue?",
      ),
    );
    if (!si) return;
    LS.removeItem(clave());
    buildNav();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && organizando() && !$(".ov")) organizar(false);
  });
  /* En el celular, tocar fuera cierra el menú y termina de organizar */
  $("#scrim").addEventListener("click", () => {
    if (organizando()) organizar(false);
  });
}

export { buildNav, organizando, installAppMenu };
