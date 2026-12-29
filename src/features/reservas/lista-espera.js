import { render } from "../../app/shell.js";
import { motoBy, saveRec, staffName } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  curYM,
  errMsg,
  esc,
  fd,
  fdt,
  fmtN,
  money,
  num,
  plateH,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { resConflictFlow } from "./cruces.js";
import { RES_ACTIVE } from "./modulo.js";
import { motoKey } from "./selector-motos.js";
import { showReservaCard } from "./tarjetas.js";
import { resIssues } from "./validaciones.js";
import { rcPrompt } from "../revcore/datos.js";
import { openForm } from "../../ui/form.js";
import { modal } from "../../ui/modal.js";

/* ===================== RESERVAS · LISTA DE ESPERA ===================== */
const ESP_FLEX = () => [
  ["ref", T("Cualquier moto de la misma referencia", "Any bike of same model")],
  ["solo", T("Solo esta moto", "Only this bike")],
  ["cualq", T("Cualquier moto disponible", "Any available bike")],
];

function espCandidatas(d, sede, flex) {
  const ref = motoBy(d.placa);
  const key = ref ? motoKey(ref) : "";
  const ok = (m) =>
    m.sede === sede &&
    !["Vendida", "Uso personal", "Accidentada", "Dañada"].includes(m.estado);
  if (flex === "solo")
    return S.motos.filter((m) => m.placa === d.placa && ok(m));
  if (flex === "cualq") return S.motos.filter(ok);
  return S.motos.filter(
    (m) => ok(m) && (m.placa === d.placa || (key && motoKey(m) === key)),
  );
}

function espAlternativas(d, sede, rec, flex) {
  return espCandidatas(d, sede, flex || d.esperaFlex || "ref")
    .filter((m) => {
      const iss = resIssues(
        Object.assign({}, d, { placa: m.placa }),
        sede,
        rec,
      );
      return !iss.conf.length && !iss.estado;
    })
    .sort(
      (a, b) => (a.placa === d.placa ? -1 : 0) - (b.placa === d.placa ? -1 : 0),
    );
}

function espEstado(r) {
  const d = r.data;
  const td = today();
  if (d.fDev < td || d.fRec < td) return { k: "venc", libres: [] };
  const libres = espAlternativas(d, r.sede, r);
  return { k: libres.length ? "disp" : "esp", libres };
}

const espWa = (cel, txt) => {
  const n = String(cel || "").replace(/\D/g, "");
  if (!n) return "";
  const num2 = n.length === 10 ? "57" + n : n;
  return `https://wa.me/${num2}?text=${encodeURIComponent(txt)}`;
};

