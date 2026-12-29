import { listFiles, renderFiles } from "../../core/attachments.js";
import { load, staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { $, esc, fd } from "../../core/utils.js";
import { showDetail } from "../../ui/detail.js";
import { closeDrawer } from "../../ui/modal.js";

/* ===== Control de motos ↔ Taller interno: fotos y archivos compartidos ===== */
const ctrlTallerLogs = (c) => {
  const d = c.data;
  return (S.cache.taller || [])
    .filter(
      (t) =>
        t.data.controlId === c.id ||
        (!t.data.controlId &&
          t.data.placa === d.placa &&
          t.data.fecha >= (d.fRegistro || "") &&
          (!d.fRetorno || t.data.fecha <= d.fRetorno)),
    )
    .sort((a, b) =>
      String(a.data.fecha + (a.data.hIni || "")).localeCompare(
        String(b.data.fecha + (b.data.hIni || "")),
      ),
    );
};

const tallerCtrl = (t) =>
  (S.cache.control || []).find((c) => c.id === t.data.controlId) ||
  (S.cache.control || [])
    .filter(
      (c) =>
        c.data.placa === t.data.placa &&
        t.data.fecha >= (c.data.fRegistro || "") &&
        (!c.data.fRetorno || t.data.fecha <= c.data.fRetorno),
    )
    .sort((a, b) =>
      String(b.data.fRegistro).localeCompare(String(a.data.fRegistro)),
    )[0];

async function sharedFiles(el, title, items, emptyTxt) {
  el.innerHTML = `<div class="sec"><h3>${ic("file", 16)} ${title}</h3><div data-sf><div class="spin" style="margin:8px auto"></div></div></div>`;
  const box = $("[data-sf]", el);
  const lists = await Promise.all(
    items.map((it) => listFiles(it.path).then((fs) => ({ it, fs }))),
  );
  const withF = lists.filter((x) => x.fs.length);
  if (!withF.length) {
    box.innerHTML = `<p class="muted small" style="margin:0">${emptyTxt}</p>`;
    return;
  }
  box.innerHTML = withF
    .map(
      (x, i) =>
        `<div style="margin-bottom:10px"><div class="small b" style="margin-bottom:4px">${x.it.label} <span class="muted" style="font-weight:500">· ${x.fs.length} ${T("archivo(s)", "file(s)")}</span>${x.it.open ? ` <button type="button" data-sfo="${i}" class="lk small">${T("ver registro ›", "open ›")}</button>` : ""}</div><div data-sfg="${i}"></div></div>`,
    )
    .join("");
  withF.forEach((x, i) =>
    renderFiles($(`[data-sfg="${i}"]`, box), x.it.path, {
      canUpload: false,
    }),
  );
  box.addEventListener("click", (e) => {
    const o = e.target.closest("[data-sfo]");
    if (o) {
      const it = withF[+o.dataset.sfo].it;
      closeDrawer();
      setTimeout(it.open, 250);
    }
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installControlArchivosCompartidos() {
  (function () {
    const C = MODS.control;
    const od = C.detail;
    C.detail = async (rec, el, d, top) => {
      if (od) await od(rec, el, d, top);
      if (lvl("taller") < 1) return;
      await load("taller");
      const logs = ctrlTallerLogs(rec);
      if (!logs.length) return;
      const box = document.createElement("div");
      el.appendChild(box);
      await sharedFiles(
        box,
        T(
          "Fotos y archivos del Taller interno",
          "Internal shop photos & files",
        ),
        logs.map((t) => ({
          path: "taller/" + t.id,
          label: `${fd(t.data.fecha)}${t.data.hIni ? " " + esc(t.data.hIni) : ""} · ${esc(tr(t.data.tipo || ""))} — ${esc(String(t.data.labor || "").slice(0, 70))}${t.created_by ? " · " + esc(staffName(t.created_by)) : ""}`,
          open: () => showDetail("taller", t),
        })),
        T(
          "El mecánico aún no ha subido fotos en los servicios de taller de esta atención.",
          "No shop photos yet for this ticket.",
        ),
      );
      const hd = box.querySelector("h3");
      if (hd)
        hd.insertAdjacentHTML(
          "beforeend",
          ` <span class="small muted" style="font-weight:500">· ${logs.length} ${T("servicio(s) vinculado(s)", "linked service(s)")}</span>`,
        );
    };
    const Tl = MODS.taller;
    const ot = Tl.detail;
    Tl.detail = async (rec, el, d, top) => {
      if (ot) await ot(rec, el, d, top);
      if (lvl("control") < 1) return;
      await load("control");
      const c = tallerCtrl(rec);
      if (!c) return;
      const box = document.createElement("div");
      el.appendChild(box);
      await sharedFiles(
        box,
        T(
          "Archivos de la atención en Control de motos",
          "Bike control ticket files",
        ),
        [
          {
            path: "control/" + c.id,
            label: `${esc(tr(c.data.motivo || ""))} · ${fd(c.data.fRegistro)} · ${esc(tr(c.data.estado || ""))}`,
            open: () => showDetail("control", c),
          },
        ],
        T(
          "La atención de Control no tiene archivos adjuntos.",
          "The ticket has no attachments.",
        ),
      );
      const hd = box.querySelector("h3");
      if (hd)
        hd.insertAdjacentHTML(
          "beforeend",
          ` <button type="button" class="lk small" data-gocv style="font-weight:500">· ${T("ver atención", "open ticket")} ›</button>`,
        );
      const g = box.querySelector("[data-gocv]");
      if (g)
        g.onclick = () => {
          closeDrawer();
          setTimeout(() => showDetail("control", c), 250);
        };
    };
  })();
}

export {
  ctrlTallerLogs,
  tallerCtrl,
  sharedFiles,
  installControlArchivosCompartidos,
};
