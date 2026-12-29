import {
  bySede,
  load,
  loadMotos,
  loadStaff,
  motoBy,
  saveRec,
  staffName,
} from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  addD,
  errMsg,
  esc,
  fd,
  fmtN,
  num,
  plateH,
  toast,
  today,
} from "../../core/utils.js";
import { CTRL_COL } from "../../domain/estados.js";
import { statusPill } from "../../domain/pagos.js";
import { talOpenRec } from "./retomar.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { listView } from "../../ui/list.js";
import { confirmBox } from "../../ui/modal.js";

/* ================= TALLER (bitácora) ================= */
async function viewTaller(el) {
  await Promise.all([
    load("taller"),
    loadMotos(),
    loadStaff(),
    lvl("control") >= 1 ? load("control") : null,
  ]);
  const st = S.params.tl || (S.params.tl = { day: today(), mode: "dia" });
  const all = bySede(S.cache.taller || []);
  let h = `<div class="toolbar"><div class="seg"><button data-md="dia" class="${st.mode === "dia" ? "on" : ""}">${T("Bitácora del día", "Daily log")}</button><button data-md="todo" class="${st.mode === "todo" ? "on" : ""}">${T("Historial", "History")}</button></div>`;
  if (st.mode === "dia")
    h += `<button class="btn sm" data-dd="-1">‹</button><input type="date" class="inp" data-day value="${st.day}"><button class="btn sm" data-dd="1">›</button>`;
  h += `<div class="sp"></div>${lvl("taller") >= 2 && st.mode === "dia" ? `<button class="btn pri" data-newt>${ic("plus", 16)} ${T("Registrar servicio", "Log service")}</button>` : ""}</div><div data-tb></div>`;
  el.innerHTML = h;
  const tb = $("[data-tb]", el);
  if (st.mode === "todo") {
    S.params.taller = S.params.taller || {
      q: "",
      month: "",
      sort: "fecha",
      dir: -1,
    };
    listView("taller", tb, {});
  } else {
    const day = all
      .filter(
        (r) =>
          r.data.fecha === st.day ||
          (r.data.avances || []).some((a) => a.fecha === st.day && !a.ini),
      )
      .sort((a, b) => String(a.data.hIni).localeCompare(String(b.data.hIni)));
    const mins = day.reduce((s, r) => {
      const a = r.data.hIni,
        b = r.data.hFin;
      if (!a || !b) return s;
      const [h1, m1] = a.split(":").map(Number),
        [h2, m2] = b.split(":").map(Number);
      return s + Math.max(0, h2 * 60 + m2 - (h1 * 60 + m1));
    }, 0);
    const open = bySede(S.cache.control || []).filter(
      (r) => r.data.interno === "Sí" && r.data.estado !== "Culminada",
    );
    let b = `<div class="grid g3" style="margin-bottom:14px"><div class="card kpi"><div class="l">${T("Motos atendidas", "Bikes serviced")}</div><div class="v">${new Set(day.map((r) => r.data.placa)).size}</div></div><div class="card kpi"><div class="l">${T("Tiempo registrado", "Logged time")}</div><div class="v">${Math.floor(mins / 60)}h ${mins % 60}m</div></div><div class="card kpi"><div class="l">${T("Repuestos usados", "Parts used")}</div><div class="v">${day.reduce((s, r) => s + (r.data.repuestos || []).reduce((a, x) => a + num(x.qty), 0), 0)}</div></div></div>`;
    if (open.length) {
      const logs = (r) =>
        (S.cache.taller || [])
          .filter(
            (t) =>
              t.data.controlId === r.id ||
              (!t.data.controlId &&
                t.data.placa === r.data.placa &&
                t.data.fecha >= (r.data.fRegistro || "")),
          )
          .sort((a, b) =>
            String(b.data.fecha + b.data.hIni).localeCompare(
              String(a.data.fecha + a.data.hIni),
            ),
          );
      const enProc = open.filter((r) => logs(r).length),
        porIni = open.filter((r) => !logs(r).length);
      const cE = lvl("control") >= 2,
        cT = lvl("taller") >= 2;
      const btns = (r, started) =>
        `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-left:auto">${lvl("control") >= 1 ? `<button class="btn sm" data-cv="${r.id}">${T("Ver atención", "View ticket")}</button>` : ""}${cT ? `<button class="btn sm ${started ? "" : "pri"}" data-ct="${r.id}">${started ? T("Registrar avance", "Log progress") : T("Iniciar intervención", "Start work")}</button>` : ""}${cE && started ? `<button class="btn sm dark" data-cul="${r.id}">${T("Culminar", "Complete")}</button>` : ""}</div>`;
      b += `<div class="card pad" style="margin-bottom:14px"><h3 style="margin-bottom:10px">${T("Motos asignadas al taller interno", "Bikes assigned to the internal shop")}</h3>`;
      if (enProc.length)
        b += `<div class="small b" style="margin:4px 0 6px;color:#955b00">● ${T("En intervención", "In progress")} (${enProc.length})</div>${enProc
          .map((r) => {
            const lg = logs(r),
              l0 = lg[0].data;
            return `<div class="kc" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-left:4px solid #955b00">${plateH(r.data.placa)}<div style="min-width:0;flex:1"><div><b>${esc(tr(r.data.motivo))}</b> <span class="small muted">${esc(String(r.data.detalle || "").slice(0, 80))}</span></div><div class="small">${T("Último avance", "Last update")} ${fd(l0.fecha)}${l0.hIni ? " " + esc(l0.hIni) : ""}: ${esc(String(l0.labor || "").slice(0, 70))} ${l0.estadoFinal ? `<span class="pill ${l0.estadoFinal === "Lista" ? "green" : "amber"}">${esc(tr(l0.estadoFinal))}</span>` : ""} · ${lg.length} ${T("registro(s)", "entries")}</div></div>${btns(r, true)}</div>`;
          })
          .join("")}`;
      if (porIni.length)
        b += `<div class="small b" style="margin:12px 0 6px;color:#2463ce">● ${T("Por iniciar", "To start")} (${porIni.length})</div>${porIni.map((r) => `<div class="kc" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-left:4px solid #2463ce">${plateH(r.data.placa)}<div style="min-width:0;flex:1"><b>${esc(tr(r.data.motivo))}</b> <span class="small muted">${esc(String(r.data.detalle || "").slice(0, 90))}</span><div class="small muted">${T("Asignada el", "Assigned")} ${fd(r.data.fRegistro)} · ${statusPill(r.data.estado, CTRL_COL)}</div></div>${btns(r, false)}</div>`).join("")}`;
      b += `</div>`;
    }
    if (!day.length)
      b += `<div class="card empty"><h3>${T("Sin servicios registrados este día", "No services logged this day")}</h3>${lvl("taller") >= 2 ? T("Registra cada moto atendida con su horario, labor y repuestos. Todo pasa solo a la hoja de vida de la moto.", "Log each bike with time, work and parts. Everything flows into the bike service record.") : ""}</div>`;
    else {
      b += '<div class="card pad"><div class="tl">';
      for (const r of day) {
        const d = r.data;
        const m = motoBy(d.placa);
        b += `<div class="ti dark" data-id="${r.id}" style="cursor:pointer"><div class="h"><b>${esc(d.hIni || "")}${d.hFin ? " – " + esc(d.hFin) : ""}</b>${plateH(d.placa)}<span>${esc(m ? m.marca + " " + m.modelo : "")}</span><span class="pill">${esc(tr(d.tipo))}</span>${d.estadoFinal && d.estadoFinal !== "Lista" ? `<span class="pill amber">${esc(tr(d.estadoFinal))}</span>` : ""}${d.fecha !== st.day ? `<span class="pill blue">${T("Avance · iniciada el", "Progress · started")} ${fd(d.fecha)}</span>` : ""}${(() => {
          const c =
            (S.cache.control || []).find((x) => x.id === d.controlId) ||
            (S.cache.control || []).find(
              (x) =>
                x.data.placa === d.placa &&
                x.data.estado !== "Culminada" &&
                d.fecha >= (x.data.fRegistro || ""),
            );
          return c && lvl("control") >= 1
            ? `<button class="btn sm ghost" data-cv="${c.id}" style="padding:2px 8px">${T("Atención", "Ticket")}: ${esc(tr(c.data.motivo))} · ${esc(tr(c.data.estado))} ›</button>${c.data.estado === "Culminada" && c.data.interno === "Sí" && lvl("control") >= 2 ? `<button class="btn sm" data-reab="${c.id}" style="padding:2px 8px" title="${T("Volver a dejarla en intervención", "Back to in progress")}">${T("Reabrir intervención", "Reopen")}</button>` : ""}`
            : "";
        })()}</div><div style="white-space:pre-wrap">${esc(d.labor || "")}</div>${(d.repuestos || []).length ? `<div class="small" style="margin-top:4px">🔧 ${(d.repuestos || []).map((p) => esc((p.desc || p.prod) + " × " + p.qty)).join(" · ")}</div>` : ""}<div class="small muted">${esc(staffName(r.created_by))}${d.km ? " · " + fmtN(d.km) + " km" : ""}</div></div>`;
      }
      b += "</div></div>";
    }
    tb.innerHTML = b;
  }
  el.onclick = (e) => {
    const md = e.target.closest("[data-md]");
    if (md) {
      st.mode = md.dataset.md;
      viewTaller(el);
      return;
    }
    const dd = e.target.closest("[data-dd]");
    if (dd) {
      st.day = addD(st.day, +dd.dataset.dd);
      viewTaller(el);
      return;
    }
    if (e.target.closest("[data-newt]")) {
      openForm("taller", null, { preset: { fecha: st.day } });
      return;
    }
    const cv = e.target.closest("[data-cv]");
    if (cv) {
      e.stopPropagation();
      const r = S.cache.control.find((x) => x.id === cv.dataset.cv);
      if (r) showDetail("control", r);
      return;
    }
    const rb = e.target.closest("[data-reab]");
    if (rb) {
      e.stopPropagation();
      const r = S.cache.control.find((x) => x.id === rb.dataset.reab);
      if (!r) return;
      (async () => {
        if (
          !(await confirmBox(
            T(
              `¿Reabrir la intervención de <b>${esc(r.data.placa)}</b>? Volverá a <b>En intervención</b> con todos sus avances.`,
              `Reopen this job?`,
            ),
          ))
        )
          return;
        const nd = Object.assign({}, r.data, {
          estado: "En taller",
          fRetorno: "",
        });
        try {
          const row = await saveRec("control", r, nd, r.sede, r.ref);
          if (MODS.control.afterSave) await MODS.control.afterSave(row, r, nd);
          toast(T("Intervención reabierta", "Job reopened"));
          viewTaller(el);
        } catch (err) {
          toast(errMsg(err), 1);
        }
      })();
      return;
    }
    const cul = e.target.closest("[data-cul]");
    if (cul) {
      e.stopPropagation();
      const r = S.cache.control.find((x) => x.id === cul.dataset.cul);
      if (!r) return;
      (async () => {
        if (
          !(await confirmBox(
            T(
              `¿Culminar la atención de <b>${esc(r.data.placa)}</b> (${esc(tr(r.data.motivo))})? La moto quedará disponible si estaba en taller.`,
              `Complete this ticket?`,
            ),
          ))
        )
          return;
        const nd = Object.assign({}, r.data, {
          estado: "Culminada",
          fRetorno: r.data.fRetorno || today(),
        });
        try {
          const row = await saveRec("control", r, nd, r.sede, r.ref);
          if (MODS.control.afterSave) await MODS.control.afterSave(row, r, nd);
          toast(T("Atención culminada", "Ticket completed"));
          viewTaller(el);
        } catch (err) {
          toast(errMsg(err), 1);
        }
      })();
      return;
    }
    const ct = e.target.closest("[data-ct]");
    if (ct) {
      e.stopPropagation();
      const r = S.cache.control.find((x) => x.id === ct.dataset.ct);
      if (lvl("taller") < 2) return;
      const ex = talOpenRec(r);
      if (ex) {
        const rec = Object.assign({}, ex, {
          data: Object.assign({}, ex.data, {
            _resume: true,
            controlId: ex.data.controlId || r.id,
          }),
        });
        openForm("taller", rec);
        setTimeout(() => {
          const f = document.querySelector(".ov form.form,.ov .form");
          if (f && !f.querySelector("[data-resnote]"))
            f.insertAdjacentHTML(
              "afterbegin",
              `<div class="f w6" data-resnote><div class="notice blue" style="margin:0">${ic("info")}<div>${T("Retomando la intervención iniciada el", "Resuming work started on")} <b>${fd(ex.data.fecha)}</b>. ${T("Todo lo guardado se conserva. Escribe lo nuevo en <b>Avance de hoy</b>, agrega repuestos y actualiza el estado.", "Everything saved is kept. Add today's progress below.")}</div></div></div>`,
            );
          const a = document.querySelector('.ov [data-k="avanceNuevo"]');
          if (a) a.focus();
        }, 120);
      } else
        openForm("taller", null, {
          sede: r.sede,
          preset: {
            placa: r.data.placa,
            fecha: today(),
            labor: "",
            controlId: r.id,
            estadoFinal: "En proceso",
            _dupOk: true,
          },
        });
      return;
    }
    const it = e.target.closest(".ti[data-id]");
    if (it)
      showDetail(
        "taller",
        S.cache.taller.find((x) => x.id === it.dataset.id),
      );
  };
  el.onchange = (e) => {
    if (e.target.matches("[data-day]")) {
      st.day = e.target.value || today();
      viewTaller(el);
    }
  };
}

export { viewTaller };