function espLista(el, rs, sede) {
  const W = rs
    .filter(
      (r) => r.data.estado === "Lista de espera" && (!sede || r.sede === sede),
    )
    .map((r) => Object.assign({ r }, espEstado(r)));
  const ord = { disp: 0, esp: 1, venc: 2 };
  W.sort(
    (a, b) =>
      ord[a.k] - ord[b.k] ||
      (b.r.data.esperaPrioridad === "Alta") -
        (a.r.data.esperaPrioridad === "Alta") ||
      String(a.r.data.fRec).localeCompare(String(b.r.data.fRec)),
  );
  const ym = curYM();
  const conv = rs.filter(
    (r) =>
      r.data.esperaConvertida && String(r.data.esperaConvertida).startsWith(ym),
  ).length;
  const can2 = lvl("reservas") >= 2;
  const dias = (iso2) =>
    Math.max(0, Math.round((Date.now() - new Date(iso2).getTime()) / 864e5));
  let h = `<div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("En lista de espera", "On waitlist")}</div><div class="v">${W.filter((x) => x.k !== "venc").length}</div></div><div class="card kpi ${W.some((x) => x.k === "disp") ? "hot" : ""}"><div class="l">${T("Con moto disponible ahora", "With a bike free now")}</div><div class="v" style="color:var(--green)">${W.filter((x) => x.k === "disp").length}</div><div class="s">${T("para contactar ya", "contact now")}</div></div><div class="card kpi"><div class="l">${T("Vencidas (fecha ya pasó)", "Expired")}</div><div class="v">${W.filter((x) => x.k === "venc").length}</div><div class="s">${T("cerrarlas o reprogramar", "close or reschedule")}</div></div><div class="card kpi"><div class="l">${T("Atendidas este mes", "Served this month")}</div><div class="v">${conv}</div><div class="s">${T("convertidas en reserva", "converted to bookings")}</div></div></div>`;
  if (!W.length)
    h += `<div class="card empty"><h3>${T("No hay clientes en lista de espera", "No customers on the waitlist")}</h3><p class="muted">${T("Cuando una moto no esté libre, al guardar la reserva podrás dejar al cliente en lista de espera.", "When a bike is not free you can add the customer here.")}</p></div>`;
  const lbl = {
    disp: ["green", T("Moto disponible", "Bike available")],
    esp: ["amber", T("Esperando disponibilidad", "Waiting")],
    venc: ["red", T("Vencida", "Expired")],
  };
  h += W.map((x) => {
    const d = x.r.data;
    const g = d.esperaGestiones || [];
    const last = g[g.length - 1];
    const msg =
      x.k === "disp"
        ? T(
            `Hola ${d.cliente}, te escribimos de CSF Rentals. ¡Buenas noticias! Se liberó una moto ${(motoBy(x.libres[0].placa) || {}).marca || ""} ${(motoBy(x.libres[0].placa) || {}).modelo || ""} para tus fechas (${fd(d.fRec)} al ${fd(d.fDev)}). ¿Confirmamos tu reserva?`,
            `Hi ${d.cliente}, a bike is now available for your dates. Shall we confirm?`,
          )
        : T(
            `Hola ${d.cliente}, te escribimos de CSF Rentals sobre tu solicitud en lista de espera para el ${fd(d.fRec)}. Seguimos pendientes de la disponibilidad.`,
            `Hi ${d.cliente}, about your waitlist request.`,
          );
    const wa = espWa(d.cel, msg);
    return `<div class="card pad" style="margin-bottom:10px;border-left:5px solid ${{ disp: "#147645", esp: "#955b00", venc: "#d3121b" }[x.k]}"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-start"><div style="flex:1;min-width:240px"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><b style="font-size:15px">${esc(d.cliente)}</b><span class="pill ${lbl[x.k][0]}">${lbl[x.k][1]}</span>${d.esperaPrioridad === "Alta" ? `<span class="pill red">${T("Prioridad alta", "High priority")}</span>` : ""}<span class="small muted">· ${T("en espera hace", "waiting for")} ${dias(d.esperaDesde || x.r.created_at)} ${T("día(s)", "day(s)")}</span></div>
      <div class="small" style="margin-top:4px">${fd(d.fRec)} ${esc(d.hRec || "")} → ${fd(d.fDev)} ${esc(d.hDev || "")} · ${fmtN(d.dias || 0)} ${T("días", "days")} · ${T("quiere", "wants")} ${plateH(d.placa)} ${esc(d.modelo || "")} · <span class="muted">${esc((ESP_FLEX().find((f) => f[0] === (d.esperaFlex || "ref")) || [])[1] || "")}</span></div>
      <div class="small muted" style="margin-top:2px">${esc(d.cel || "")}${d.correo ? " · " + esc(d.correo) : ""}${d.esperaNota ? " · " + esc(d.esperaNota) : ""}</div>
      ${
        x.k === "disp"
          ? `<div class="small" style="margin-top:6px"><b style="color:var(--green)">${T("Libres para sus fechas", "Free for their dates")}:</b> ${x.libres
              .slice(0, 8)
              .map(
                (m) =>
                  `${plateH(m.placa)} <span class="muted">${esc(m.modelo || "")}</span>`,
              )
              .join(" · ")}</div>`
          : ""
      }
      ${last ? `<div class="small" style="margin-top:6px">${T("Último contacto", "Last contact")}: <b>${esc(last.res)}</b> · ${fdt(last.at)} · ${esc(staffName(last.por))}${last.nota ? " — " + esc(last.nota) : ""}${g.length > 1 ? ` <span class="muted">(${g.length} ${T("contactos", "contacts")})</span>` : ""}</div>` : `<div class="small muted" style="margin-top:6px">${T("Aún no se ha contactado al cliente.", "Not contacted yet.")}</div>`}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">${can2 && x.k === "disp" ? `<button class="btn sm pri" data-wasig="${x.r.id}">${ic("check", 14)} ${T("Asignar moto y confirmar", "Assign & confirm")}</button>` : ""}${wa ? `<a class="btn sm" href="${wa}" target="_blank" rel="noopener" data-wwa="${x.r.id}">WhatsApp</a>` : ""}${can2 ? `<button class="btn sm" data-wcon="${x.r.id}">${T("Registrar contacto", "Log contact")}</button><button class="btn sm" data-wed="${x.r.id}">${ic("edit", 13)}</button><button class="btn sm ghost" data-wdes="${x.r.id}">${x.k === "venc" ? T("Cerrar", "Close") : T("Descartar", "Discard")}</button>` : ""}</div></div></div>`;
  }).join("");
  el.innerHTML = h;
  el.onclick = async (e) => {
    const id = (
      e.target.closest("[data-wasig],[data-wcon],[data-wed],[data-wdes]") || {}
    ).dataset;
    if (!id) return;
    const rid = id.wasig || id.wcon || id.wed || id.wdes;
    const r = (S.cache.reservas || []).find((x) => x.id === rid);
    if (!r) return;
    const d = r.data;
    if (id.wed) return openForm("reservas", r);
    if (id.wcon) {
      const x = await rcPrompt(
        T("Registrar contacto · ", "Log contact · ") + d.cliente,
        [
          {
            k: "res",
            l: T("Resultado", "Result"),
            t: "sel",
            o: [
              T("Contactado: sigue interesado", "Contacted: still interested"),
              T("No contesta", "No answer"),
              T("Pidió otras fechas", "Asked other dates"),
              T("Ya no lo necesita", "No longer needed"),
              T("Mensaje enviado", "Message sent"),
            ],
            v: T("Contactado: sigue interesado", "Contacted: still interested"),
          },
          { k: "nota", l: T("Nota", "Note") },
        ],
        T("Guardar", "Save"),
      );
      if (!x) return;
      await saveRec(
        "reservas",
        r,
        Object.assign({}, d, {
          esperaGestiones: (d.esperaGestiones || []).concat({
            res: x.res,
            nota: x.nota,
            at: new Date().toISOString(),
            por: S.me.email,
          }),
        }),
        r.sede,
        r.ref,
      );
      toast(T("Contacto registrado", "Contact logged"));
      return render();
    }
    if (id.wdes) {
      const x = await rcPrompt(
        T("Cerrar solicitud · ", "Close request · ") + d.cliente,
        [
          {
            k: "m",
            l: T("Motivo", "Reason"),
            t: "sel",
            o: [
              T("El cliente ya no lo necesita", "No longer needed"),
              T("No hubo disponibilidad", "No availability"),
              T("No se pudo contactar", "Could not contact"),
              T("Reservó en otra fecha", "Booked other dates"),
              T("Otro", "Other"),
            ],
            v: T("No hubo disponibilidad", "No availability"),
          },
          { k: "n", l: T("Nota", "Note") },
        ],
        T("Cerrar solicitud", "Close"),
      );
      if (!x) return;
      await saveRec(
        "reservas",
        r,
        Object.assign({}, d, {
          estado: "Cancelada",
          motivoCancel:
            T("Lista de espera: ", "Waitlist: ") +
            x.m +
            (x.n ? " · " + x.n : ""),
          esperaCerrada: new Date().toISOString(),
        }),
        r.sede,
        r.ref,
      );
      toast(T("Solicitud cerrada", "Closed"));
      return render();
    }
    if (id.wasig) {
      const libres = espAlternativas(d, r.sede, r);
      if (!libres.length)
        return toast(
          T("Ya no hay motos libres para esas fechas", "No bikes free anymore"),
          1,
        );
      const mm = modal(
        T("Asignar moto y confirmar reserva", "Assign bike & confirm"),
        `<p style="margin-top:0"><b>${esc(d.cliente)}</b> · ${fd(d.fRec)} → ${fd(d.fDev)}</p><div style="display:grid;gap:6px">${libres.map((m, i) => `<label class="kc" style="display:flex;gap:10px;align-items:center;cursor:pointer"><input type="radio" name="wm" value="${m.placa}" ${i === 0 ? "checked" : ""}> ${plateH(m.placa)} <b>${esc((m.marca || "") + " " + (m.modelo || ""))}</b> ${m.placa === d.placa ? `<span class="pill green">${T("la que pidió", "requested")}</span>` : ""} <span class="small muted" style="margin-left:auto">${num(m.diaria_ref || m.diaria) ? money(m.diaria_ref || m.diaria) + "/" + T("día", "day") : ""}</span></label>`).join("")}</div>`,
        {
          size: "sm",
          foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Confirmar reserva", "Confirm booking")}</button>`,
        },
      );
      $("[data-ok]", mm).onclick = unaVez(async () => {
        const pl = (mm.querySelector("input[name=wm]:checked") || {}).value;
        const m = motoBy(pl);
        const nd = Object.assign({}, d, {
          placa: pl,
          modelo: m ? (m.marca + " " + m.modelo).trim() : d.modelo,
          estado: "Confirmada",
          esperaConvertida: new Date().toISOString(),
          esperaAsignadaPor: S.me.email,
        });
        if (pl !== d.placa) {
          const t2 = num(m && (m.diaria_ref || m.diaria));
          if (t2) {
            nd.tarifaBase = t2;
            if (!num(d.tarifa) || num(d.tarifa) === num(d.tarifaBase))
              nd.tarifa = t2;
          }
          nd.total = Math.round(num(nd.dias) * num(nd.tarifa));
        }
        const iss = resIssues(nd, r.sede, r);
        if (iss.conf.length) {
          mm.remove();
          return toast(
            T(
              "Esa moto acaba de ser ocupada. Revisa de nuevo.",
              "That bike was just taken.",
            ),
            1,
          );
        }
        try {
          const row = await saveRec("reservas", r, nd, r.sede, pl);
          mm.remove();
          toast(
            T(
              "Reserva confirmada desde la lista de espera",
              "Booking confirmed from waitlist",
            ),
          );
          render();
          setTimeout(() => showReservaCard(row), 300);
        } catch (err) {
          toast(errMsg(err), 1);
        }
      });
      return;
    }
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installReservasListaEspera() {
  (function () {
    const M = MODS.reservas;
    const i = M.fields.findIndex((f) => f.k === "estado");
    M.fields.splice(
      i + 1,
      0,
      {
        k: "esperaFlex",
        l: [
          "Si la moto no está libre, el cliente acepta",
          "If not free, customer accepts",
        ],
        t: "sel",
        opts: () => ESP_FLEX(),
        def: "ref",
        w: 3,
        show: (d) => d.estado === "Lista de espera",
      },
      {
        k: "esperaPrioridad",
        l: ["Prioridad", "Priority"],
        t: "sel",
        opts: () => [
          ["Normal", T("Normal", "Normal")],
          [
            "Alta",
            T("Alta (cliente frecuente / VIP)", "High (frequent / VIP)"),
          ],
        ],
        def: "Normal",
        w: 1,
        show: (d) => d.estado === "Lista de espera",
      },
      {
        k: "esperaNota",
        l: ["Nota de la lista de espera", "Waitlist note"],
        w: 2,
        show: (d) => d.estado === "Lista de espera",
      },
    );
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      if (
        RES_ACTIVE(d) &&
        (!rec ||
          rec.data.placa !== d.placa ||
          rec.data.fRec !== d.fRec ||
          rec.data.fDev !== d.fDev ||
          !RES_ACTIVE(rec.data))
      ) {
        const ok = await resConflictFlow(d, rec, ctx);
        if (!ok) return false;
      }
      if (
        d.estado === "Lista de espera" &&
        (!rec || rec.data.estado !== "Lista de espera")
      ) {
        d.esperaDesde = new Date().toISOString();
        d.esperaPor = S.me.email;
      }
      const r = ob ? await ob(d, rec, ctx) : d;
      if (r) delete r._confOk;
      return r;
    };
  })();
}

export {
  ESP_FLEX,
  espCandidatas,
  espAlternativas,
  espEstado,
  espWa,
  espLista,
  installReservasListaEspera,
};
