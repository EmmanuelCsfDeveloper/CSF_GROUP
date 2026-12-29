import { ROUTES } from "./routes.js";
import { L, T } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { myLoc } from "../core/permissions.js";
import { S, SEDES } from "../core/state.js";
import { LS } from "../core/storage.js";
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
      h += `<a href="#${k}" data-r="${k}">${ic(r.icon)}<span>${esc(L(r.t))}</span>${r.cnt ? '<span class="cnt hide">0</span>' : ""}</a>`;
  });
  $("#nav").innerHTML = h;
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
  try {
    await r.fn(v);
    avisoCarga(v, r.mods || []);
  } catch (e) {
    if (!v.isConnected) return;
    console.error(e);
    v.innerHTML = `<div class="notice red">${ic("alert")}<div>${esc(errMsg(e))}</div></div>`;
  }
  computeAlerts();
}

function setLang(l) {
  S.lang = l;
  LS.setItem("csf_lang", l);
  document.documentElement.lang = l;
  $$("[data-langsw]").forEach(
    (w) =>
      (w.innerHTML = `<button data-l="es" class="${l === "es" ? "on" : ""}">ES</button><button data-l="en" class="${l === "en" ? "on" : ""}">EN</button>`),
  );
  loginTexts();
  if (S.me) {
    buildNav();
    fillSede();
    fillMe();
    closeDrawer();
    render();
  }
}

function loginTexts() {
  $("#lgTag").innerHTML =
    `${T("Todo el grupo en un solo lugar.", "The whole group in one place.")}<small>${T("Motos, reservas, taller, inventarios, gastos y alertas en tiempo real para Medellín y Bogotá.", "Bikes, bookings, shop, inventory, expenses and real-time alerts for Medellín and Bogotá.")}</small>`;
  $("#lgH").textContent = T("Ingresar", "Sign in");
  $("#lgP").textContent = T(
    "Usa tu correo empresarial y tu contraseña.",
    "Use your company email and password.",
  );
  $("#lgEL").textContent = T("Correo empresarial", "Company email");
  $("#lgPL").textContent = T("Contraseña", "Password");
  $("#lgB").textContent = T("Ingresar", "Sign in");
  $("#lgHelp").textContent = T(
    "¿Olvidaste tu contraseña? Pídele al super administrador que te asigne una nueva.",
    "Forgot your password? Ask the super admin to set a new one.",
  );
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
  buildNav,
  render,
  setLang,
  loginTexts,
  fillSede,
  ROLE_N,
  fillMe,
};
