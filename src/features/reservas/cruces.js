import { motoBy, saveRec, staffName } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  addD,
  debounce,
  errMsg,
  esc,
  fd,
  fdt,
  norm,
  plateH,
  toast,
  today,
} from "../../core/utils.js";
import { cliDoc } from "../clientes/modulo.js";
import { espAlternativas, espWa } from "./lista-espera.js";
import { resEstLbl } from "./modulo.js";
import { resIssues } from "./validaciones.js";
import { showDetail } from "../../ui/detail.js";
import { modal } from "../../ui/modal.js";

/* ===================== RESERVAS · cruces, reasignación de motos y novedades ===================== */
async function resConflictFlow(d, rec, ctx) {
  const sede = ctx.sede;
  const chk = resIssues(d, sede, rec);
  if (!chk.conf.length) return true;
  const cs = chk.conf;
  const sameCli = (c) => {
    const a = cliDoc(c.data.doc),
      b = cliDoc(d.doc);
    return (
      (a.length >= 5 && a === b) ||
      (norm(c.data.cliente || "").trim() &&
        norm(c.data.cliente || "").trim() === norm(d.cliente || "").trim())
    );
  };
  const dup = cs.filter(sameCli);
  if (dup.length) {
    const c = dup[0];
    await new Promise((rs) => {
      const m = modal(
        T(
          "Esta moto ya está reservada para el mismo cliente",
          "Already booked for this customer",
        ),
        `<div class="notice red">${ic("alert")}<div><b>${esc(d.placa)}</b> ${T("ya está reservada para", "is already booked for")} <b>${esc(c.data.cliente)}</b> ${T("del", "from")} ${fd(c.data.fRec)} ${esc(c.data.hRec || "")} ${T("al", "to")} ${fd(c.data.fDev)} ${esc(c.data.hDev || "")}${c.data.codigo ? " (" + esc(c.data.codigo) + ")" : ""} · ${esc(resEstLbl(c.data.estado))}.</div></div><p>${T("No crees una segunda reserva para la misma persona: eso deja dos motos ocupadas. Si necesitas cambiar fechas, horas o datos, edita la reserva existente.", "Do not create a second booking for the same person; edit the existing one instead.")}</p>`,
        {
          size: "sm",
          foot: `<button class="btn" data-x>${T("Cerrar", "Close")}</button><button class="btn pri" data-op>${T("Abrir la reserva existente", "Open existing booking")}</button>`,
        },
      );
      m.querySelector("[data-op]").onclick = () => {
        m.remove();
        document.querySelectorAll(".ov").forEach((o) => o.remove());
        showDetail("reservas", c);
        rs();
      };
      new MutationObserver((_, o) => {
        if (!m.isConnected) {
          o.disconnect();
          rs();
        }
      }).observe(document.body, { childList: true });
    });
    return false;
  }
  const pagada = (c) =>
    !!c.data.ingresoId ||
    (S.cache.ingresos || []).some(
      (i) =>
        i.data.reservaId === c.id &&
        i.data.concepto === "Alquiler" &&
        i.data.fSalida &&
        i.data.fSalida <= today(),
    );
  const movable = (c) =>
    c.data.estado === "Confirmada" && !c.data.contratoId && !pagada(c);
  const altsFor = (c) => {
    const base = Object.assign({}, c.data);
    const same = espAlternativas(base, c.sede || sede, c, "ref").filter(
      (m) => m.placa !== d.placa,
    );
    const any = espAlternativas(base, c.sede || sede, c, "cualq").filter(
      (m) => m.placa !== d.placa && !same.some((x) => x.placa === m.placa),
    );
    return { same, any };
  };
  const A = cs.map((c) => ({
    c,
    mv: movable(c),
    alt: movable(c) ? altsFor(c) : { same: [], any: [] },
  }));
  const canMove = A.every(
    (x) => x.mv && (x.alt.same.length || x.alt.any.length),
  );
  const freeNew = espAlternativas(Object.assign({}, d), sede, rec, "ref")
    .filter((m) => m.placa !== d.placa)
    .slice(0, 8);
  const asesorOf = (c) => c.data.asesor || c.created_by;
  const h = `<div class="notice red" style="margin-bottom:10px">${ic("alert")}<div><b>${esc(d.placa)}</b> ${T("ya está agendada para otro cliente en esas fechas. No se puede asignar la misma moto a dos personas en el mismo período.", "is already booked for another customer on those dates.")}</div></div>
   ${A.map((x) => {
     const c = x.c.data;
     return `<div class="kc" style="margin-bottom:8px"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><div><b>${esc(c.cliente)}</b> ${c.cel ? `<span class="small muted">${esc(c.cel)}</span>` : ""}<div class="small">${fd(c.fRec)} ${esc(c.hRec || "")} → ${fd(c.fDev)} ${esc(c.hDev || "")} · ${esc(resEstLbl(c.estado))}${c.codigo ? " · " + esc(c.codigo) : ""}</div><div class="small muted">${T("Asesor", "Advisor")}: ${esc(staffName(asesorOf(x.c)))}</div></div>${x.mv ? "" : `<span class="pill red">${c.estado === "Entregada" ? T("La moto está con el cliente", "Bike is with the customer") : c.contratoId ? T("Tiene contrato: no se puede mover", "Has a contract") : T("Ya salió con alquiler pagado: no se puede mover", "Already out on a paid rental")}</span>`}</div>
     ${x.mv ? `<div style="margin-top:8px"><label class="small b">${T("Nueva moto para", "New bike for")} ${esc(c.cliente)}:</label><select data-alt="${x.c.id}" style="width:100%;margin-top:4px">${x.alt.same.length ? `<optgroup label="${T("Misma referencia (recomendado)", "Same model (recommended)")}">${x.alt.same.map((m) => `<option value="${m.placa}">${m.placa} — ${esc((m.marca || "") + " " + (m.modelo || ""))}</option>`).join("")}</optgroup>` : ""}${x.alt.any.length ? `<optgroup label="${T("Otras motos libres en sus fechas", "Other free bikes")}">${x.alt.any.map((m) => `<option value="${m.placa}">${m.placa} — ${esc((m.marca || "") + " " + (m.modelo || ""))}</option>`).join("")}</optgroup>` : ""}${!x.alt.same.length && !x.alt.any.length ? `<option value="">${T("No hay motos libres en sus fechas", "No free bikes")}</option>` : ""}</select></div>` : ""}</div>`;
   }).join("")}
   <p style="margin:10px 0 6px"><b>${T("¿Qué quieres hacer?", "What do you want to do?")}</b></p>
   ${canMove ? `<label class="kc" style="display:flex;gap:10px;cursor:pointer;margin:6px 0"><input type="radio" name="rc" value="move" checked><div><b>${T("Reasignar al cliente anterior a la moto elegida y dejar", "Reassign the previous customer and keep")} ${esc(d.placa)} ${T("para", "for")} ${esc(d.cliente || T("este cliente", "this customer"))}</b><div class="small muted">${T("Se cambia su reserva, se registra en Novedades y se notifica a su asesor.", "Their booking is changed, logged and the advisor notified.")}</div></div></label>` : ""}
   <label class="kc" style="display:flex;gap:10px;cursor:pointer;margin:6px 0"><input type="radio" name="rc" value="other" ${canMove ? "" : "checked"}><div><b>${T("Elegir otra moto para", "Pick another bike for")} ${esc(d.cliente || T("este cliente", "this customer"))}</b>${freeNew.length ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${freeNew.map((m) => `<button type="button" class="btn sm" data-pick="${m.placa}">${m.placa} · ${esc(m.modelo || "")}</button>`).join("")}</div>` : `<div class="small muted">${T("No hay motos de la misma referencia libres en esas fechas.", "No same-model bikes free.")}</div>`}</div></label>
   <label class="kc" style="display:flex;gap:10px;cursor:pointer;margin:6px 0"><input type="radio" name="rc" value="wait"><div><b>${T("Dejar a este cliente en lista de espera", "Add this customer to the waitlist")}</b><div class="small muted">${T("El sistema avisará cuando haya una moto libre.", "The system will alert when a bike frees up.")}</div></div></label>
   ${isSuper() ? `<label class="kc" style="display:flex;gap:10px;cursor:pointer;margin:6px 0;border-color:#f3c0c0"><input type="radio" name="rc" value="force"><div><b class="r">${T("Guardar con cruce (solo super administrador)", "Save with overlap (super admin only)")}</b><div class="small muted">${T("Quedarán dos reservas sobre la misma moto. Queda registrado en Novedades.", "Two bookings on the same bike.")}</div></div></label>` : ""}
   <label class="chk" style="margin-top:8px" data-ack><input type="checkbox" data-ackc> ${T("Entiendo que debo informar al cliente afectado sobre el cambio de moto.", "I will inform the affected customer.")}</label>`;
  const res = await new Promise((rs) => {
    const m = modal(
      T("Moto ya agendada para otro cliente", "Bike already booked"),
      h,
      {
        foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-go>${T("Continuar", "Continue")}</button>`,
      },
    );
    let done = false;
    const fin = (v) => {
      if (done) return;
      done = true;
      m.remove();
      rs(v);
    };
    const sync = () => {
      const v = (m.querySelector("input[name=rc]:checked") || {}).value;
      m.querySelector("[data-ack]").style.display = v === "move" ? "" : "none";
    };
    m.addEventListener("change", sync);
    sync();
    m.addEventListener("click", (e) => {
      const p = e.target.closest("[data-pick]");
      if (p) fin({ v: "pick", placa: p.dataset.pick });
    });
    m.querySelector("[data-go]").onclick = () => {
      const v = (m.querySelector("input[name=rc]:checked") || {}).value;
      if (!v) return;
      if (v === "move") {
        if (!m.querySelector("[data-ackc]").checked)
          return toast(
            T(
              "Confirma que informarás al cliente afectado",
              "Confirm you will inform the customer",
            ),
            1,
          );
        const sel = {};
        for (const s of m.querySelectorAll("[data-alt]")) {
          if (!s.value)
            return toast(
              T(
                "Elige la nueva moto para cada cliente",
                "Pick a bike for each customer",
              ),
              1,
            );
          sel[s.dataset.alt] = s.value;
        }
        if (new Set(Object.values(sel)).size < Object.values(sel).length)
          return toast(
            T(
              "No asignes la misma moto a dos clientes",
              "Do not assign the same bike twice",
            ),
            1,
          );
        return fin({ v, sel });
      }
      fin({ v });
    };
    new MutationObserver((_, o) => {
      if (!m.isConnected) {
        o.disconnect();
        fin(null);
      }
    }).observe(document.body, { childList: true });
  });
  if (!res) return false;
  if (res.v === "pick") {
    const f = document.querySelector('.ov [data-k="placa"]');
    if (f) {
      f.value = res.placa;
      const ci = f.closest(".cb") && f.closest(".cb").querySelector(".cb-in");
      if (ci) ci.value = res.placa;
      f.dispatchEvent(new Event("change", { bubbles: true }));
    }
    toast(
      T(
        `Moto cambiada a ${res.placa}. Revisa y guarda de nuevo.`,
        `Bike changed to ${res.placa}. Save again.`,
      ),
    );
    return false;
  }
  if (res.v === "other") {
    toast(
      T(
        "Elige otra moto en el formulario y guarda de nuevo.",
        "Pick another bike and save again.",
      ),
    );
    return false;
  }
  if (res.v === "wait") {
    d.estado = "Lista de espera";
    d.esperaFlex = d.esperaFlex || "ref";
    return true;
  }
  const now = new Date().toISOString(),
    me = S.me.email;
  if (res.v === "force") {
    d._confOk = true;
    d._cambios = (d._cambios || []).concat({
      at: now,
      por: me,
      tipo: T("Cruce autorizado", "Overlap authorized"),
      detalle: T(
        `Se guardó sobre la reserva de ${cs.map((c) => c.data.cliente).join(", ")}`,
        `Saved over booking`,
      ),
    });
    return true;
  }
  // reasignar
  for (const x of A) {
    const c = x.c;
    const np = res.sel[c.id];
    const mo = motoBy(np);
    const cd = c.data;
    const camb = {
      at: now,
      por: me,
      tipo: T("Cambio de moto", "Bike change"),
      de: cd.placa,
      a: np,
      detalle: T(
        `Su moto ${cd.placa} se asignó a ${d.cliente || "otro cliente"} (${fd(d.fRec)} → ${fd(d.fDev)}). Nueva moto: ${np}.`,
        `Bike reassigned`,
      ),
    };
    try {
      await saveRec(
        "reservas",
        c,
        Object.assign({}, cd, {
          placa: np,
          modelo: mo
            ? ((mo.marca || "") + " " + (mo.modelo || "")).trim()
            : cd.modelo,
          cambios: (cd.cambios || []).concat(camb),
        }),
        c.sede,
        np,
      );
      const adv = asesorOf(c);
      if (adv && adv !== me && lvl("tareas") >= 1) {
        await saveRec(
          "tareas",
          null,
          {
            titulo: T(
              `Cambio de moto en tu reserva: ${cd.cliente}`,
              "Bike change on your booking",
            ),
            fecha: today(),
            tipo: "Tarea",
            assignee: adv,
            assignees: [adv],
            requiereConf: "Sí",
            desc: T(
              `${staffName(me)} reasignó la reserva de ${cd.cliente} (${fd(cd.fRec)} → ${fd(cd.fDev)}) de la moto ${cd.placa} a la moto ${np}, porque ${cd.placa} se asignó a ${d.cliente || "otro cliente"}. Por favor informa al cliente.${cd.cel ? " Celular: " + cd.cel : ""}`,
              "Bike changed",
            ),
            reservaId: c.id,
            prioridad: "Alta",
          },
          null,
          null,
        ).catch(() => {});
      }
      toast(
        T(`Reserva de ${cd.cliente} reasignada a ${np}`, `Reassigned to ${np}`),
      );
    } catch (err) {
      toast(errMsg(err), 1);
      return false;
    }
  }
  d._cambios = (d._cambios || []).concat({
    at: now,
    por: me,
    tipo: T("Moto tomada de otra reserva", "Bike taken from another booking"),
    a: d.placa,
    detalle: A.map((x) =>
      T(`${x.c.data.cliente} pasó de ${d.placa} a ${res.sel[x.c.id]}`, "moved"),
    ).join(" · "),
  });
  d._avisar = A.map((x) => ({
    cliente: x.c.data.cliente,
    cel: x.c.data.cel,
    de: d.placa,
    a: res.sel[x.c.id],
    fRec: x.c.data.fRec,
    fDev: x.c.data.fDev,
  }));
  d._confOk = true;
  return true;
}

