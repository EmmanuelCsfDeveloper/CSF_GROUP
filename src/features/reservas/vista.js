import { render } from "../../app/shell.js";
import { load, loadMotos, loadStaff, saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl, myLoc } from "../../core/permissions.js";
import { S, SEDES } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  curYM,
  debounce,
  errMsg,
  esc,
  fd,
  norm,
  num,
  plateH,
  toast,
  today,
} from "../../core/utils.js";
import { pypFor } from "../motos/pico-y-placa.js";
import { calView, ganttView, mostrarDia } from "./calendario.js";
import { resSec } from "./clasificacion-dia.js";
import { ponerEstilos } from "./dia.js";
import { resNovedades } from "./cruces.js";
import { espEstado, espLista } from "./lista-espera.js";
import { RES_ACTIVE } from "./modulo.js";
import { motoKey } from "./selector-motos.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { listView } from "../../ui/list.js";
import { confirmBox } from "../../ui/modal.js";
import { msIs, msOpt } from "../../ui/multi-select.js";

async function viewReservas(el) {
  ponerEstilos();
  if (!S._resAutoT || Date.now() - S._resAutoT > 300000) {
    S._resAutoT = Date.now();
    try {
      const { data: n } = await SB.rpc("reservas_auto_entregar");
      if (n > 0) await load("reservas", true);
    } catch (_) {}
  }
  await Promise.all([load("reservas"), loadMotos(), loadStaff()]);
  const st =
    S.params.resV ||
    (S.params.resV = {
      mode: "cal",
      ym: curYM(),
      day: today(),
      gStart: today(),
    });
  const sede =
    S.sede === "ALL"
      ? myLoc() !== "ALL"
        ? myLoc()
        : st.sede || "MED"
      : S.sede;
  st.sede = sede;
  const rs = (S.cache.reservas || []).filter((r) => r.sede === sede);
  const resNoShow = (d) => d.estado === "Confirmada" && d.fRec < today();
  const noShow = rs.filter(
    (r) => RES_ACTIVE(r.data) && resNoShow(r.data) && r.data.fDev < today(),
  );
  const pend = rs.filter(
    (r) => RES_ACTIVE(r.data) && resNoShow(r.data) && r.data.fDev >= today(),
  );
  const act = rs.filter(
    (r) => RES_ACTIVE(r.data) && (!resNoShow(r.data) || r.data.fDev >= today()),
  );
  const motos = S.motos.filter(
    (m) => m.sede === sede && !["Vendida", "Uso personal"].includes(m.estado),
  );
  const CCR = {
    s: [0, 200],
    m: [201, 450],
    l: [451, 800],
    x: [801, 99999],
  };
  const ccN = (m) => num(String(m.cc || "").replace(/[^\d]/g, ""));
  const motosC = motos.filter(
    (m) =>
      msIs(st.fmar, norm(m.marca)) &&
      msIs(st.fref, motoKey(m)) &&
      (!st.fcc ||
        String(st.fcc)
          .split("||")
          .some((k) => CCR[k] && ccN(m) >= CCR[k][0] && ccN(m) <= CCR[k][1])),
  );
  const fAny = !!(st.fmar || st.fref || st.fcc);
  const rq = norm(st.q || "");
  const motosF = rq
    ? motosC.filter((m) =>
        norm(
          m.placa +
            " " +
            m.marca +
            " " +
            m.modelo +
            " " +
            (m.marca || "") +
            (m.modelo || ""),
        ).includes(rq),
      )
    : motosC;
  const mset = new Set(motosF.map((m) => m.placa));
  const rmatch = (r) =>
    (!rq && !fAny) ||
    mset.has(r.data.placa) ||
    (!fAny &&
      rq &&
      norm(
        [
          r.data.cliente,
          r.data.doc,
          r.data.placa,
          r.data.modelo,
          r.data.cel,
          r.data.codigo,
        ].join(" "),
      ).includes(rq));
  const actF = act.filter(rmatch),
    rsF = rs.filter(rmatch);
  const pypOn = (S.cfg.pyp || {})[sede] && (S.cfg.pyp || {})[sede].on;
  let h = `<div class="toolbar"><div class="seg">${[
    ["cal", T("Calendario", "Calendar")],
    ["gantt", T("Disponibilidad", "Availability")],
    ["list", T("Lista", "List")],
    ["wait", T("Lista de espera", "Waitlist")],
    ["nov", T("Novedades", "Changes")],
  ]
    .map((x) => {
      const nW =
        x[0] === "wait"
          ? rs.filter(
              (r) =>
                r.data.estado === "Lista de espera" && r.data.fRec >= today(),
            ).length
          : 0;
      const nD =
        x[0] === "wait" && nW
          ? rs.filter(
              (r) =>
                r.data.estado === "Lista de espera" &&
                espEstado(r).k === "disp",
            ).length
          : 0;
      return `<button data-mode="${x[0]}" class="${st.mode === x[0] ? "on" : ""}">${x[1]}${nW ? ` <span class="cnt" style="background:${nD ? "#147645" : "#955b00"}">${nD ? nD + "✓" : nW}</span>` : ""}</button>`;
    })
    .join("")}</div>`;
  if (S.sede === "ALL" && myLoc() === "ALL")
    h += `<div class="seg">${Object.entries(SEDES)
      .map(
        ([k, v]) =>
          `<button data-rs="${k}" class="${sede === k ? "on" : ""}">${v}</button>`,
      )
      .join("")}</div>`;
  h += `<div class="search" style="min-width:240px">${ic("search")}<input data-rq placeholder="${T("Buscar moto, placa, referencia, cliente…", "Search bike, plate, model, customer…")}" value="${esc(st.q || "")}"></div>${(() => {
    const mk = [
      ...new Set(motos.map((m) => norm(m.marca)).filter(Boolean)),
    ].sort();
    const refs = [
      ...new Map(
        motos
          .filter((m) => msIs(st.fmar, norm(m.marca)))
          .map((m) => [
            motoKey(m),
            ((m.marca || "") + " " + (m.modelo || "")).trim(),
          ]),
      ).entries(),
    ].sort((a, b) => a[1].localeCompare(b[1], "es", { numeric: true }));
    return `<select data-fmar><option value="">${T("Todas las marcas", "All makes")}</option>${msOpt(st.fmar)}${mk.map((x) => `<option value="${esc(x)}" ${st.fmar === x ? "selected" : ""}>${esc(x.toUpperCase())} (${motos.filter((m) => norm(m.marca) === x).length})</option>`).join("")}</select><select data-fref><option value="">${T("Todas las referencias", "All models")}</option>${msOpt(st.fref)}${refs.map(([k, l]) => `<option value="${esc(k)}" ${st.fref === k ? "selected" : ""}>${esc(l)} (${motos.filter((m) => motoKey(m) === k).length})</option>`).join("")}</select><select data-fcc><option value="">${T("Todo cilindraje", "Any cc")}</option>${msOpt(st.fcc)}${[
      ["s", T("Hasta 200 cc", "Up to 200 cc")],
      ["m", "201 – 450 cc"],
      ["l", "451 – 800 cc"],
      ["x", T("Más de 800 cc", "Over 800 cc")],
    ]
      .map(
        ([k, l]) =>
          `<option value="${k}" ${st.fcc === k ? "selected" : ""}>${l}</option>`,
      )
      .join(
        "",
      )}</select>${st.fmar || st.fref || st.fcc || st.q ? `<button class="btn sm ghost" data-fclr>${T("Quitar filtros", "Clear")}</button>` : ""}`;
  })()}<div class="sp"></div>${lvl("reservas") >= 2 && st.mode !== "list" ? `<button class="btn pri" data-newr>${ic("plus", 16)} ${T("Nueva reserva", "New booking")}</button>` : ""}</div>`;
  if (sede === "MED" && !pypOn)
    h += `<div class="notice">${ic("alert")}<div>${T("Pico y placa de Medellín sin configurar: no se generarán alertas.", "Medellín plate restriction not configured: no alerts will be generated.")} ${isSuper() ? `<a href="#config">${T("Configurar ahora", "Configure now")}</a>` : T("Pide al super administrador que lo configure.", "Ask the super admin to configure it.")}</div></div>`;
  const td = today();
  const sal = act.filter((r) => resSec(r, td) === "sal"),
    dev = act.filter((r) => resSec(r, td) === "reg"),
    cur = act.filter(
      (r) =>
        ["cur", "reg"].includes(resSec(r, td)) && r.data.estado === "Entregada",
    );
  const pypToday = pypOn ? motos.filter((m) => pypFor(m.placa, td, sede)) : [];
  const tarde = dev.filter((r) => r.data.fDev < td).length;
  const verHoy = (k, l) =>
    `<button type="button" data-hoy="${k}" aria-label="${l}" title="${l}"></button>`;
  h += `<div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("Por entregar hoy", "To deliver today")}</div><div class="v">${sal.length}</div>${verHoy("sal", T("Ver las que se entregan hoy", "See today's deliveries"))}</div><div class="card kpi"><div class="l">${T("Regresan hoy", "Returns today")}</div><div class="v">${dev.length}</div>${tarde ? `<div class="s r">${tarde} ${tarde === 1 ? T("devolución atrasada", "overdue return") : T("devoluciones atrasadas", "overdue returns")}</div>` : ""}${verHoy("reg", T("Ver las que regresan hoy", "See today's returns"))}</div><div class="card kpi"><div class="l">${T("Con el cliente ahora", "With customers now")}</div><div class="v">${cur.length}<span class="small muted" style="font:500 14px var(--fb)"> / ${motos.length}</span></div></div><div class="card kpi ${pypToday.length ? "hot" : ""}"><div class="l">${T("Pico y placa hoy", "Restricted today")}</div><div class="v">${pypOn ? pypToday.length : "—"}</div><div class="s">${pypToday
    .slice(0, 6)
    .map((m) => m.placa)
    .join(" ")}</div></div></div>`;
  h += "<div data-rbody></div>";
  el.innerHTML = h;
  const body = $("[data-rbody]", el);
  if (pend.length && st.mode !== "list" && lvl("reservas") >= 1)
    body.insertAdjacentHTML(
      "beforebegin",
      `<div class="notice red">${ic("alert")}<details class="re-atr" ${pend.length <= 2 ? "open" : ""}><summary><b>${pend.length} ${pend.length === 1 ? T("recogida atrasada: la moto sigue ocupada", "late pickup: the bike is still held") : T("recogidas atrasadas: las motos siguen ocupadas", "late pickups: the bikes are still held")}</b></summary><p>${T("La fecha de recogida ya pasó y no se han marcado como entregadas. Márcala como entregada si el cliente ya tiene la moto, o cancélala para liberarla.", "Pickup date passed and not marked delivered. Mark delivered or cancel to free the bike.")}</p>
    <div class="li">${pend.map((r) => `<div><button type="button" class="lk" data-nsv="${r.id}">${plateH(r.data.placa)}</button><b>${esc(r.data.cliente || "")}</b><span class="small muted">${fd(r.data.fRec)} ${esc(r.data.hRec || "")} → ${fd(r.data.fDev)} ${esc(r.data.hDev || "")}${r.data.codigo ? " · " + esc(r.data.codigo) : ""}</span><span style="flex:1"></span>${lvl("reservas") >= 2 ? `<button class="btn sm pri" data-nse="${r.id}">${T("Marcar entregada", "Mark delivered")}</button><button class="btn sm" data-nsc="${r.id}">${T("Cancelar reserva", "Cancel booking")}</button>` : ""}</div>`).join("")}</div></details></div>`,
    );
  if (noShow.length && st.mode !== "list")
    body.insertAdjacentHTML(
      "beforebegin",
      `<div class="small muted" style="margin:-6px 0 10px">${noShow.length} ${T("reserva(s) confirmada(s) de días anteriores que no se entregaron (no cumplidas) están ocultas de esta vista. Puedes verlas en", "confirmed booking(s) from past days that were never delivered are hidden here. See them in")} <button type="button" class="lk" data-mode="list">${T("Lista", "List")}</button>.</div>`,
    );
  if (rq || fAny)
    body.insertAdjacentHTML(
      "beforebegin",
      `<div class="small muted" style="margin:-6px 0 10px">${T("Filtrando", "Filtering")}${rq ? ` “${esc(st.q)}”` : ""}: ${motosF.length} ${T("motos", "bikes")} · ${actF.length} ${T("reservas activas", "active bookings")}</div>`,
    );
  if (st.mode === "nov") resNovedades(body, rs);
  else if (st.mode === "wait") espLista(body, rs, sede);
  else if (st.mode === "list")
    listView("reservas", body, {
      rows: rsF,
      onNew: () => openForm("reservas", null, { sede }),
    });
  else if (st.mode === "gantt") ganttView(body, st, sede, motosF, actF);
  else calView(body, st, sede, actF, motosF);
  const rqi = $("[data-rq]", el);
  if (rqi)
    rqi.oninput = debounce(() => {
      st.q = rqi.value;
      viewReservas(el).then(() => {
        const n = $("[data-rq]", el);
        if (n) {
          n.focus();
          n.setSelectionRange(n.value.length, n.value.length);
        }
      });
    }, 300);
  el.onchange = (e) => {
    const t = e.target;
    if (t.matches("[data-fmar]")) {
      st.fmar = t.value;
      st.fref = "";
      return viewReservas(el);
    }
    if (t.matches("[data-fref]")) {
      st.fref = t.value;
      return viewReservas(el);
    }
    if (t.matches("[data-fcc]")) {
      st.fcc = t.value;
      return viewReservas(el);
    }
  };
  el.onclick = (e) => {
    const nv = e.target.closest("[data-nsv]");
    if (nv)
      return showDetail(
        "reservas",
        S.cache.reservas.find((x) => x.id === nv.dataset.nsv),
      );
    const ne = e.target.closest("[data-nse],[data-nsc]");
    if (ne) {
      const id = ne.dataset.nse || ne.dataset.nsc,
        r0 = S.cache.reservas.find((x) => x.id === id);
      if (!r0) return;
      const ent = !!ne.dataset.nse;
      (async () => {
        if (
          !(await confirmBox(
            ent
              ? T(
                  `¿Confirmar que <b>${esc(r0.data.cliente)}</b> ya tiene la moto <b>${esc(r0.data.placa)}</b>?`,
                  "Confirm delivered?",
                )
              : T(
                  `¿Cancelar la reserva de <b>${esc(r0.data.cliente)}</b> y liberar la moto <b>${esc(r0.data.placa)}</b>?`,
                  "Cancel booking?",
                ),
          ))
        )
          return;
        const now = new Date().toISOString();
        try {
          await saveRec(
            "reservas",
            r0,
            Object.assign(
              {},
              r0.data,
              ent
                ? {
                    estado: "Entregada",
                    entregadaAt: now,
                    entregadaPor: S.me.email,
                  }
                : { estado: "Cancelada" },
              {
                cambios: (r0.data.cambios || []).concat({
                  at: now,
                  por: S.me.email,
                  tipo: ent
                    ? T("Entregada (recogida atrasada)", "Delivered late")
                    : T("Cancelada: no se recogió", "Cancelled: not picked up"),
                }),
              },
            ),
            r0.sede,
            r0.ref,
          );
          toast(
            ent
              ? T("Reserva marcada como entregada", "Marked delivered")
              : T(
                  "Reserva cancelada: la moto queda libre",
                  "Cancelled: bike is free",
                ),
          );
          render();
        } catch (err) {
          toast(errMsg(err), 1);
        }
      })();
      return;
    }
    if (e.target.closest("[data-fclr]")) {
      st.fmar = "";
      st.fref = "";
      st.fcc = "";
      st.q = "";
      return viewReservas(el);
    }
    const hoy = e.target.closest("[data-hoy]");
    if (hoy) {
      Object.assign(st, {
        mode: "cal",
        ym: curYM(),
        day: td,
        dt: hoy.dataset.hoy,
      });
      viewReservas(el).then(() => {
        const p = $("[data-dayp]", el);
        if (p) mostrarDia(p);
      });
      return;
    }
    const m = e.target.closest("[data-mode]");
    if (m) {
      st.mode = m.dataset.mode;
      viewReservas(el);
      return;
    }
    const s = e.target.closest("[data-rs]");
    if (s) {
      st.sede = s.dataset.rs;
      viewReservas(el);
      return;
    }
    if (e.target.closest("[data-newr]"))
      openForm("reservas", null, {
        sede,
        preset: { fRec: st.day >= td ? st.day : td },
      });
  };
}

export { viewReservas };
