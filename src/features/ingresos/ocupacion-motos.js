import { load, saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  addD,
  diffD,
  errMsg,
  esc,
  fd,
  fmtN,
  norm,
  num,
  plateN,
  toast,
  today,
} from "../../core/utils.js";
import { cliDoc } from "../clientes/modulo.js";
import { resEstLbl } from "../reservas/modulo.js";
import { resIssues } from "../reservas/validaciones.js";
import { confirmBox, modal } from "../../ui/modal.js";

/* ===================== VENTAS E INGRESOS → OCUPACIÓN DE MOTOS (alquiler sin reserva) ===================== */
const ingAlq = (d) => d.concepto === "Alquiler" && d.sinOcup !== "Sí";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosOcupacionMotos() {
  (function () {
    const M = MODS.ingresos;
    const i = M.fields.findIndex((f) => f.k === "cantidad");
    M.fields.splice(
      i + 1,
      0,
      {
        sec: ["Ocupación de la moto", "Bike occupancy"],
        k: "sinOcup",
        l: ["¿Este pago ocupa la moto?", "Does this payment occupy the bike?"],
        t: "sel",
        opts: () => [
          [
            "No",
            T(
              "Sí: es un alquiler (la moto sale con el cliente)",
              "Yes: it is a rental (bike goes out)",
            ),
          ],
          [
            "Sí",
            T(
              "No: es abono, saldo o ajuste de un alquiler ya registrado",
              "No: payment/balance of an existing rental",
            ),
          ],
        ],
        def: "No",
        w: 6,
        show: (d) => d.concepto === "Alquiler",
        hint: [
          "La moto queda ocupada en Reservas con estas fechas, igual que una reserva entregada.",
          "The bike shows as occupied in Bookings for these dates.",
        ],
      },
      {
        k: "fSalida",
        l: ["Día de salida", "Pickup date"],
        t: "date",
        def: today,
        w: 2,
        show: ingAlq,
      },
      {
        k: "hSalida",
        l: ["Hora de salida", "Pickup time"],
        t: "time",
        w: 1,
        show: ingAlq,
      },
      {
        k: "fRetorno",
        l: ["Día de retorno", "Return date"],
        t: "date",
        w: 2,
        show: ingAlq,
        hint: [
          "Solo define la ocupación de la moto; no cambia los días cobrados",
          "Only sets bike occupancy",
        ],
      },
      {
        k: "hRetorno",
        l: ["Hora de retorno", "Return time"],
        t: "time",
        w: 1,
        show: ingAlq,
      },
    );
    const cq = M.fields.find((f) => f.k === "cantidad");
    if (cq) {
      cq.l = ["Cantidad / días cobrados", "Qty / days charged"];
      cq.hint = [
        "Libre: puede ser diferente a los días de alquiler (promociones, cortesías…)",
        "Free: may differ from rental days (promos…)",
      ];
    }
    const pf = M.fields.find((f) => f.k === "placa");
    const oc = M.onChange;
    M.onChange = (d, form, ctx) => {
      if (oc) oc(d, form, ctx);
      if (!form.dataset.ocw) {
        form.dataset.ocw = 1;
        form.addEventListener("input", (e) => {
          const k = e.target.dataset && e.target.dataset.k;
          if (["fSalida", "fRetorno", "cantidad"].includes(k))
            form.dataset.lastoc = k;
        });
        form.addEventListener("change", (e) => {
          const k = e.target.dataset && e.target.dataset.k;
          if (["fSalida", "fRetorno", "cantidad"].includes(k))
            form.dataset.lastoc = k;
        });
      }
      const box0 = $("[data-ocinfo]", form);
      if (!ingAlq(d)) {
        if (box0) box0.remove();
        return;
      }
      let box = box0;
      if (!box) {
        box = document.createElement("div");
        box.className = "f w6";
        box.dataset.ocinfo = 1;
        const w = $('[data-wrap="hRetorno"]', form);
        if (w) w.after(box);
      }
      const pl = plateN(d.placa || "");
      if (!pl || !d.fSalida || !d.fRetorno) {
        box.innerHTML = `<div class="notice blue" style="margin:0">${ic("info")}<div>${T("Elige la moto (placa), el día de salida y el de retorno: la moto quedará ocupada en Reservas para esas fechas.", "Pick the bike and dates; it will be marked as occupied in Bookings.")}</div></div>`;
        return;
      }
      const own = new Set(
        [d.ocupacionId, d.reservaId, d.extiendeId].filter(Boolean),
      );
      const sede =
        (ctx && ctx.sede) || ($("[data-sede]", form) || {}).value || "MED";
      const iss = resIssues(
        {
          placa: pl,
          fRec: d.fSalida,
          fDev: d.fRetorno,
          hRec: d.hSalida,
          hDev: d.hRetorno,
        },
        sede,
        null,
      );
      const conf = iss.conf.filter((c) => !own.has(c.id));
      box.innerHTML = conf.length
        ? `<div class="notice amber" style="margin:0">${ic("alert")}<div><b>${esc(pl)}</b> ${T("ya tiene ocupación en esas fechas", "is already occupied on those dates")}:<br>${conf.map((c) => `• ${esc(c.data.cliente)} — ${fd(c.data.fRec)} → ${fd(c.data.fDev)} (${esc(resEstLbl(c.data.estado))}${c.data.walkin ? " · " + T("alquiler directo", "direct rental") : ""})`).join("<br>")}<br><span class="small">${T("Al guardar te preguntaremos si es la misma reserva, una extensión o un alquiler nuevo.", "On save you can link it, extend it or register a new rental.")}</span></div></div>`
        : `<div class="notice" style="margin:0;background:#e9f7ef;border-color:#bfe5cf">${ic("check")}<div><b>${esc(pl)}</b> ${T("está libre", "is free")} ${T("del", "from")} ${fd(d.fSalida)} ${T("al", "to")} ${fd(d.fRetorno)} (${fmtN(Math.max(1, diffD(d.fSalida, d.fRetorno)))} ${T("días de alquiler", "rental days")}${num(d.cantidad) && num(d.cantidad) !== Math.max(1, diffD(d.fSalida, d.fRetorno)) ? ` · ${fmtN(d.cantidad)} ${T("días cobrados", "days charged")}` : ""}). ${T("Al guardar quedará ocupada en Reservas.", "On save it will be marked occupied.")}${iss.pyp.length ? ` <span class="r">⚠ ${T("Pico y placa", "Plate restriction")}: ${iss.pyp.map(fd).join(", ")}</span>` : ""}</div></div>`;
    };
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      if (ingAlq(d)) {
        d.placa = plateN(d.placa || "");
        if (!rec || rec.data.concepto !== "Alquiler") {
          if (!d.placa) {
            toast(
              T(
                "Para un alquiler indica la moto (placa) que sale con el cliente",
                "Enter the rented bike plate",
              ),
              1,
            );
            return false;
          }
          if (!d.fSalida || !d.fRetorno) {
            toast(
              T(
                "Indica el día de salida y el día de retorno",
                "Enter pickup and return dates",
              ),
              1,
            );
            return false;
          }
        }
        if (d.fSalida && d.fRetorno && d.fRetorno < d.fSalida) {
          toast(
            T(
              "El día de retorno no puede ser antes de la salida",
              "Return before pickup",
            ),
            1,
          );
          return false;
        }
        const changed =
          !rec ||
          rec.data.placa !== d.placa ||
          rec.data.fSalida !== d.fSalida ||
          rec.data.fRetorno !== d.fRetorno ||
          rec.data.concepto !== "Alquiler" ||
          rec.data.sinOcup !== d.sinOcup;
        if (
          d.placa &&
          d.fSalida &&
          d.fRetorno &&
          changed &&
          !d.reservaId &&
          !d.extiendeId
        ) {
          await load("reservas", true);
          const own = new Set([d.ocupacionId].filter(Boolean));
          const conf = resIssues(
            { placa: d.placa, fRec: d.fSalida, fDev: d.fRetorno },
            ctx.sede,
            null,
          ).conf.filter((c) => !own.has(c.id));
          if (conf.length) {
            const c = conf.sort((a, b) =>
              String(a.data.fRec).localeCompare(String(b.data.fRec)),
            )[0];
            const cd = c.data;
            const canExt =
              cd.estado === "Entregada" &&
              cd.fDev >= addD(d.fSalida, -1) &&
              cd.fRec < d.fSalida;
            const cs = conf.slice(0, 4);
            const isSame = (x) =>
              norm(x.data.cliente || "") === norm(d.cliente || "") ||
              (cliDoc(x.data.doc).length >= 5 &&
                cliDoc(x.data.doc) === cliDoc(d.doc));
            const defI = Math.max(0, cs.findIndex(isSame));
            const anySame = cs.some(isSame);
            const opt = (v, ttl, sub, chk) =>
              `<label class="kc" style="display:flex;gap:10px;align-items:flex-start;cursor:pointer;margin:6px 0"><input type="radio" name="occ" value="${v}" ${chk ? "checked" : ""} style="margin-top:3px"><div><b>${ttl}</b>${sub ? `<div class="small muted">${sub}</div>` : ""}</div></label>`;
            const a = await new Promise((res) => {
              const m = modal(
                T(
                  "Esta moto ya tiene ocupación en esas fechas",
                  "Bike already occupied",
                ),
                `<div class="notice amber" style="margin-bottom:10px">${ic("alert")}<div>${cs.map((x) => `<div><b>${esc(d.placa)}</b> · ${esc(x.data.cliente)} — ${fd(x.data.fRec)} ${esc(x.data.hRec || "")} → ${fd(x.data.fDev)} ${esc(x.data.hDev || "")} (${esc(resEstLbl(x.data.estado))}${x.data.walkin ? " · " + T("alquiler directo", "direct rental") : ""})</div>`).join("")}</div></div>
            <p style="margin:0 0 4px"><b>${T("¿A quién corresponde este ingreso?", "Who is this income for?")}</b></p>
            ${cs.map((x, k) => opt("link:" + k, T(`Es ${esc(x.data.cliente)}: el pago de su ${x.data.estado === "Confirmada" ? "reserva" : "alquiler"}`, `It is ${esc(x.data.cliente)}`), x.data.estado === "Confirmada" ? T('Se vincula a la reserva y pasa a "Entregada · con el cliente". No se crea otra ocupación.', "Links to the booking.") : T("Se vincula a ese alquiler; no se crea otra ocupación.", "Links to that rental."), anySame ? k === defI : k === 0 && x.data.estado === "Confirmada")).join("")}
            ${canExt ? opt("ext", T(`Es una extensión del alquiler de ${esc(cd.cliente)}`, "Extension"), T(`Se corre el retorno hasta el ${fd(d.fRetorno)}.`, `Moves return to ${fd(d.fRetorno)}`), false) : ""}
            ${opt("other", T(`Es otra persona: la moto se entrega a ${esc(d.cliente || T("este cliente", "this customer"))}`, "Different person"), T("Se registra como un alquiler nuevo y la moto queda ocupada para esta persona.", "Registers a new rental."), !anySame && !cs.some((x) => x.data.estado === "Confirmada"))}
            <div data-oth style="display:none;margin:4px 0 0 28px;padding:10px 12px;border-left:3px solid #e08a00;background:#fffaf0;border-radius:6px">${cs.map((x, k) => `<div style="margin:4px 0 8px"><div class="small b" style="margin-bottom:4px">${x.data.estado === "Confirmada" ? T(`¿Qué hacemos con la reserva de ${esc(x.data.cliente)}?`, "Booking?") : T(`¿Qué pasa con el alquiler de ${esc(x.data.cliente)}?`, "Rental?")}</div><select data-oact="${k}" style="width:100%">${x.data.estado === "Confirmada" ? `<option value="espera">${T("Pasarla a lista de espera (el sistema avisará cuando haya otra moto libre)", "Move to waitlist")}</option><option value="cancel">${T("Cancelarla (el cliente no vino o desistió)", "Cancel it")}</option>` : `<option value="fin">${T("La moto ya regresó: finalizar ese alquiler hoy", "Bike returned: finish today")}</option>`}<option value="keep">${T("Dejarla como está (quedará un cruce de fechas)", "Keep (overlap)")}</option></select></div>`).join("")}</div>`,
                {
                  size: "sm",
                  foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-goocc>${T("Continuar y guardar", "Continue & save")}</button>`,
                },
              );
              let done = false;
              const fin = (v) => {
                if (done) return;
                done = true;
                m.remove();
                res(v);
              };
              const sync = () => {
                const v = (m.querySelector("input[name=occ]:checked") || {})
                  .value;
                m.querySelector("[data-oth]").style.display =
                  v === "other" ? "block" : "none";
              };
              m.addEventListener("change", sync);
              sync();
              m.querySelector("[data-goocc]").onclick = () => {
                const v = (m.querySelector("input[name=occ]:checked") || {})
                  .value;
                if (!v)
                  return toast(T("Elige una opción", "Choose an option"), 1);
                fin({
                  v,
                  acts: [...m.querySelectorAll("[data-oact]")].map(
                    (s) => s.value,
                  ),
                });
              };
              new MutationObserver((_, o) => {
                if (!m.isConnected) {
                  o.disconnect();
                  fin(null);
                }
              }).observe(document.body, { childList: true });
            });
            if (!a) return false;
            if (a.v.startsWith("link:")) d.reservaId = cs[+a.v.slice(5)].id;
            else if (a.v === "ext") d.extiendeId = c.id;
            else if (a.v === "other") {
              for (let k = 0; k < cs.length; k++) {
                const act = a.acts[k],
                  x = cs[k],
                  xd = x.data;
                if (!act || act === "keep") continue;
                try {
                  const ch =
                    act === "espera"
                      ? {
                          estado: "Lista de espera",
                          esperaFlex: "ref",
                          esperaDesde: new Date().toISOString(),
                          esperaPor: S.me.email,
                          esperaNota: T(
                            "Su moto se entregó a otro cliente",
                            "Bike given to another customer",
                          ),
                        }
                      : act === "cancel"
                        ? {
                            estado: "Cancelada",
                            motivoCancel: T(
                              "Moto entregada a otro cliente desde Ventas e ingresos",
                              "Bike given to another customer",
                            ),
                          }
                        : {
                            estado: "Finalizada",
                            fDev: today() < xd.fRec ? xd.fRec : today(),
                            recibidaAt: new Date().toISOString(),
                            recibidaPor: S.me.email,
                          };
                  await saveRec(
                    "reservas",
                    x,
                    Object.assign({}, xd, ch),
                    x.sede,
                    x.ref,
                  );
                  toast(
                    act === "espera"
                      ? T(
                          `La reserva de ${xd.cliente} pasó a lista de espera`,
                          "Moved to waitlist",
                        )
                      : act === "cancel"
                        ? T(`Reserva de ${xd.cliente} cancelada`, "Cancelled")
                        : T(`Alquiler de ${xd.cliente} finalizado`, "Finished"),
                  );
                } catch (err) {
                  toast(errMsg(err), 1);
                }
              }
            }
          } else {
            const prev = (S.cache.reservas || []).filter(
              (r) =>
                r.data.placa === d.placa &&
                r.data.estado === "Entregada" &&
                r.id !== d.ocupacionId &&
                r.data.fDev >= addD(d.fSalida, -1) &&
                r.data.fDev <= d.fSalida &&
                (norm(r.data.cliente || "") === norm(d.cliente || "") ||
                  (cliDoc(r.data.doc).length >= 5 &&
                    cliDoc(r.data.doc) === cliDoc(d.doc))),
            )[0];
            if (prev) {
              const ok = await confirmBox(
                T(
                  `<b>${esc(d.placa)}</b> está alquilada a <b>${esc(prev.data.cliente)}</b> hasta el ${fd(prev.data.fDev)}.<br><br>¿Este pago es una <b>extensión</b> de ese alquiler? (Se correrá la fecha de retorno hasta el ${fd(d.fRetorno)}.)<br><span class="small muted">Si eliges Cancelar, se registrará como un alquiler nuevo.</span>`,
                  `Is this an extension of the current rental?`,
                ),
              );
              if (ok) d.extiendeId = prev.id;
            }
          }
        }
      }
      if (d.concepto !== "Alquiler" || d.sinOcup === "Sí") {
        delete d.fSalida;
        delete d.fRetorno;
        delete d.hSalida;
        delete d.hRetorno;
      }
      return ob ? ob(d, rec, ctx) : d;
    };
    const oa = M.afterSave;
    M.afterSave = async (row, prev, d) => {
      if (oa) await oa(row, prev, d);
      const x = row.data;
      if (ingAlq(x) && x.fSalida && x.fRetorno) {
        if (S.cache.reservas) load("reservas", true);
        toast(
          x.extiendeId
            ? T(
                `Alquiler extendido: ${x.placa} hasta el ${fd(x.fRetorno)}`,
                `Rental extended to ${fd(x.fRetorno)}`,
              )
            : x.reservaId
              ? T("Ingreso vinculado a la reserva", "Linked to booking")
              : T(
                  `${x.placa} queda ocupada del ${fd(x.fSalida)} al ${fd(x.fRetorno)} en Reservas`,
                  `${x.placa} occupied in Bookings`,
                ),
        );
      }
    };
  })();
}

export { ingAlq, installIngresosOcupacionMotos };
