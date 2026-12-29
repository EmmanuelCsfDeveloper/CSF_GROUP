import { T } from "../core/i18n.js";
import { S } from "../core/state.js";
import { LS } from "../core/storage.js";
import { $, $$ } from "../core/utils.js";

/* Lo único que necesita la pantalla de ingreso antes de que llegue el resto de la aplicación
   (ver src/main.js). No importar aquí nada de features/ ni de core/supabase.js. */

/* index.html ya trae estos textos en español para pintarse sin esperar JavaScript:
   si cambian aquí, cambiarlos también allá. */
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

/* Cambia el idioma de lo que existe sin sesión; setLang (shell.js) se encarga del resto. */
function idiomaLogin(l) {
  S.lang = l;
  LS.setItem("csf_lang", l);
  document.documentElement.lang = l;
  $$("[data-langsw]").forEach(
    (w) =>
      (w.innerHTML = `<button type="button" data-l="es" class="${l === "es" ? "on" : ""}">ES</button><button type="button" data-l="en" class="${l === "en" ? "on" : ""}">EN</button>`),
  );
  loginTexts();
}

export { loginTexts, idiomaLogin };
