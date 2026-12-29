import { T } from "../core/i18n.js";
import { S } from "../core/state.js";
import { RED } from "../core/supabase.js";
import { errMsg, toast } from "../core/utils.js";

/* Ningún error se pierde en silencio: antes, si un botón fallaba sin capturar el error, la
   pantalla no decía nada y parecía que se había guardado. */
function avisarError(e) {
  if (!S.me || !e || e.name === "AbortError") return;
  const interno =
    e instanceof ReferenceError ||
    e instanceof SyntaxError ||
    (e instanceof TypeError && !/fetch|network|load failed/i.test(e.message));
  toast(
    interno
      ? T(
          "Algo salió mal y la acción pudo quedar incompleta. Recarga la página y revisa antes de repetirla.",
          "Something went wrong and the action may be incomplete. Reload and check before repeating it.",
        )
      : errMsg(e),
    1,
  );
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installAppErroresGlobales() {
  window.addEventListener("unhandledrejection", (e) => avisarError(e.reason));
  window.addEventListener("error", (e) => avisarError(e.error));

  window.addEventListener("beforeunload", (e) => {
    if (!RED.escrituras) return;
    e.preventDefault();
    e.returnValue = "";
  });
}

export { avisarError, installAppErroresGlobales };
