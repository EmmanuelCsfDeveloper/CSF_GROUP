import { load, staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { $, $$, addD, esc, fd, today } from "../../core/utils.js";
import { CTRL_COL } from "../../domain/estados.js";
import { statusPill } from "../../domain/pagos.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { modal } from "../../ui/modal.js";

/* ===== Control de motos / Taller interno: aviso de registros duplicados ===== */
function dupAsk(title, html, sameLbl, diffLbl) {
  return new Promise((res) => {
    const m = modal(title, html, {
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><span style="flex:1"></span><button class="btn" data-same>${sameLbl}</button><button class="btn pri" data-diff>${diffLbl}</button>`,
    });
    let done = false;
    const fin = (v) => {
      if (done) return;
      done = true;
      m.remove();
      res(v);
    };
    $("[data-same]", m).onclick = () => fin("same");
    $("[data-diff]", m).onclick = () => fin("diff");
    $$("[data-x]", m).forEach((b) =>
      b.addEventListener("click", () => fin(null)),
    );
    new MutationObserver((_, o) => {
      if (!m.isConnected) {
        o.disconnect();
        fin(null);
      }
    }).observe(document.body, { childList: true });
  });
}

const ctrlOpen = (placa, exceptId) =>
  (S.cache.control || []).filter(
    (r) =>
      r.id !== exceptId &&
      r.data.placa === placa &&
      r.data.estado !== "Culminada",
  );

const tallerRecent = (placa, days, exceptId) =>
  (S.cache.taller || [])
    .filter(
      (r) =>
        r.id !== exceptId &&
        r.data.placa === placa &&
        r.data.fecha >= addD(today(), -(days || 10)),
    )
    .sort((a, b) => String(b.data.fecha).localeCompare(String(a.data.fecha)));

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installControlDuplicados() {
  (function () {
    const C = MODS.control;
    const cp = C.prepare;
    C.prepare = async () => {
      if (cp) await cp();
      await load("control");
      if (lvl("taller") >= 1) await load("taller");
    };
    const cb = C.beforeSave;
    C.beforeSave = async (d, rec, ctx) => {
      const dupOk = d._dupOk;
      delete d._dupOk;
      if ((!rec || rec.data.placa !== d.placa) && !dupOk) {
        await load("control", true);
        if (lvl("taller") >= 1) await load("taller", true);
        const op = ctrlOpen(d.placa, rec && rec.id),
          tl = tallerRecent(d.placa, 10);
        if (op.length || tl.length) {
          const html = `<div class="notice amber" style="margin-bottom:10px">${ic("alert")}<div>${T("La moto", "Bike")} <b>${esc(d.placa)}</b> ${T("ya tiene registros abiertos o recientes. Revisa antes de crear uno nuevo para no duplicar el servicio.", "already has open or recent records. Check before creating a new one.")}</div></div>
        ${op.length ? `<div class="small b" style="margin:6px 0">${T("En Control de motos (sin culminar)", "Open in Bike control")}</div>${op.map((r) => `<div class="kc">${statusPill(r.data.estado, CTRL_COL)} <b>${esc(tr(r.data.motivo))}</b> · ${fd(r.data.fRegistro)}${r.data.interno === "Sí" ? ` · ${T("taller interno", "internal shop")}` : ""}<div class="small muted">${esc(String(r.data.detalle || "").slice(0, 160))}</div><div class="small muted">${T("Registró", "By")} ${esc(staffName(r.created_by))}</div></div>`).join("")}` : ""}
        ${
          tl.length
            ? `<div class="small b" style="margin:6px 0">${T("En Taller interno (últimos 10 días)", "In internal shop (last 10 days)")}</div>${tl
                .slice(0, 5)
                .map(
                  (r) =>
                    `<div class="kc"><b>${fd(r.data.fecha)}</b> · ${esc(tr(r.data.tipo))}<div class="small muted">${esc(String(r.data.labor || "").slice(0, 160))}</div></div>`,
                )
                .join("")}`
            : ""
        }
        <p style="margin:10px 0 0"><b>${T("¿Es el mismo servicio o uno diferente?", "Same service or a different one?")}</b></p>`;
          const a = await dupAsk(
            T(
              "Esta moto ya está registrada",
              "This bike is already registered",
            ),
            html,
            op.length
              ? T(
                  "Es el mismo · abrir el registro existente",
                  "Same · open existing",
                )
              : T("Es el mismo · no registrar", "Same · do not register"),
            T("Es un servicio diferente · registrar", "Different · register"),
          );
          if (a !== "diff") {
            if (a === "same") {
              const f = [...document.querySelectorAll(".ov")].pop();
              if (f) f.remove();
              if (op.length)
                setTimeout(() => showDetail("control", op[0]), 200);
            }
            return false;
          }
          d.servicioAdicional = true;
          d.obs = [
            d.obs,
            T(
              "Servicio adicional: la moto ya tenía otro registro abierto.",
              "Additional service: bike had another open record.",
            ),
          ]
            .filter(Boolean)
            .join("\n");
        }
      }
      return cb ? cb(d, rec, ctx) : d;
    };
    const Tl = MODS.taller;
    const tp = Tl.prepare;
    Tl.prepare = async () => {
      if (tp) await tp();
      await load("taller");
      if (lvl("control") >= 1) await load("control");
    };
    const tb = Tl.beforeSave;
    Tl.beforeSave = async (d, rec, ctx) => {
      const dupOk = d._dupOk;
      delete d._dupOk;
      if (!rec && !dupOk) {
        await load("taller", true);
        const same = (S.cache.taller || []).filter(
          (r) => r.data.placa === d.placa && r.data.fecha === d.fecha,
        );
        if (same.length) {
          const html = `<div class="notice amber" style="margin-bottom:10px">${ic("alert")}<div>${T("Ya hay", "There is already")} ${same.length} ${T("servicio(s) registrado(s) hoy para", "service(s) logged today for")} <b>${esc(d.placa)}</b>.</div></div>${same.map((r) => `<div class="kc"><b>${esc(r.data.hIni || "")}${r.data.hFin ? "–" + esc(r.data.hFin) : ""}</b> · ${esc(tr(r.data.tipo))} · ${esc(staffName(r.created_by))}<div class="small muted">${esc(String(r.data.labor || "").slice(0, 160))}</div></div>`).join("")}<p style="margin:10px 0 0"><b>${T("¿Es el mismo servicio (para completarlo) o uno diferente?", "Same service or different?")}</b></p>`;
          const a = await dupAsk(
            T("Servicio ya registrado hoy", "Service already logged today"),
            html,
            T(
              "Es el mismo · abrir para completarlo",
              "Same · open to complete",
            ),
            T("Es otro servicio · registrar", "Different · register"),
          );
          if (a !== "diff") {
            if (a === "same") {
              const f = [...document.querySelectorAll(".ov")].pop();
              if (f) f.remove();
              setTimeout(() => openForm("taller", same[same.length - 1]), 200);
            }
            return false;
          }
        }
        if (!d.controlId && lvl("control") >= 1) {
          const op = ctrlOpen(d.placa).filter(
            (r) => r.data.interno === "Sí" || r.data.estado === "En taller",
          );
          if (op.length === 1) d.controlId = op[0].id;
        }
      }
      return tb ? tb(d, rec, ctx) : d;
    };
  })();
}

export { dupAsk, ctrlOpen, tallerRecent, installControlDuplicados };
