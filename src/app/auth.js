import { startRealtime } from "./live-sync.js";
import { traerPerezosas } from "./perezosas.js";
import { buildNav } from "./menu.js";
import { adelantarRuta, fillMe, fillSede, render, setLang } from "./shell.js";
import { olvidarAdelantos, pedir } from "../core/consultas.js";
import { loadCfg, loadMotos, loadStaff } from "../core/data.js";
import { T } from "../core/i18n.js";
import { myLoc } from "../core/permissions.js";
import { S } from "../core/state.js";
import { LS, SS } from "../core/storage.js";
import { SB } from "../core/supabase.js";
import { $, $$, errMsg, toast } from "../core/utils.js";
import {
  computeAlerts,
  loadAcks,
  showAlertsModal,
} from "../features/alertas/index.js";
import { closeDrawer, modal } from "../ui/modal.js";

async function forcePassword() {
  return new Promise((res) => {
    const m = modal(
      T("Crea tu contraseña", "Create your password"),
      `<p class="muted">${T("Es tu primer ingreso o se te asignó una contraseña temporal. Crea una propia de al menos 8 caracteres.", "This is your first sign-in or you were given a temporary password. Create your own with at least 8 characters.")}</p><div class="f" style="margin-bottom:10px"><label>${T("Nueva contraseña", "New password")}</label><input type="password" data-p1 autocomplete="new-password"></div><div class="f"><label>${T("Repítela", "Repeat it")}</label><input type="password" data-p2 autocomplete="new-password"></div>`,
      {
        size: "sm",
        foot: `<button class="btn pri" data-ok>${T("Guardar contraseña", "Save password")}</button>`,
      },
    );
    $("[data-x]", m).remove();
    $("[data-ok]", m).onclick = async () => {
      const a = $("[data-p1]", m).value,
        b = $("[data-p2]", m).value;
      if (a.length < 8)
        return toast(T("Mínimo 8 caracteres", "At least 8 characters"), 1);
      if (a !== b)
        return toast(
          T("Las contraseñas no coinciden", "Passwords do not match"),
          1,
        );
      const { error } = await SB.auth.updateUser({ password: a });
      if (error) return toast(errMsg(error), 1);
      await SB.rpc("password_changed");
      m.remove();
      toast(T("Contraseña actualizada", "Password updated"));
      res();
    };
  });
}

let _booted = false,
  _saliendo = false;

/* Terminar la sesión recarga la página: así no quedan en memoria datos del usuario anterior ni
   procesos a medias que sigan usándolo. */
function terminarSesion(aviso) {
  if (_saliendo) return;
  _saliendo = true;
  if (aviso) SS.setItem("csf_aviso", aviso);
  history.replaceState(null, "", location.pathname);
  location.reload();
}

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

async function boot() {
  let { data, error } = await pedir("whoami");
  for (let i = 1; error && !error.code && i < 3; i++) {
    await pausa(800 * i);
    ({ data, error } = await SB.rpc("whoami"));
  }
  if (error) {
    showLogin(errMsg(error));
    return;
  }
  if (!data) {
    await SB.auth.signOut();
    showLogin(
      T(
        "Tu correo no tiene acceso activo. Contacta al super administrador.",
        "Your email has no active access. Contact the super admin.",
      ),
    );
    return;
  }
  S.me = data;
  if (myLoc() !== "ALL") S.sede = myLoc();
  $("#login").classList.add("hide");
  $("#app").classList.remove("hide", "cargando");
  if (data.must_change) await forcePassword();
  adelantarRuta(location.hash.slice(1).split("?")[0] || "inicio");
  await Promise.all([loadCfg(), loadStaff(), loadMotos(), loadAcks()]);
  fillSede();
  fillMe();
  buildNav();
  if (!_booted) {
    _booted = true;
    startRealtime();
    setInterval(() => {
      computeAlerts();
    }, 60000);
    window.addEventListener("hashchange", () => {
      closeDrawer();
      $$(".ov").forEach((o) => (o.close ? o.close() : o.remove()));
      render();
    });
  }
  render().finally(() => setTimeout(traerPerezosas, 1500));
}

function showLogin(msg) {
  olvidarAdelantos();
  $("#app").classList.add("hide");
  $("#login").classList.remove("hide");
  const e = $("#lgErr");
  if (msg) {
    e.textContent = msg;
    e.classList.remove("hide");
  } else if (!e.dataset.keep) e.classList.add("hide");
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installAppAuth() {
  $("#lgForm").onsubmit = async (e) => {
    e.preventDefault();
    const b = $("#lgB");
    b.disabled = true;
    $("#lgErr").classList.add("hide");
    let error;
    try {
      ({ error } = await SB.auth.signInWithPassword({
        email: $("#lgE").value.trim().toLowerCase(),
        password: $("#lgPw").value,
      }));
    } catch (err) {
      error = err;
    }
    b.disabled = false;
    if (error) {
      showLogin(errMsg(error));
      return;
    }
    $("#lgPw").value = "";
    try {
      await boot();
    } catch (err) {
      showLogin(errMsg(err));
    }
  };

  let _pidioSalir = false;
  $("#logout").onclick = async () => {
    _pidioSalir = true;
    let error;
    try {
      ({ error } = await SB.auth.signOut());
    } catch (e) {
      error = e;
    }
    /* Sin conexión la sesión seguiría guardada en este equipo */
    if (error) LS.removeItem("csf-grupo-auth");
    terminarSesion();
  };

  $("#ham").onclick = () => document.body.classList.toggle("nav-open");

  $("#scrim").onclick = () => document.body.classList.remove("nav-open");

  $("#bell").onclick = () => showAlertsModal(false);

  $("#sedeSel").onchange = (e) => {
    S.sede = e.target.value;
    LS.setItem("csf_sede", S.sede);
    if (S.me && S.me.mods_sede) buildNav();
    render();
  };

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-langsw] [data-l]");
    if (b) setLang(b.dataset.l);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const ov = $$(".ov").pop();
      if (ov && !ov.querySelector("[data-p1]"))
        ov.close ? ov.close() : ov.remove();
      else if ($(".drawer")) closeDrawer();
    }
  });

  setLang(S.lang);

  (function () {
    let framed = false;
    try {
      framed = window.self !== window.top;
    } catch (e) {
      framed = true;
    }
    if (framed) {
      const e = $("#lgErr");
      e.innerHTML = T(
        "Estás viendo una <b>vista previa</b> del archivo y aquí no hay conexión con la base de datos. Publica la carpeta en Netlify y abre <b>csf-grupo.netlify.app</b>, o abre el archivo index.html con doble clic desde tu computador.",
        "You are viewing a <b>preview</b> of the file and it cannot connect to the database here. Publish the folder on Netlify and open <b>csf-grupo.netlify.app</b>, or double-click index.html on your computer.",
      );
      e.classList.remove("hide");
      e.dataset.keep = 1;
    }
  })();

  SB.auth
    .getSession()
    .then(({ data }) => {
      if (data && data.session) boot().catch((e) => showLogin(errMsg(e)));
      else {
        const aviso = SS.getItem("csf_aviso");
        SS.removeItem("csf_aviso");
        showLogin(aviso);
      }
    })
    .catch(() => showLogin());

  SB.auth.onAuthStateChange((ev) => {
    if (ev === "SIGNED_OUT" && S.me)
      terminarSesion(
        _pidioSalir
          ? ""
          : T(
              "Tu sesión terminó. Ingresa de nuevo.",
              "Your session ended. Sign in again.",
            ),
      );
  });
}

export { forcePassword, _booted, boot, showLogin, installAppAuth };