function resNovedades(el, rs) {
  const st = S.params.rnov || (S.params.rnov = { u: "", q: "", d: 30 });
  const desde = addD(today(), -st.d);
  const L = [];
  for (const r of rs)
    for (const c of r.data.cambios || [])
      if (String(c.at).slice(0, 10) >= desde) L.push({ r, c });
  L.sort((a, b) => String(b.c.at).localeCompare(String(a.c.at)));
  const users = [...new Set(L.map((x) => x.c.por))];
  const q = norm(st.q);
  const rows = L.filter(
    (x) =>
      (!st.u || x.c.por === st.u) &&
      (!q ||
        norm(
          [
            x.r.data.cliente,
            x.r.data.placa,
            x.c.de,
            x.c.a,
            x.c.detalle,
            x.c.tipo,
          ].join(" "),
        ).includes(q)),
  );
  el.innerHTML = `<div class="toolbar"><div class="search">${ic("search")}<input data-nq placeholder="${T("Cliente, placa, cambio…", "Search…")}" value="${esc(st.q)}"></div><select data-nu><option value="">${T("Todos los usuarios", "All users")}</option>${users.map((u) => `<option value="${esc(u)}" ${st.u === u ? "selected" : ""}>${esc(staffName(u))}</option>`).join("")}</select><select data-nd>${[
    [7, T("Últimos 7 días", "Last 7 days")],
    [30, T("Últimos 30 días", "Last 30 days")],
    [90, T("Últimos 90 días", "Last 90 days")],
    [3650, T("Todo", "All")],
  ]
    .map(
      ([v, l]) =>
        `<option value="${v}" ${+st.d === v ? "selected" : ""}>${l}</option>`,
    )
    .join(
      "",
    )}</select><div class="sp"></div><span class="small muted">${rows.length} ${T("novedades", "changes")}</span></div>
   ${rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha y hora", "When")}</th><th>${T("Usuario", "User")}</th><th>${T("Reserva", "Booking")}</th><th>${T("Novedad", "Change")}</th><th></th></tr></thead><tbody>${rows.map((x) => `<tr data-nr="${x.r.id}"><td class="nw small">${fdt(x.c.at)}</td><td class="small"><b>${esc(staffName(x.c.por))}</b></td><td><b>${esc(x.r.data.cliente)}</b><div class="small muted">${plateH(x.r.data.placa)} ${fd(x.r.data.fRec)} → ${fd(x.r.data.fDev)}</div></td><td><span class="pill ${/moto/i.test(x.c.tipo) ? "blue" : /Cruce/.test(x.c.tipo) ? "red" : ""}">${esc(x.c.tipo)}</span>${x.c.de || x.c.a ? ` <span class="small">${x.c.de ? esc(x.c.de) : ""}${x.c.de && x.c.a ? " → " : ""}${x.c.a ? "<b>" + esc(x.c.a) + "</b>" : ""}</span>` : ""}${x.c.detalle ? `<div class="small muted">${esc(x.c.detalle)}</div>` : ""}</td><td><button class="btn sm">${T("Ver reserva", "Open")} ›</button></td></tr>`).join("")}</tbody></table></div>` : `<div class="card empty"><h3>${T("Sin novedades en este período", "No changes")}</h3><p class="muted">${T("Aquí aparecen los cambios de moto, fechas, cliente o estado de las reservas, con el usuario que los hizo.", "Booking changes appear here.")}</p></div>`}`;
  const qi = $("[data-nq]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    resNovedades(el, rs);
    const n = $("[data-nq]", el);
    n.focus();
    n.setSelectionRange(n.value.length, n.value.length);
  }, 300);
  el.onchange = (e) => {
    if (e.target.matches("[data-nu]")) {
      st.u = e.target.value;
      resNovedades(el, rs);
    }
    if (e.target.matches("[data-nd]")) {
      st.d = +e.target.value;
      resNovedades(el, rs);
    }
  };
  el.onclick = (e) => {
    const tr = e.target.closest("tr[data-nr]");
    if (tr)
      showDetail(
        "reservas",
        rs.find((x) => x.id === tr.dataset.nr),
      );
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installReservasCruces() {
  (function () {
    const M = MODS.reservas;
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      const r = ob ? await ob(d, rec, ctx) : d;
      if (!r) return r;
      const now = new Date().toISOString(),
        me = S.me.email;
      const ch = (r._cambios || []).slice();
      delete r._cambios;
      if (rec) {
        const o = rec.data;
        if (o.placa !== r.placa && !ch.some((c) => c.a === r.placa))
          ch.push({
            at: now,
            por: me,
            tipo: T("Cambio de moto", "Bike change"),
            de: o.placa,
            a: r.placa,
          });
        if (
          o.fRec !== r.fRec ||
          o.fDev !== r.fDev ||
          o.hRec !== r.hRec ||
          o.hDev !== r.hDev
        )
          ch.push({
            at: now,
            por: me,
            tipo: T("Cambio de fechas", "Date change"),
            detalle: `${fd(o.fRec)} ${o.hRec || ""} → ${fd(o.fDev)} ${o.hDev || ""}  ⟶  ${fd(r.fRec)} ${r.hRec || ""} → ${fd(r.fDev)} ${r.hDev || ""}`,
          });
        if (norm(o.cliente || "") !== norm(r.cliente || ""))
          ch.push({
            at: now,
            por: me,
            tipo: T("Cambio de cliente", "Customer change"),
            detalle: `${o.cliente} → ${r.cliente}`,
          });
        if (o.estado !== r.estado)
          ch.push({
            at: now,
            por: me,
            tipo: T("Cambio de estado", "Status change"),
            detalle: `${resEstLbl(o.estado)} → ${resEstLbl(r.estado)}`,
          });
      }
      if (ch.length)
        r.cambios = ((rec && rec.data.cambios) || r.cambios || []).concat(ch);
      return r;
    };
    const oa = M.afterSave;
    M.afterSave = async (row, prev, d) => {
      const av = row.data._avisar;
      if (av) {
        const x = Object.assign({}, row.data);
        delete x._avisar;
        delete x._confOk;
        await saveRec("reservas", row, x, row.sede, row.ref).catch(() => {});
      }
      if (oa) await oa(row, prev, d);
      if (av && av.length) {
        const L = av.filter((a) => a.cel);
        if (L.length)
          setTimeout(() => {
            const m = modal(
              T(
                "Avisar a los clientes reasignados",
                "Notify reassigned customers",
              ),
              `<p class="muted" style="margin-top:0">${T("Envía el aviso del cambio de moto a cada cliente:", "Send the bike change notice:")}</p>${L.map((a) => `<div class="kc" style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span><b>${esc(a.cliente)}</b> · ${esc(a.de)} → <b>${esc(a.a)}</b></span><a class="btn sm pri" target="_blank" rel="noopener" href="${espWa(a.cel, T(`Hola ${String(a.cliente).split(" ")[0]}, te escribimos de CSF Rentals. Para tu reserva del ${fd(a.fRec)} al ${fd(a.fDev)} te asignamos la moto ${a.a} (antes ${a.de}). Las fechas y condiciones se mantienen. ¡Gracias por tu comprensión!`, "Bike change"))}">WhatsApp</a></div>`).join("")}`,
              { size: "sm" },
            );
          }, 700);
      }
    };
    const od = M.detail;
    M.detail = async (rec, el, d, top) => {
      if (od) await od(rec, el, d, top);
      const L = (d.cambios || []).slice().reverse();
      if (!L.length) return;
      const box = document.createElement("div");
      box.className = "sec";
      box.innerHTML = `<h3>${T("Historial de cambios", "Change history")}</h3>${L.map((c) => `<div style="padding:6px 0;border-bottom:1px solid #f0f0f0"><div><b>${esc(c.tipo)}</b>${c.de || c.a ? ` · ${c.de ? plateH(c.de) : ""}${c.de && c.a ? " → " : ""}${c.a ? plateH(c.a) : ""}` : ""}</div>${c.detalle ? `<div class="small">${esc(c.detalle)}</div>` : ""}<div class="small muted">${fdt(c.at)} · ${esc(staffName(c.por))}</div></div>`).join("")}`;
      el.appendChild(box);
    };
  })();
}

export { resConflictFlow, resNovedades, installReservasCruces };
