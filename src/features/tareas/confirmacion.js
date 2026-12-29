import { SS } from "../../core/storage.js";
import { render } from "../../app/shell.js";
import { load, staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import { $, $$, esc, fdl, fdt, toast, unaVez } from "../../core/utils.js";
import { subHtml } from "../../ui/form.js";
import { closeDrawer } from "../../ui/modal.js";

/* ===== Tareas: asignación individual o en grupo + confirmación de lectura ===== */
const ROLE_RANK = (r) => ({ super: 3, admin: 2 })[r] || 1;

const tAssignees = (d) => {
  const a =
    Array.isArray(d.assignees) && d.assignees.length
      ? d.assignees
      : d.assignee
        ? [d.assignee]
        : [];
  return [...new Set(a.map((x) => String(x).toLowerCase()))];
};

async function taskAck(r) {
  const { data, error } = await SB.rpc("tarea_confirmar", { p_id: r.id });
  if (error) throw error;
  r.data = data;
  const c = (S.cache.tareas || []).find((x) => x.id === r.id);
  if (c) c.data = data;
  return data;
}

let _tkBusy = false,
  _tkLast = 0;

async function taskAckCheck(force) {
  if (!S.me || _tkBusy || document.querySelector("[data-tkblock]")) return;
  _tkBusy = true;
  try {
    if (force || Date.now() - _tkLast > 60000) {
      await load("tareas", true);
      _tkLast = Date.now();
    }
    const me = S.me.email,
      myR = ROLE_RANK(S.me.role);
    const pend = (S.cache.tareas || []).filter((r) => {
      const d = r.data;
      if (d.requiereConf === "No") return false;
      const by = d.asignadaPor;
      if (!by || by.email === me) return false;
      return tAssignees(d).includes(me) && !(d.acks || {})[me];
    });
    const block = pend.filter((r) => ROLE_RANK(r.data.asignadaPor.role) > myR);
    if (block.length) return showTaskBlock(block, true);
    const soft = pend.filter((r) => !SS.getItem("tkseen:" + r.id));
    if (soft.length) showTaskBlock(soft, false);
  } catch (e) {
    console.warn(e);
  } finally {
    _tkBusy = false;
  }
}

function showTaskBlock(list, blocking) {
  const ov = document.createElement("div");
  ov.className = "ov";
  ov.dataset.tkblock = 1;
  ov.style.zIndex = 500;
  const draw = () => {
    const left = list.filter((r) => !(r.data.acks || {})[S.me.email]);
    if (!left.length) {
      ov.remove();
      toast(
        T(
          "Gracias, quedaste enterado de tus tareas",
          "Thanks, tasks acknowledged",
        ),
      );
      if (S.route === "tareas") render();
      return;
    }
    ov.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><div class="mh" style="background:var(--black);color:#fff"><h2 style="color:#fff">${ic("bell", 18)} ${left.length > 1 ? T(`Tienes ${left.length} tareas nuevas`, `You have ${left.length} new tasks`) : T("Tienes una tarea nueva", "You have a new task")}</h2>${blocking ? "" : `<button class="x" data-later style="color:#fff">${ic("x")}</button>`}</div><div class="mb">${blocking ? `<div class="notice" style="margin-bottom:12px">${ic("alert")}<div>${T("Estas tareas fueron asignadas por un superior. Debes confirmar que las revisaste para continuar usando el sistema.", "These tasks were assigned by a superior. Confirm you reviewed them to continue.")}</div></div>` : ""}
    ${left
      .map((r) => {
        const d = r.data,
          g = tAssignees(d);
        return `<div class="card pad" style="margin-bottom:10px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="font-size:16px">${esc(d.titulo)}</b>${d.prioridad === "Alta" ? `<span class="pill red">${T("Prioridad alta", "High priority")}</span>` : ""}<span class="pill">${esc(tr(d.tipo || "Tarea"))}</span>${g.length > 1 ? `<span class="pill blue">${T("Tarea de grupo", "Group task")} · ${g.length}</span>` : ""}</div>
      <div class="small muted" style="margin:4px 0 8px">${T("Asignada por", "Assigned by")} <b>${esc(d.asignadaPor.name || staffName(d.asignadaPor.email))}</b> · ${fdl(d.fecha)}${d.hora ? " · " + d.hora + (d.horaFin ? "–" + d.horaFin : "") : ""}${d.repetir && d.repetir !== "Única" ? " · " + tr(d.repetir) : ""}${d.lugar ? " · " + esc(d.lugar) : ""}</div>${d.desc ? `<div style="white-space:pre-wrap;margin-bottom:10px">${esc(d.desc)}</div>` : ""}<button class="btn pri" data-ok="${r.id}">${ic("check", 15)} ${T("Confirmo que revisé y estoy enterado", "I confirm I reviewed it")}</button></div>`;
      })
      .join(
        "",
      )}</div>${!blocking ? `<div class="mf"><button class="btn" data-later>${T("Ver más tarde", "Later")}</button></div>` : ""}</div>`;
  };
  ov.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-ok]");
    if (b) {
      b.disabled = true;
      const r = list.find((x) => x.id === b.dataset.ok);
      b.innerHTML = T("Guardando…", "Saving…");
      try {
        await taskAck(r);
      } catch (err) {
        b.disabled = false;
        b.innerHTML = T("Reintentar confirmación", "Retry");
        const msg = String((err && err.message) || err);
        return toast(
          /no_asignada/.test(msg)
            ? T(
                "Esta tarea ya no está asignada a ti.",
                "This task is no longer assigned to you.",
              )
            : T(
                "No se pudo confirmar. Revisa tu conexión e inténtalo de nuevo.",
                "Could not confirm. Check your connection and try again.",
              ),
          1,
        );
      }
      draw();
      return;
    }
    if (e.target.closest("[data-later]")) {
      list.forEach((r) => SS.setItem("tkseen:" + r.id, "1"));
      ov.remove();
    }
  });
  draw();
  document.body.appendChild(ov);
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installTareasConfirmacion() {
  (function () {
    const M = MODS.tareas;
    const i = M.fields.findIndex((f) => f.k === "assignee");
    M.fields.splice(
      i,
      1,
      {
        k: "modo",
        l: ["Asignación", "Assignment"],
        t: "sel",
        opts: () => [
          [
            "Individual",
            T("Individual (una persona)", "Individual (one person)"),
          ],
          ["Grupo", T("Grupo de trabajadores", "Group of workers")],
        ],
        def: "Individual",
        w: 2,
      },
      {
        k: "assignee",
        l: ["Asignada a", "Assigned to"],
        t: "staff",
        def: () => S.me.email,
        w: 2,
        show: (d) => d.modo !== "Grupo",
      },
      {
        k: "requiereConf",
        l: ["Exigir confirmación de lectura", "Require read confirmation"],
        t: "sel",
        opts: () => [
          ["Sí", T("Sí", "Yes")],
          ["No", "No"],
        ],
        def: "Sí",
        w: 2,
      },
      {
        k: "grupo",
        l: ["Trabajadores asignados", "Assigned workers"],
        t: "list",
        cols: [
          {
            k: "email",
            l: ["Trabajador", "Worker"],
            t: "sel",
            opts: () =>
              S.staff.filter((s) => s.active).map((s) => [s.email, s.name]),
          },
        ],
        addL: ["Agregar trabajador", "Add worker"],
        show: (d) => d.modo === "Grupo",
      },
    );
    M.onChange = (d, form) => {
      const w = $('[data-wrap="grupo"]', form);
      if (!w || w.dataset.tools) return;
      w.dataset.tools = 1;
      const tl = document.createElement("div");
      tl.style.cssText =
        "display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px";
      tl.innerHTML = `<span class="small muted" style="align-self:center">${T("Agregar rápido:", "Quick add:")}</span>${[
        ["all", T("Todo el equipo", "Whole team")],
        ["MED", T("Personal de Medellín", "Medellín staff")],
        ["BOG", T("Personal de Bogotá", "Bogotá staff")],
        ["point", T("Administradores de punto", "Point admins")],
        ["sales", T("Comerciales", "Sales")],
        ["mechanic", T("Mecánicos", "Mechanics")],
        ["admin", T("Alto rango", "Senior")],
      ]
        .map(
          ([k, l]) =>
            `<button type="button" class="btn sm" data-gq="${k}">${l}</button>`,
        )
        .join(
          "",
        )}<button type="button" class="btn sm ghost" data-gclr>${T("Vaciar", "Clear")}</button>`;
      w.insertBefore(tl, w.querySelector(".sub"));
      const f = M.fields.find((x) => x.k === "grupo");
      tl.addEventListener("click", (e) => {
        const tb = $('[data-sub="grupo"] tbody', form);
        if (e.target.closest("[data-gclr]")) {
          tb.innerHTML = "";
          return form.dispatchEvent(new Event("change", { bubbles: true }));
        }
        const b = e.target.closest("[data-gq]");
        if (!b) return;
        const k = b.dataset.gq;
        const list = S.staff.filter(
          (s) =>
            s.active &&
            s.email !== S.me.email &&
            (k === "all" ||
              s.loc === k ||
              ((k === "MED" || k === "BOG") && s.loc === "ALL" && false) ||
              s.role === k),
        );
        const have = new Set($$('[data-c="email"]', tb).map((x) => x.value));
        $$("tr", tb).forEach((tr) => {
          if (!$('[data-c="email"]', tr).value) tr.remove();
        });
        const add = list
          .filter((s) => !have.has(s.email))
          .map(
            (s) =>
              subHtml(f, [{ email: s.email }]).match(
                /<tbody>([\s\S]*)<\/tbody>/,
              )[1],
          )
          .join("");
        tb.insertAdjacentHTML("beforeend", add);
        form.dispatchEvent(new Event("change", { bubbles: true }));
        toast(
          `${list.filter((s) => !have.has(s.email)).length} ${T("trabajador(es) agregado(s)", "worker(s) added")}`,
        );
      });
    };
    M.beforeSave = async (d, rec) => {
      let a =
        d.modo === "Grupo"
          ? (d.grupo || []).map((x) => x.email).filter(Boolean)
          : [d.assignee].filter(Boolean);
      a = [...new Set(a.map((x) => x.toLowerCase()))];
      if (d.modo === "Grupo" && !a.length) {
        toast(
          T(
            "Agrega al menos un trabajador al grupo",
            "Add at least one worker",
          ),
          1,
        );
        return false;
      }
      d.assignees = a;
      d.assignee = a[0] || S.me.email;
      if (!rec)
        d.asignadaPor = {
          email: S.me.email,
          name: S.me.name + " " + (S.me.last || ""),
          role: S.me.role,
          at: new Date().toISOString(),
        };
      d.acks = Object.fromEntries(
        Object.entries((rec && rec.data.acks) || d.acks || {}).filter(([k]) =>
          a.includes(k),
        ),
      );
      if (d.asignadaPor && a.includes(d.asignadaPor.email))
        d.acks[d.asignadaPor.email] =
          d.acks[d.asignadaPor.email] || d.asignadaPor.at;
      return d;
    };
    const oldDetail = M.detail;
    M.detail = (rec, el, d, top) => {
      oldDetail(rec, el);
      const a = tAssignees(rec.data);
      if (!a.length) return;
      const acks = rec.data.acks || {};
      const by = rec.data.asignadaPor;
      const box = document.createElement("div");
      box.className = "sec";
      box.innerHTML = `<h3>${T("Asignada a", "Assigned to")} (${a.length})${by ? `<span class="sp"></span><span class="small muted" style="font-weight:500">${T("por", "by")} ${esc(by.name || staffName(by.email))} · ${fdt(by.at)}</span>` : ""}</h3>${a.map((e) => `<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid #f0f0f0"><span>${esc(staffName(e))}</span>${acks[e] ? `<span class="pill green">✓ ${T("Enterado", "Acknowledged")} ${fdt(acks[e])}</span>` : `<span class="pill amber">${T("Pendiente de confirmar", "Pending confirmation")}</span>`}</div>`).join("")}${a.includes(S.me.email) && !acks[S.me.email] ? `<button class="btn pri" data-ack style="margin-top:10px">${ic("check", 15)} ${T("Confirmo que revisé y estoy enterado", "I confirm I reviewed it")}</button>` : ""}`;
      el.appendChild(box);
      const b = $("[data-ack]", box);
      if (b)
        b.onclick = unaVez(async () => {
          await taskAck(rec);
          closeDrawer();
          render();
        });
    };
    // la columna de grupo debe venir prellenada al editar
    const of = M.fields.find((x) => x.k === "grupo");
    of.prefill = 1;
  })();

  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && document.querySelector("[data-tkblock]")) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true,
  );

  setInterval(() => {
    if (S.me && !document.querySelector("#app.hide")) taskAckCheck();
  }, 20000);

  setTimeout(function w() {
    if (S.me) taskAckCheck(true);
    else setTimeout(w, 1500);
  }, 2500);
}

export {
  ROLE_RANK,
  tAssignees,
  taskAck,
  _tkBusy,
  _tkLast,
  taskAckCheck,
  showTaskBlock,
  installTareasConfirmacion,
};
