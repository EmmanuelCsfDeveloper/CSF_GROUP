import { render } from "../../app/shell.js";
import { bySede, load, loadStaff, staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  DOW,
  addD,
  curYM,
  errMsg,
  esc,
  fd,
  fdl,
  iso,
  monthName,
  pd,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { motoProfile } from "../motos/hoja-de-vida.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { closeDrawer } from "../../ui/modal.js";

function taskOcc(r, a, b) {
  const d = r.data,
    out = [];
  if (!d.fecha) return out;
  const rep = d.repetir || "Única";
  const end = d.hasta && d.hasta < b ? d.hasta : b;
  const push = (ds) => {
    if (ds >= a && ds <= b)
      out.push({
        r,
        date: ds,
        hora: d.hora || "",
        done: !!(d.done || {})[ds],
      });
  };
  if (rep === "Única") {
    push(d.fecha);
    return out;
  }
  let ds = d.fecha,
    g = 0;
  while (ds <= end && g < 1500) {
    push(ds);
    g++;
    if (rep === "Diaria") ds = addD(ds, 1);
    else if (rep === "Semanal") ds = addD(ds, 7);
    else {
      const x = pd(ds);
      x.setMonth(x.getMonth() + 1);
      ds = iso(x);
    }
  }
  return out;
}

async function toggleDone(r, ds) {
  const { data, error } = await SB.rpc("tarea_hecha", {
    p_id: r.id,
    p_fecha: ds,
  });
  if (error) {
    toast(errMsg(error), 1);
    throw error;
  }
  r.data = data;
  const c = (S.cache.tareas || []).find((x) => x.id === r.id);
  if (c) c.data = data;
}

async function viewTareas(el) {
  await Promise.all([load("tareas"), loadStaff()]);
  const ts = S.cache.tareas || [];
  const st =
    S.params.tk ||
    (S.params.tk = {
      mode: "mes",
      ym: curYM(),
      day: today(),
      extra: true,
    });
  const [y, mo] = st.ym.split("-").map(Number);
  let h = `<div class="toolbar"><div class="seg">${[
    ["mes", T("Mes", "Month")],
    ["semana", T("Semana", "Week")],
    ["dia", T("Día", "Day")],
  ]
    .map(
      (x) =>
        `<button data-md="${x[0]}" class="${st.mode === x[0] ? "on" : ""}">${x[1]}</button>`,
    )
    .join(
      "",
    )}</div><button class="btn sm" data-nv="-1">‹</button><button class="btn sm ghost" data-nv="0">${T("Hoy", "Today")}</button><button class="btn sm" data-nv="1">›</button>${lvl("motos") >= 1 ? `<label class="chk small"><input type="checkbox" data-ex ${st.extra ? "checked" : ""}> ${T("Mostrar vencimientos", "Show due dates")}</label>` : ""}<div class="sp"></div><button class="btn pri" data-newt>${ic("plus", 16)} ${T("Nueva tarea o reunión", "New task or meeting")}</button></div>`;
  let a, b;
  if (st.mode === "mes") {
    const first = new Date(y, mo - 1, 1);
    const s = new Date(first);
    s.setDate(1 - ((first.getDay() + 6) % 7));
    a = iso(s);
    b = addD(a, 41);
  } else if (st.mode === "semana") {
    const d = pd(st.day);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    a = iso(d);
    b = addD(a, 6);
  } else {
    a = b = st.day;
  }
  const ev = [];
  for (const r of ts)
    for (const o of taskOcc(r, a, b))
      ev.push({
        date: o.date,
        hora: o.hora,
        label: r.data.titulo,
        cls: o.done
          ? "done"
          : r.data.tipo === "Reunión"
            ? "dark"
            : r.data.prioridad === "Alta"
              ? "red"
              : "",
        r,
        done: o.done,
        kind: "task",
      });
  if (st.extra) {
    for (const al of S.alerts)
      if (al.due >= a && al.due <= b && al.sev !== "low")
        ev.push({
          date: al.due,
          hora: "",
          label: al.title,
          cls: "amber",
          kind: "alert",
          al,
        });
    if (lvl("motos") >= 1)
      for (const r of bySede(S.cache.motos || []))
        for (const [k, lab] of [
          ["soat", "SOAT"],
          ["tecno", "Tecno"],
        ])
          if (
            r.data[k] >= a &&
            r.data[k] <= b &&
            !S.alerts.find((x) => x.key.startsWith(k + ":" + r.data.placa))
          )
            ev.push({
              date: r.data[k],
              label: `${lab} ${r.data.placa}`,
              cls: "amber",
              kind: "moto",
              r,
            });
  }
  ev.sort((x, z) => (x.date + x.hora).localeCompare(z.date + z.hora));
  const title =
    st.mode === "mes"
      ? monthName(st.ym)
      : st.mode === "semana"
        ? `${fd(a)} – ${fd(b)}`
        : fdl(st.day);
  h += `<h2 style="margin:4px 0 12px;text-transform:capitalize">${esc(title)}</h2>`;
  if (st.mode === "mes") {
    h += `<div class="cal">${DOW()
      .map((d) => `<div class="dow">${d}</div>`)
      .join("")}`;
    for (let i = 0; i < 42; i++) {
      const ds = addD(a, i);
      const dd = pd(ds);
      const e = ev.filter((x) => x.date === ds);
      h += `<div class="day ${dd.getMonth() !== mo - 1 ? "out" : ""} ${ds === today() ? "today" : ""}" data-day="${ds}"><span class="dn">${dd.getDate()}</span>${e
        .slice(0, 4)
        .map(
          (x) =>
            `<div class="ev ${x.cls}" data-ev="${ev.indexOf(x)}">${x.hora ? esc(x.hora) + " " : ""}<span class="lbl">${esc(x.label)}</span></div>`,
        )
        .join(
          "",
        )}${e.length > 4 ? `<div class="small muted">+${e.length - 4}</div>` : ""}</div>`;
    }
    h += "</div>";
  } else {
    const days = [];
    for (let d = a; d <= b; d = addD(d, 1)) days.push(d);
    h += days
      .map((ds) => {
        const e = ev.filter((x) => x.date === ds);
        return `<div class="card" style="margin-bottom:10px"><div style="padding:10px 14px;border-bottom:1px solid var(--line);display:flex;align-items:center"><b style="flex:1;text-transform:capitalize">${fdl(ds)}</b><button class="btn sm ghost" data-addd="${ds}">${ic("plus", 14)}</button></div>${e.length ? e.map((x) => `<div class="alert-row" data-ev="${ev.indexOf(x)}" style="cursor:pointer"><div class="ic">${x.kind === "task" ? `<input type="checkbox" data-chk="${ev.indexOf(x)}" ${x.done ? "checked" : ""} style="width:18px;height:18px;accent-color:var(--red)">` : ic("alert")}</div><div><div class="t" style="${x.done ? "text-decoration:line-through;opacity:.6" : ""}">${esc(x.label)}</div><div class="d">${esc(x.hora || "")}${x.kind === "task" ? ` · ${esc(tr(x.r.data.tipo || "Tarea"))}${x.r.data.assignee ? " · " + esc(staffName(x.r.data.assignee)) : ""}${x.r.data.lugar ? " · " + esc(x.r.data.lugar) : ""}` : ""}</div></div></div>`).join("") : `<p class="small muted" style="padding:10px 14px;margin:0">—</p>`}</div>`;
      })
      .join("");
  }
  el.innerHTML = h;
  el.onclick = async (e) => {
    const md = e.target.closest("[data-md]");
    if (md) {
      st.mode = md.dataset.md;
      viewTareas(el);
      return;
    }
    const nv = e.target.closest("[data-nv]");
    if (nv) {
      const v = +nv.dataset.nv;
      if (!v) {
        st.ym = curYM();
        st.day = today();
      } else if (st.mode === "mes") {
        const d = new Date(y, mo - 1 + v, 1);
        st.ym = iso(d).slice(0, 7);
      } else {
        st.day = addD(st.day, v * (st.mode === "semana" ? 7 : 1));
        st.ym = st.day.slice(0, 7);
      }
      viewTareas(el);
      return;
    }
    if (e.target.closest("[data-newt]"))
      return openForm("tareas", null, {
        preset: { fecha: st.mode === "mes" ? today() : st.day },
      });
    const ad = e.target.closest("[data-addd]");
    if (ad)
      return openForm("tareas", null, {
        preset: { fecha: ad.dataset.addd },
      });
    const ck = e.target.closest("[data-chk]");
    if (ck) {
      const x = ev[+ck.dataset.chk];
      await toggleDone(x.r, x.date);
      viewTareas(el);
      return;
    }
    const evv = e.target.closest("[data-ev]");
    if (evv) {
      const x = ev[+evv.dataset.ev];
      if (x.kind === "task") showDetail("tareas", x.r);
      else if (x.kind === "alert") x.al.go();
      else motoProfile(x.r);
      return;
    }
    const dd = e.target.closest("[data-day]");
    if (dd) {
      st.day = dd.dataset.day;
      st.mode = "dia";
      viewTareas(el);
    }
  };
  el.onchange = (e) => {
    if (e.target.matches("[data-ex]")) {
      st.extra = e.target.checked;
      viewTareas(el);
    }
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installTareas() {
  /* ================= TAREAS / CALENDARIO ================= */
  MODS.tareas = {
    one: ["Tarea / evento", "Task / event"],
    sede: false,
    needStaff: true,
    fields: [
      { k: "titulo", l: ["Título", "Title"], req: 1, w: 4 },
      {
        k: "tipo",
        l: ["Tipo", "Type"],
        t: "sel",
        opts: ["Tarea", "Reunión", "Actividad"],
        def: "Tarea",
      },
      {
        k: "fecha",
        l: ["Fecha", "Date"],
        t: "date",
        req: 1,
        def: today,
        w: 1,
      },
      { k: "hora", l: ["Hora", "Time"], t: "time", w: 1 },
      { k: "horaFin", l: ["Hasta", "Until"], t: "time", w: 1 },
      {
        k: "repetir",
        l: ["Repetir", "Repeat"],
        t: "sel",
        opts: ["Única", "Diaria", "Semanal", "Mensual"],
        def: "Única",
        w: 1,
      },
      {
        k: "hasta",
        l: ["Repetir hasta", "Repeat until"],
        t: "date",
        w: 1,
        show: (d) => d.repetir && d.repetir !== "Única",
      },
      {
        k: "prioridad",
        l: ["Prioridad", "Priority"],
        t: "sel",
        opts: ["Alta", "Media", "Baja"],
        def: "Media",
        w: 1,
      },
      {
        k: "assignee",
        l: ["Asignada a", "Assigned to"],
        t: "staff",
        def: () => S.me.email,
        w: 2,
      },
      {
        k: "shared",
        l: ["Visible para todo el equipo", "Visible to whole team"],
        t: "sel",
        opts: [
          ["false", "No"],
          ["true", "Sí"],
        ],
        def: "false",
        w: 2,
      },
      { k: "lugar", l: ["Lugar / enlace", "Place / link"], w: 2 },
      { k: "desc", l: ["Detalle", "Details"], t: "textarea", w: 6 },
    ],
    detail: (rec, el) => {
      el.innerHTML = `<div class="sec"><button class="btn dark" data-dn>${ic("check", 16)} ${T("Marcar / desmarcar hecha hoy", "Toggle done today")}</button></div>`;
      $("[data-dn]", el).onclick = unaVez(async () => {
        await toggleDone(rec, today());
        closeDrawer();
        render();
      });
    },
  };
}

export { taskOcc, toggleDone, viewTareas, installTareas };
