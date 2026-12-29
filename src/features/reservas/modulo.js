import { load, loadMotos, motoBy } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  diffD,
  esc,
  fd,
  fmtN,
  mIn,
  money,
  num,
  plateH,
  plateN,
  sedeN,
  toast,
  uid,
} from "../../core/utils.js";
import { statusPill } from "../../domain/pagos.js";
import { showReservaCard } from "./tarjetas.js";
import { resCheck, resIssues } from "./validaciones.js";
import { openForm } from "../../ui/form.js";
import { closeDrawer, confirmBox } from "../../ui/modal.js";

/* ================= RESERVAS ================= */
const RES_ACTIVE = (d) => !["Cancelada", "Lista de espera"].includes(d.estado);

const RES_COL = {
  Confirmada: "blue",
  Entregada: "green",
  Finalizada: "",
  Cancelada: "red",
  "Lista de espera": "amber",
};

const RES_BG = {
  Confirmada: "#2463ce",
  Entregada: "#147645",
  Finalizada: "#9e9e9e",
  "Lista de espera": "#955b00",
};

const resEstLbl = (e) =>
  e === "Entregada"
    ? T("Entregada · con el cliente", "Delivered · with customer")
    : e === "Confirmada"
      ? T("Confirmada · por entregar", "Confirmed · to deliver")
      : tr(e);

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installReservasModulo() {
  MODS.reservas = {
    one: ["Reserva", "Booking"],
    needMotos: true,
    needStaff: true,
    formSize: "lg",
    ref: (d) => d.placa,
    statusKey: "estado",
    sort: "fRec",
    fields: [
      {
        sec: ["Cliente", "Customer"],
        k: "cliente",
        l: ["Nombre completo", "Full name"],
        req: 1,
        w: 3,
      },
      {
        k: "doc",
        l: ["Cédula / pasaporte", "ID / passport"],
        req: 1,
        w: 1,
      },
      {
        k: "cel",
        l: ["Celular / WhatsApp", "Phone / WhatsApp"],
        t: "tel",
        req: 1,
        w: 2,
      },
      { k: "correo", l: ["Correo", "Email"], t: "email", w: 2 },
      { k: "pais", l: ["Nacionalidad", "Nationality"], w: 2 },
      {
        k: "canal",
        l: ["Canal", "Channel"],
        t: "sel",
        opts: [
          "WhatsApp",
          "Web",
          "Presencial",
          "Referido",
          "Redes sociales",
          "Otro",
        ],
        w: 2,
      },
      {
        sec: ["Alquiler", "Rental"],
        k: "fRec",
        l: ["Fecha de recogida", "Pickup date"],
        t: "date",
        req: 1,
        w: 1,
      },
      {
        k: "hRec",
        l: ["Hora de recogida", "Pickup time"],
        t: "time",
        req: 1,
        w: 1,
      },
      {
        k: "fDev",
        l: ["Fecha de devolución", "Return date"],
        t: "date",
        req: 1,
        w: 1,
      },
      {
        k: "hDev",
        l: ["Hora de devolución", "Return time"],
        t: "time",
        w: 1,
      },
      {
        k: "placa",
        l: ["Placa", "Plate"],
        t: "placa",
        req: 1,
        w: 1,
        bySede: 1,
      },
      { k: "modelo", l: ["Moto", "Motorcycle"], w: 1, ro: 1 },
      {
        k: "dias",
        l: ["Días cobrados", "Days charged"],
        t: "num",
        req: 1,
        w: 1,
        hint: ["Admite 1.5", "Allows 1.5"],
      },
      {
        k: "tarifa",
        l: ["Tarifa por día", "Daily rate"],
        t: "money",
        w: 1,
      },
      {
        k: "total",
        l: ["Total alquiler", "Rental total"],
        t: "calc",
        calc: (d) => Math.round(num(d.dias) * num(d.tarifa)),
        fmt: money,
        w: 2,
      },
      {
        k: "deposito",
        l: ["Depósito / garantía", "Deposit"],
        t: "money",
        w: 2,
      },
      {
        k: "estado",
        l: ["Estado", "Status"],
        t: "sel",
        opts: [
          "Confirmada",
          "Entregada",
          "Finalizada",
          "Cancelada",
          "Lista de espera",
        ],
        def: "Confirmada",
        req: 1,
        w: 2,
      },
      { k: "contrato", l: ["N.º contrato", "Contract no."], w: 2 },
      {
        k: "kmRetorno",
        l: ["Kilometraje de regreso", "Return mileage"],
        t: "num",
        w: 2,
        show: (d) => d.estado === "Finalizada",
        hint: [
          "Con el que regresó la moto. Actualiza su hoja de vida",
          "Updates the bike record",
        ],
      },
      {
        k: "asesor",
        l: ["Asesor que registra", "Booked by"],
        t: "staff",
        def: () => S.me.email,
        w: 2,
      },
      { k: "obs", l: ["Observaciones", "Notes"], t: "textarea", w: 3 },
      {
        k: "novedades",
        l: ["Novedades del sistema", "System notices"],
        t: "textarea",
        w: 3,
        ro: 1,
        hint: [
          "Pico y placa y cruces se anotan solos",
          "Plate restrictions and overlaps are noted automatically",
        ],
      },
    ],
    onChange: (d, form, ctx) => {
      const m = motoBy(d.placa);
      const el = $('[data-k="modelo"]', form);
      if (el) el.value = m ? (m.marca + " " + m.modelo).trim() : "";
      const de = $('[data-k="dias"]', form);
      if (de && !de.dataset.bound) {
        de.dataset.bound = 1;
        if (ctx.rec) de.dataset.touched = 1;
        de.addEventListener("input", () => (de.dataset.touched = 1));
      }
      if (d.fRec && d.fDev && de && !de.dataset.touched) {
        de.value = Math.max(1, diffD(d.fRec, d.fDev));
      }
      const tf = $('[data-k="tarifa"]', form);
      if (
        m &&
        tf &&
        tf.dataset.tp !== m.placa &&
        (!tf.value || tf.value === tf.dataset.autoval)
      ) {
        tf.dataset.tp = m.placa;
        const full = (S.cache.motos || []).find(
          (x) => x.data.placa === m.placa,
        );
        const dia =
          num(m.diaria_ref) || num(m.diaria) || num(full && full.data.diaria);
        if (dia) {
          tf.value = mIn(dia);
          tf.dataset.autoval = tf.value;
          tf.style.background = "#fff8e1";
          setTimeout(
            () => form.dispatchEvent(new Event("input", { bubbles: true })),
            0,
          );
        }
      }
      if (tf) {
        const base = m ? num(m.diaria_ref) || num(m.diaria) : 0;
        let hn = tf.parentNode.querySelector("[data-thint]");
        if (!hn) {
          hn = document.createElement("div");
          hn.className = "hint";
          hn.dataset.thint = 1;
          tf.parentNode.appendChild(hn);
        }
        tf.dataset.base = base || "";
        const cur = num(tf.value);
        hn.innerHTML = !m
          ? ""
          : base
            ? cur && cur !== base
              ? `<span style="color:#b26b00">${T("Modificada", "Changed")} · ${T("perfil", "profile")}: ${money(base)}</span>`
              : `${T("Tarifa del perfil de la moto", "Bike profile rate")}: ${money(base)}`
            : `<span class="r">${T("Esta moto no tiene tarifa diaria en su perfil", "No daily rate in bike profile")}</span>`;
      }
      resCheck(d, ctx, form);
    },
    prepare: async () => {
      await load("reservas");
      if (lvl("motos") >= 1) await load("motos");
    },
    beforeSave: async (d, rec, { sede }) => {
      const m = motoBy(d.placa);
      d.modelo = m ? (m.marca + " " + m.modelo).trim() : d.modelo;
      if (d.fDev < d.fRec) {
        toast(
          T(
            "La devolución no puede ser antes de la recogida",
            "Return cannot be before pickup",
          ),
          1,
        );
        return false;
      }
      if (
        d.estado === "Finalizada" &&
        (!rec || rec.data.estado !== "Finalizada") &&
        !num(d.kmRetorno)
      ) {
        toast(
          T(
            "Para finalizar la reserva escribe el kilometraje con el que regresó la moto",
            "Enter the return mileage to finish the booking",
          ),
          1,
        );
        return false;
      }
      if (
        d.estado === "Finalizada" &&
        num(d.kmRetorno) &&
        (!rec || num(rec.data.kmRetorno) !== num(d.kmRetorno))
      ) {
        const mo = (S.cache.motos || []).find(
          (x) => plateN(x.data.placa) === plateN(d.placa),
        );
        const cur = mo ? num(mo.data.km) : 0;
        if (
          cur &&
          num(d.kmRetorno) < cur &&
          mo.data.kmRef !== (rec && rec.id) &&
          !(await confirmBox(
            T(
              `El kilometraje de regreso (<b>${fmtN(num(d.kmRetorno))}</b>) es menor que el último registrado de la moto (<b>${fmtN(cur)}</b>). Quedará anotado en su historial pero no reemplazará el actual. ¿Continuar?`,
              "Lower than current km. Continue?",
            ),
          ))
        )
          return false;
        if (!rec || rec.data.estado !== "Finalizada") {
          d.recibidaAt = d.recibidaAt || new Date().toISOString();
          d.recibidaPor = d.recibidaPor || S.me.email;
        }
      }
      const chk = resIssues(d, sede, rec);
      const notes = [];
      if (chk.pyp.length)
        notes.push(
          `⚠ ${T("Pico y placa", "Plate restriction")} (${sedeN(sede)}): ${chk.pyp.map(fd).join(", ")}`,
        );
      if (chk.conf.length)
        notes.push(
          `⚠ ${T("Cruce con reserva", "Overlaps booking")}: ${chk.conf.map((c) => `${c.data.cliente} ${fd(c.data.fRec)}–${fd(c.data.fDev)}`).join("; ")}`,
        );
      if (chk.estado)
        notes.push(
          `⚠ ${T("Estado de la moto", "Bike status")}: ${tr(chk.estado)}`,
        );
      if (chk.conf.length && RES_ACTIVE(d) && !d._confOk) {
        if (
          !(await confirmBox(
            `<b>${T("Esta moto ya está reservada o rentada en esas fechas:", "This bike is already booked or rented on those dates:")}</b><br>${chk.conf.map((c) => `• ${esc(c.data.cliente)} — ${fd(c.data.fRec)} → ${fd(c.data.fDev)} (${esc(tr(c.data.estado))})`).join("<br>")}<br><br>${T("¿Guardar de todas formas?", "Save anyway?")}`,
          ))
        )
          return false;
      }
      if (chk.pyp.length && !rec)
        toast(
          T(
            "Atención: la moto tiene pico y placa el ",
            "Heads up: plate restriction on ",
          ) + chk.pyp.map(fd).join(", "),
          1,
        );
      d.novedades = notes.join("\n");
      d.codigo = d.codigo || "R" + uid();
      delete d._confOk;
      return d;
    },
    afterSave: async (row, prev) => {
      if (!prev && RES_ACTIVE(row.data)) showReservaCard(row);
      if (
        num(row.data.kmRetorno) &&
        (!prev || num(prev.data.kmRetorno) !== num(row.data.kmRetorno))
      )
        loadMotos(true);
    },
    cols: [
      {
        k: "fRec",
        l: ["Recogida", "Pickup"],
        f: (r, d) =>
          `<span class="nw">${fd(d.fRec)}</span><div class="small muted">${esc(d.hRec || "")}</div>`,
        sv: (r) => r.data.fRec + (r.data.hRec || ""),
      },
      {
        k: "fDev",
        l: ["Devolución", "Return"],
        f: (r, d) =>
          `<span class="nw">${fd(d.fDev)}</span><div class="small muted">${esc(d.hDev || "")}</div>`,
      },
      {
        k: "cliente",
        l: ["Cliente", "Customer"],
        f: (r, d) =>
          `<b>${esc(d.cliente)}</b><div class="small muted">${esc(d.cel || "")}</div>`,
      },
      {
        k: "placa",
        l: ["Moto", "Bike"],
        f: (r, d) =>
          `${plateH(d.placa)}<div class="small muted">${esc(d.modelo || "")}</div>`,
      },
      { k: "dias", l: ["Días", "Days"], num: 1 },
      { k: "total", l: ["Total", "Total"], t: "money", sum: 1 },
      {
        k: "estado",
        l: ["Estado", "Status"],
        f: (r, d) =>
          statusPill(d.estado, RES_COL) +
          (d.novedades ? ` <span title="${esc(d.novedades)}">⚠</span>` : ""),
      },
      { k: "asesor", l: ["Asesor", "Advisor"], t: "staff" },
    ],
    head: (r, d) =>
      `<div class="mhero" style="margin-bottom:12px">${plateH(d.placa)} <b>${esc(d.modelo || "")}</b> ${statusPill(d.estado, RES_COL)} <span class="pill">${esc(d.codigo || "")}</span></div>${d.novedades ? `<div class="notice red" style="white-space:pre-line">${ic("alert")}<div>${esc(d.novedades)}</div></div>` : ""}`,
    detail: async (rec, el) => {
      el.innerHTML = `<div class="sec" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn dark" data-card>${ic("ticket", 16)} ${T("Ver confirmación para el cliente", "Show customer confirmation")}</button>${lvl("depositos") >= 2 ? `<button class="btn" data-dep>${ic("hand", 16)} ${T("Registrar depósito", "Record deposit")}</button>` : ""}</div>`;
      $("[data-card]", el).onclick = () => showReservaCard(rec);
      const dp = $("[data-dep]", el);
      if (dp)
        dp.onclick = () => {
          closeDrawer();
          const d = rec.data;
          openForm("depositos", null, {
            sede: rec.sede,
            preset: {
              cliente: d.cliente,
              doc: d.doc,
              cel: d.cel,
              correo: d.correo,
              valor: d.deposito,
              placa: d.placa,
              moto: d.modelo,
              contrato: d.contrato,
              fRenta: d.fRec,
              fEstDev: d.fDev,
              reservaId: rec.id,
            },
          });
        };
    },
  };
}

export { RES_ACTIVE, RES_COL, RES_BG, resEstLbl, installReservasModulo };
