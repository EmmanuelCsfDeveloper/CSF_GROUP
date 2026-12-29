/* Entrada mínima: el ingreso se ve y responde de inmediato, y la aplicación completa llega aparte.
   Con sesión guardada se carga ya; sin ella, cuando el navegador queda libre o al ingresar. */
import { idiomaLogin } from "./app/login.js";
import { T } from "./core/i18n.js";
import { S } from "./core/state.js";
import { LS } from "./core/storage.js";
import { $ } from "./core/utils.js";

/* core/supabase.js usa window.supabase al evaluarse: la librería tiene que llegar antes. */
let supabase = null;
const cargarSupabase = () =>
  (supabase ??= new Promise((ok, mal) => {
    if (window.supabase) return ok();
    const s = document.createElement("script");
    s.src = "/vendor/supabase-js-2.45.4.js";
    s.onload = ok;
    s.onerror = () => {
      s.remove();
      supabase = null;
      mal(new Error("No se pudo cargar supabase-js"));
    };
    document.head.appendChild(s);
  }));

let carga = null;
const cargarApp = () => {
  if (!carga) {
    carga = cargarSupabase()
      .then(() => import("./app/bootstrap.js"))
      .then((m) => {
        document.removeEventListener("click", cambiarIdioma);
        m.bootstrap();
      });
    carga.catch(
      () => (carga = null),
    ); /* el siguiente intento vuelve a probar */
  }
  return carga;
};

const cambiarIdioma = (e) => {
  const b = e.target.closest("[data-langsw] [data-l]");
  if (b) idiomaLogin(b.dataset.l);
};

if (LS.getItem("csf-grupo-auth")) {
  cargarSupabase()
    .then(() => import("./core/consultas.js"))
    .then((m) => m.adelantarConsultas())
    .catch(
      () => {},
    ); /* solo es un adelanto: si falla, la aplicación consulta normalmente */
  cargarApp().catch((e) => {
    console.error(e);
    $("#app").classList.add("hide");
    $("#arranque").hidden = false;
  });
} else {
  if (S.lang !== "es") idiomaLogin(S.lang);
  document.addEventListener("click", cambiarIdioma);

  /* Si ingresan antes de que llegue la aplicación, se espera y se repite el envío: para entonces
     installAppAuth ya reemplazó este manejador por el definitivo. */
  const form = $("#lgForm");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const b = $("#lgB");
    b.disabled = true;
    $("#lgErr").classList.add("hide");
    try {
      await cargarApp();
    } catch (err) {
      console.error(err);
      $("#lgErr").textContent = T(
        "La aplicación no pudo cargar. Revisa tu conexión a internet y vuelve a intentarlo; si sigue igual, recarga la página.",
        "The app could not load. Check your internet connection and try again; if it keeps failing, reload the page.",
      );
      $("#lgErr").classList.remove("hide");
      return;
    } finally {
      b.disabled = false;
    }
    form.dispatchEvent(new Event("submit", { cancelable: true }));
  };

  const adelantar = () => cargarApp().catch(() => {});
  const alQuedarLibre = () =>
    window.requestIdleCallback
      ? requestIdleCallback(adelantar, { timeout: 2000 })
      : setTimeout(adelantar, 300);
  if (document.readyState === "complete") alQuedarLibre();
  else addEventListener("load", alQuedarLibre);
}
