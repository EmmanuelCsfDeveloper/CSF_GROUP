import { T } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { S } from "../core/state.js";
import { $, $$ } from "../core/utils.js";

/* ================= MODAL / DRAWER ================= */
function modal(title, body, { size = "", foot = "", onClose } = {}) {
  const ov = document.createElement("div");
  ov.className = "ov";
  ov.innerHTML = `<div class="modal ${size}" role="dialog" aria-modal="true"><div class="mh"><h2>${title}</h2><button class="x" data-x>${ic("x")}</button></div><div class="mb"></div>${foot ? `<div class="mf">${foot}</div>` : ""}</div>`;
  const mb = $(".mb", ov);
  if (typeof body === "string") mb.innerHTML = body;
  else mb.appendChild(body);
  const close = () => {
    ov.remove();
    if (onClose) onClose();
  };
  ov.addEventListener("click", (e) => {
    if (e.target.closest("[data-x]")) close();
  });
  document.body.appendChild(ov);
  ov.close = close;
  return ov;
}

function drawer(title, body, actions = "") {
  closeDrawer();
  const sc = document.createElement("div");
  sc.className = "dscrim";
  const d = document.createElement("div");
  d.className = "drawer";
  d.innerHTML = `<div class="dh"><h2>${title}</h2>${actions}<button class="x" data-x>${ic("x")}</button></div><div class="db"></div>`;
  const db = $(".db", d);
  if (typeof body === "string") db.innerHTML = body;
  else db.appendChild(body);
  sc.onclick = closeDrawer;
  d.addEventListener("click", (e) => {
    if (e.target.closest("[data-x]")) closeDrawer();
  });
  document.body.append(sc, d);
  return d;
}

function closeDrawer() {
  $$(".drawer,.dscrim").forEach((x) => x.remove());
  if (S._afterDrawer) {
    const f = S._afterDrawer;
    S._afterDrawer = null;
    f();
  }
}

function confirmBox(msg) {
  return new Promise((res) => {
    const m = modal(
      T("Confirmar", "Confirm"),
      `<p style="margin:0">${msg}</p>`,
      {
        size: "sm",
        foot: `<button class="btn" data-n>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-y>${T("Continuar", "Continue")}</button>`,
        onClose: () => res(false),
      },
    );
    $("[data-n]", m).onclick = () => {
      m.remove();
      res(false);
    };
    $("[data-y]", m).onclick = () => {
      m.remove();
      res(true);
    };
  });
}

export { modal, drawer, closeDrawer, confirmBox };
