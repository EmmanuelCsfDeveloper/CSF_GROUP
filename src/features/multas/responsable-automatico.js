import { load } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { $, esc, fd, plateN, toast, today } from "../../core/utils.js";
import { cliFind } from "../clientes/modulo.js";
import { motoRentals } from "../motos/alquileres.js";

/* ---- Infracciones: responsable automático según alquileres/contratos ---- */
function rmResponsable(placa, fecha) {
  const P = plateN(placa || "");
  if (!P || !fecha) return null;
  const L = motoRentals(P).filter(
    (x) => x.estado !== "Confirmada" || x.f1 <= today(),
  );
  const x = L.find((r) => r.f1 <= fecha && r.f2 >= fecha);
  if (!x) return null;
  let o = {
    cliente: x.cliente,
    doc: x.doc || "",
    cel: "",
    correo: "",
    contrato: "",
    fuente: "",
    f1: x.f1,
    f2: x.f2,
  };
  if (x.src === "res") {
    const r = (S.cache.reservas || []).find((z) => z.id === x.id);
    if (r) {
      o.cel = r.data.cel || "";
      o.correo = r.data.correo || "";
      o.doc = o.doc || r.data.doc || "";
      o.fuente =
        T("Reserva", "Booking") + (r.data.codigo ? " " + r.data.codigo : "");
    }
  }
  if (x.contratoId) {
    const c = (S.cache.contratos || []).find((z) => z.id === x.contratoId);
    if (c) {
      const d = c.data;
      Object.assign(o, {
        cliente: d.cliente || o.cliente,
        doc: d.doc || o.doc,
        cel: d.cel || o.cel,
        correo: d.correo || o.correo,
        contrato: d.numero,
        fuente: T("Contrato", "Contract") + " " + d.numero,
      });
    }
  }
  if (!o.contrato) {
    const ing =
      (S.cache.ingresos || []).find(
        (i) => i.id === x.ingresoId || (x.src === "ing" && i.id === x.id),
      ) ||
      (S.cache.ingresos || []).find(
        (i) => i.data.ocupacionId === x.id || i.data.reservaId === x.id,
      );
    if (ing) {
      o.contrato = ing.data.idVenta || "";
      o.doc = o.doc || ing.data.doc || "";
      if (!o.fuente)
        o.fuente =
          T("Venta", "Sale") + (ing.data.idVenta ? " " + ing.data.idVenta : "");
    }
  }
  if (!o.cel || !o.correo) {
    const cl = cliFind(o.cliente, o.doc, "");
    if (cl) {
      o.cel = o.cel || cl.data.cel || "";
      o.correo = o.correo || cl.data.correo || "";
      o.doc = o.doc || cl.data.doc || "";
    }
  }
  if (!o.fuente) o.fuente = T("Ocupación de la moto", "Bike occupancy");
  return o;
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMultasResponsableAutomatico() {
  (function () {
    const M = MODS.multas;
    const op = M.prepare;
    M.prepare = async () => {
      if (op) await op();
      await Promise.all([
        load("reservas").catch(() => []),
        load("ingresos").catch(() => []),
        load("clientes").catch(() => []),
        lvl("contratos") >= 1 ? load("contratos").catch(() => []) : null,
      ]);
    };
    const oc = M.onChange;
    M.onChange = (d, form, ctx) => {
      if (oc) oc(d, form, ctx);
      const w = $('[data-wrap="cliente"]', form);
      if (!w) return;
      let box = $("[data-resp]", form);
      if (!box) {
        box = document.createElement("div");
        box.className = "f w6";
        box.dataset.resp = 1;
        w.parentNode.insertBefore(box, w);
      }
      const o = rmResponsable(d.placa, d.fMulta);
      if (!o) {
        box.innerHTML =
          d.placa && d.fMulta
            ? `<div class="notice" style="margin:0">${ic("info")}<div>${T("No hay un alquiler registrado de", "No rental found for")} <b>${esc(plateN(d.placa))}</b> ${T("el", "on")} ${fd(d.fMulta)}. ${T("Escribe el responsable manualmente.", "Enter the responsible person manually.")}</div></div>`
            : "";
        return;
      }
      const set = (k, v) => {
        const i = $(`[data-k="${k}"]`, form);
        if (i && v && !String(i.value || "").trim()) {
          i.value = v;
          i.style.background = "#fff8e1";
        }
      };
      if (!form.dataset.respAuto) {
        form.dataset.respAuto = 1;
        set("cliente", o.cliente);
        set("doc", o.doc);
        set("cel", o.cel);
        set("correo", o.correo);
        set("contrato", o.contrato);
      }
      box.innerHTML = `<div class="notice blue" style="margin:0">${ic("info")}<div><b>${T("Responsable en esa fecha", "Responsible on that date")}:</b> ${esc(o.cliente)}${o.doc ? " · " + esc(o.doc) : ""}${o.cel ? " · " + esc(o.cel) : ""} <span class="small muted">(${esc(o.fuente)} · ${fd(o.f1)} → ${fd(o.f2)})</span> <button type="button" class="btn sm" data-useresp>${T("Usar estos datos", "Use these details")}</button></div></div>`;
      $("[data-useresp]", box).onclick = () => {
        for (const [k, v] of [
          ["cliente", o.cliente],
          ["doc", o.doc],
          ["cel", o.cel],
          ["correo", o.correo],
          ["contrato", o.contrato],
        ]) {
          const i = $(`[data-k="${k}"]`, form);
          if (i && v) {
            i.value = v;
            i.style.background = "#fff8e1";
          }
        }
        toast(T("Datos del responsable cargados", "Responsible loaded"));
      };
      if (!form.dataset.respW) {
        form.dataset.respW = 1;
        form.addEventListener(
          "change",
          (e) => {
            if (
              e.target.dataset &&
              ["placa", "fMulta"].includes(e.target.dataset.k)
            )
              delete form.dataset.respAuto;
          },
          true,
        );
      }
    };
  })();
}

export { rmResponsable, installMultasResponsableAutomatico };
