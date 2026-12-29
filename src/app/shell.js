import { idiomaLogin } from "./login.js";
import { ROUTES } from "./routes.js";
import { adelantarMods } from "../core/data.js";
import { L, T } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { myLoc } from "../core/permissions.js";
import { S, SEDES } from "../core/state.js";
import { $, $$, errMsg, esc, sedeN } from "../core/utils.js";
import { computeAlerts } from "../features/alertas/index.js";
import { ROLES } from "../features/usuarios/index.js";
import { closeDrawer } from "../ui/modal.js";

const GROUPS = [
  ["General", "General"],
  ["Operación", "Operations"],
  ["Inventarios", "Inventories"],
  ["Administración", "Administration"],
  ["Sistema", "System"],
];

function buildNav() {
  let h = "";
  GROUPS.forEach((gname, gi) => {
    const items = Object.entries(ROUTES).filter(
      ([k, r]) => r.g === gi && r.show(),
    );
    if (!items.length) return;
    h += `<div class="grp">${L(gname)}</div>`;
    for (const [k, r] of items)
      h += `<a href="./#${k}" data-r="${k}">${ic(r.icon)}<span>${esc(L(r.t))}</span>${r.cnt ? '<span class="cnt hide">0</span>' : ""}</a>`;
  });
  $("#nav").innerHTML = h;
}

/* Además de sus módulos (mods), lo que cada pantalla consulta después. Se pide todo de una vez;
   no va en mods porque eso también decide qué cambios en vivo la vuelven a pintar. */
const TAMBIEN = {
  clientes: ["ingresos", "contratos"],
  contratos: ["ingresos"],
  motos: ["reservas", "ingresos"],
  repmotos: ["contratos"],
  reportes: ["revcore", "software"],
  taller: ["control"],
};

function adelantarRuta(key) {
  const r = ROUTES[key];
  if (!r || !r.show()) return;
  /* El inventario no sale de records: tiene su propia consulta (invLoad) */
  const mods = (r.mods || []).filter((m) => m !== "inventario");
  adelantarMods(mods.concat(TAMBIEN[key] || []));
}

let _vista = "";

/* Una sección que no se pudo cargar no debe parecer una sección sin datos. */
function avisoCarga(v, mods) {
  if (!mods.some((m) => S.loadErr[m]) || $("[data-carga-err]", v)) return;
  const b = document.createElement("div");
  b.className = "notice red";
  b.dataset.cargaErr = 1;
  b.innerHTML = `${ic("alert")}<div>${T("No se pudo cargar toda la información de esta sección; lo que ves puede estar incompleto.", "Some information could not be loaded; what you see may be incomplete.")} <button class="btn sm">${T("Reintentar", "Retry")}</button></div>`;
  $("button", b).onclick = (e) => {
    e.stopPropagation();
    for (const m of mods)
      if (S.loadErr[m]) {
        delete S.loadErr[m];
        delete S.cache[m];
      }
    render();
  };
  v.prepend(b);
}

async function render() {
  if (!S.me) return;
  let key = (location.hash || "").replace("#", "").split("?")[0];
  if (!ROUTES[key] || !ROUTES[key].show()) {
    key = ROUTES.inicio.show()
      ? "inicio"
      : Object.keys(ROUTES).find((k) => ROUTES[k].show());
    if (location.hash !== "#" + key) {
      history.replaceState(null, "", "#" + key);
    }
  }
  S.route = key;
  const r = ROUTES[key];
  $("#crumb").textContent = L(r.t);
  document.title = "CSF Grupo · " + L(r.t);
  $$("#nav a").forEach((a) => a.classList.toggle("on", a.dataset.r === key));
  document.body.classList.remove("nav-open");
  let v = $("#view");
  /* Cada sección pinta en su propio contenedor: si una lenta termina después de cambiar de
     sección, escribe en el suyo (ya retirado) y no encima de la actual. */
  if (_vista !== key) {
    const n = v.cloneNode(false);
    n.innerHTML = '<div class="spin"></div>';
    v.replaceWith(n);
    v = n;
    _vista = key;
  }
  v.onclick = null;
  v.onchange = null;
  adelantarRuta(key);
  try {
    await r.fn(v);
    avisoCarga(v, r.mods || []);
  } catch (e) {
    if (!v.isConnected) return;
    console.error(e);
    v.innerHTML = `<div class="notice red">${ic("alert")}<div>${esc(errMsg(e))}</div></div>`;
  }
  /* Las alertas consultan muchos módulos: primero que se pinte la pantalla */
  setTimeout(computeAlerts, 100);
}

function setLang(l) {
  idiomaLogin(l);
  if (S.me) {
    buildNav();
    fillSede();
    fillMe();
    closeDrawer();
    render();
  }
}

function fillSede() {
  const s = $("#sedeSel");
  if (myLoc() !== "ALL") {
    s.classList.add("hide");
    S.sede = myLoc();
    return;
  }
  s.classList.remove("hide");
  s.innerHTML =
    `<option value="ALL">${T("Todas las sedes", "All locations")}</option>` +
    Object.entries(SEDES)
      .map(([k, v]) => `<option value="${k}">${v}</option>`)
      .join("");
  s.value = S.sede;
}

const ROLE_N = (r) => (ROLES[r] ? T(ROLES[r][0], ROLES[r][1]) : r);

function fillMe() {
  const m = S.me;
  $("#meAv").textContent =
    ((m.name || "")[0] || "") + ((m.last || "")[0] || "");
  $("#meNm").textContent = m.name + " " + (m.last || "").split(" ")[0];
  $("#meRl").textContent =
    ROLE_N(m.role) + (m.loc !== "ALL" ? " · " + sedeN(m.loc) : "");
}

export {
  GROUPS,
  adelantarRuta,
  buildNav,
  render,
  setLang,
  fillSede,
  ROLE_N,
  fillMe,
};
