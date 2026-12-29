import { perezosa } from "../../app/perezosas.js";
import { ROUTES } from "../../app/routes.js";
import { bySede, load, loadMotos, staffName } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  debounce,
  esc,
  fd,
  fmtN,
  money,
  norm,
  num,
  plateH,
  sedeN,
  today,
} from "../../core/utils.js";
import { CT_COLR, ctEst, ctL2 } from "./documentos.js";
import { ctFicha } from "./ficha.js";
import { inFicha, inForm } from "./inspecciones.js";
import { ctLiquidar } from "./liquidacion.js";
import { ctTot } from "./modulo.js";
import {
  ctCambN,
  ctEstPill,
  ctGen,
  ctRecordar,
  ctReporte,
} from "./recordatorios-y-recibos.js";
import { csvExport } from "../../ui/list.js";

const ctNuevo = perezosa(() => import("./nuevo.js"), "ctNuevo");

/* ---------- ESPACIO DE TRABAJO ---------- */
async function viewContratos(el) {
  el.innerHTML = '<div class="spin"></div>';
  await Promise.all([
    load("contratos"),
    load("reservas"),
    loadMotos(),
    load("inspecciones"),
    lvl("ingresos") >= 1 ? load("ingresos") : null,
  ]);
  const st = S.params.ct || (S.params.ct = { tab: "tab", q: "" });
  if (!["tab", "lista", "insp", "rep"].includes(st.tab)) st.tab = "tab";
  const can = lvl("contratos") >= 2,
    canI = lvl("inspecciones") >= 2;
  const td = today();
  const all = bySede(S.cache.contratos || []).map((r) => ({
    r,
    e: ctEst(r),
    t: ctTot(r.data),
  }));
  const by = (k) => all.filter((x) => x.e.k === k);
  const porEnt = by("Por entregar"),
    enCurso = all.filter((x) => ["Abierto", "Vencido"].includes(x.e.k)),
    venc = by("Vencido"),
    hoy = enCurso.filter((x) => x.r.data.fRetorno === td),
    liq = by("Por liquidar"),
    pend = all.filter(
      (x) => x.e.k === "Pago pendiente" || (x.e.pend && !x.e.cerrado),
    );
  const resHoy = bySede(S.cache.reservas || []).filter(
    (r) =>
      r.data.estado === "Confirmada" &&
      r.data.fRec === td &&
      !r.data.contratoId,
  );
  const insLib = bySede(S.cache.inspecciones || []).filter(
    (x) => !x.data.contratoId,
  );
  const cobHoy = (S.cache.ingresos || [])
    .filter((i) => i.data.contratoId && i.data.fecha === td)
    .reduce((s, i) => s + num(i.data.total), 0);
  let h = `<div class="ctw"><div class="hero"><h2>${T("Contratos de alquiler", "Rental contracts")}</h2><p>${T("Documentación, entrega, devolución y liquidación de cada alquiler en un solo lugar. Todo se sincroniza con Reservas, Ventas e ingresos, Depósitos, Daños, Clientes y la hoja de vida de cada moto.", "All rental stages in one place, synced with the whole system.")}</p>
   <div class="hact">${can ? `<button class="btn pri" data-new>${ic("plus", 16)} ${T("Nuevo contrato", "New contract")}</button>` : ""}${canI ? `<button class="btn ghost2" data-ins="Salida">${ic("check", 15)} ${T("Inspección de entrega", "Delivery inspection")}</button><button class="btn ghost2" data-ins="Entrada">${ic("check", 15)} ${T("Inspección de devolución", "Return inspection")}</button>` : ""}<span style="flex:1"></span><span class="small" style="color:#c9c9cf;align-self:center">${T("Cobrado hoy", "Collected today")} <b style="color:#fff">${money(cobHoy)}</b></span></div></div>
   <div class="kp">${[
     [
       T("Reservas para hoy", "Bookings today"),
       resHoy.length,
       "#6b6b72",
       "tab",
     ],
     [T("Por entregar", "To deliver"), porEnt.length, "#2463ce", "lista|ent"],
     [T("En alquiler", "On rent"), enCurso.length, "#147645", "lista|curso"],
     [T("Regresan hoy", "Due today"), hoy.length, "#0b0b0b", "lista|hoy"],
     [T("Atrasados", "Overdue"), venc.length, "#d3121b", "lista|venc"],
     [
       T("Por liquidar / saldo", "To settle / due"),
       liq.length + pend.filter((x) => x.e.cerrado).length,
       "#955b00",
       "lista|liq",
     ],
   ]
     .map(
       ([l, n, c, tb]) =>
         `<div data-goto="${tb}"><div class="n" style="color:${n ? c : "#737373"}">${n}</div><div class="l"><span class="dot" style="background:${c}"></span>${l}</div></div>`,
     )
     .join("")}</div>
   <div class="nav">${[
     ["tab", T("Tablero del día", "Today board")],
     ["lista", T("Contratos", "Contracts") + ` (${all.length})`],
     [
       "insp",
       T("Inspecciones", "Inspections") +
         (insLib.length
           ? ` · ${insLib.length} ${T("sin vincular", "unlinked")}`
           : ""),
     ],
     ["rep", T("Reportes", "Reports")],
   ]
     .map(
       ([k, l]) =>
         `<button data-tab="${k}" class="${st.tab === k ? "on" : ""}">${l}</button>`,
     )
     .join("")}</div><div data-body></div></div>`;
  el.innerHTML = h;
  const body = $("[data-body]", el);
  const card = (x, acts) => {
    const d = x.r.data;
    return `<div class="cc" data-ct="${x.r.id}" style="border-left-color:${CT_COLR[x.e.k]}"><div class="t">${plateH(d.placa)}<span class="small b" style="color:${CT_COLR[x.e.k]}">${esc(d.numero)}</span></div><div class="nm">${esc(d.cliente)}</div><div class="mt">${esc(d.modelo || "")}</div><div class="mt">${fd(d.fSalida)} ${esc(d.hSalida || "")} → <b>${fd(d.fRetorno)} ${esc(d.hRetorno || "")}</b></div>${x.t.saldo > 0.5 ? `<div class="mt r">${T("Saldo", "Balance")} ${money(x.t.saldo)}</div>` : ""}${acts ? `<div class="ac">${acts}</div>` : ""}</div>`;
  };
  if (st.tab === "tab") {
    const col = (t, arr, html, emp) =>
      `<div class="col"><h3><span>${t}</span><span class="muted">${arr.length}</span></h3>${arr.length ? html : `<div class="empty2">${emp}</div>`}</div>`;
    body.innerHTML = `<div class="cols">${col(T("Por entregar", "To deliver"), [...resHoy, ...porEnt], resHoy.map((r) => `<div class="cc" style="border-left-color:#6b6b72;cursor:default"><div class="t">${plateH(r.data.placa)}<span class="small muted">${T("Reserva", "Booking")}</span></div><div class="nm">${esc(r.data.cliente)}</div><div class="mt">${esc(r.data.hRec || "")} → ${fd(r.data.fDev)} ${esc(r.data.hDev || "")}</div>${can ? `<div class="ac"><button class="btn sm pri" data-fromres="${r.id}">${T("Crear contrato", "Create contract")}</button></div>` : ""}</div>`).join("") + porEnt.map((x) => card(x, canI ? `<button class="btn sm dark" data-qins="Salida|${x.r.id}">${T("Inspección y entrega", "Inspect & deliver")}</button>` : "")).join(""), T("Nada pendiente por entregar", "Nothing to deliver"))}
      ${col(
        T("En alquiler", "On rent"),
        enCurso.filter((x) => x.r.data.fRetorno !== td && x.e.k !== "Vencido"),
        enCurso
          .filter((x) => x.r.data.fRetorno !== td && x.e.k !== "Vencido")
          .sort((a, b) =>
            String(a.r.data.fRetorno).localeCompare(String(b.r.data.fRetorno)),
          )
          .slice(0, 30)
          .map((x) => card(x))
          .join(""),
        T("Sin motos en alquiler", "No bikes on rent"),
      )}
      ${col(
        T("Regresan hoy", "Due today"),
        [...hoy.filter((x) => x.e.k !== "Vencido")],
        hoy
          .filter((x) => x.e.k !== "Vencido")
          .map((x) =>
            card(
              x,
              (canI
                ? `<button class="btn sm dark" data-qins="Entrada|${x.r.id}">${T("Recibir moto", "Receive")}</button>`
                : "") +
                (x.r.data.cel
                  ? `<button class="btn sm" data-rem="${x.r.id}|regreso">WhatsApp</button>`
                  : ""),
            ),
          )
          .join(""),
        T("Ninguna regresa hoy", "None due today"),
      )}
      ${col(T("Atrasados y por liquidar", "Overdue & to settle"), [...venc, ...liq], venc.map((x) => card(x, (canI ? `<button class="btn sm dark" data-qins="Entrada|${x.r.id}">${T("Recibir moto", "Receive")}</button>` : "") + (x.r.data.cel ? `<button class="btn sm" data-rem="${x.r.id}|atraso">${T("Avisar", "Notify")}</button>` : ""))).join("") + liq.map((x) => card(x, can ? `<button class="btn sm pri" data-qliq="${x.r.id}">${T("Liquidar", "Settle")}</button>` : "")).join(""), T("Todo al día", "All on track"))}</div>`;
  } else if (st.tab === "lista") {
    const tabs = {
      todos: all,
      abiertos: all.filter((x) => !x.e.cerrado && x.e.k !== "Anulado"),
      curso: enCurso,
      ent: porEnt,
      hoy,
      venc,
      liq: [...liq, ...pend.filter((x) => x.e.cerrado)],
      cerr: all.filter((x) => x.e.cerrado),
      anul: by("Anulado"),
      camb: all.filter((x) => (x.r.data.cambios || []).length),
    };
    st.f = tabs[st.f] ? st.f : "todos";
    const q = norm(st.q);
    const rows = (tabs[st.f] || all)
      .filter(
        (x) =>
          !q ||
          norm(
            [
              x.r.data.numero,
              x.r.data.placa,
              x.r.data.cliente,
              x.r.data.cel,
              x.r.data.doc,
              ...(x.r.data.cambios || []).map((c) => c.de),
            ].join(" "),
          ).includes(q),
      )
      .sort((a, b) =>
        String(b.r.data.fSalida + b.r.data.hSalida).localeCompare(
          String(a.r.data.fSalida + a.r.data.hSalida),
        ),
      );
    body.innerHTML = `<div class="toolbar"><div class="search">${ic("search")}<input data-q placeholder="${T("Contrato, placa, cliente, teléfono, documento…", "Search…")}" value="${esc(st.q)}"></div><select data-f>${[
      ["todos", T("Todos", "All")],
      ["abiertos", T("Abiertos (sin cerrar)", "Open (not closed)")],
      ["curso", T("Activos · moto en alquiler", "Active · on rent")],
      ["ent", T("Por entregar", "To deliver")],
      ["hoy", T("Regresan hoy", "Due today")],
      ["venc", T("Atrasados", "Overdue")],
      ["liq", T("Por liquidar / con saldo", "To settle / due")],
      ["cerr", T("Cerrados", "Closed")],
      ["anul", T("Anulados", "Void")],
      ["camb", T("Con cambio de moto", "With bike change")],
    ]
      .map(
        ([k, l]) =>
          `<option value="${k}" ${st.f === k ? "selected" : ""}>${l} (${tabs[k].length})</option>`,
      )
      .join(
        "",
      )}</select><div class="sp"></div><button class="btn sm" data-csv>${ic("dl", 15)} CSV</button></div>
    ${
      rows.length
        ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Contrato", "Contract")}</th><th>${T("Estado", "Status")}</th><th>${T("Moto", "Bike")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Salida", "Out")}</th><th>${T("Regreso", "Due")}</th><th class="num">${T("Total", "Total")}</th><th class="num">${T("Saldo", "Balance")}</th><th>${T("Sede", "Loc.")}</th></tr></thead><tbody>${rows
            .map((x) => {
              const d = x.r.data;
              return `<tr data-ct="${x.r.id}"><td><b>${esc(d.numero)}</b></td><td class="nw">${ctEstPill(x.e)}</td><td>${plateH(d.placa)}<div class="small muted">${esc(d.modelo || "")}</div>${ctCambN(d)}</td><td><b>${esc(d.cliente)}</b><div class="small muted">${esc(d.cel || "")}</div></td><td class="nw small">${fd(d.fSalida)} ${esc(d.hSalida || "")}</td><td class="nw small">${fd(d.fRetorno)} ${esc(d.hRetorno || "")}${d.fEntrada ? `<div class="muted">${T("Entró", "In")} ${fd(d.fEntrada)} ${esc(d.hEntrada || "")}</div>` : ""}</td><td class="num">${money(x.t.total)}</td><td class="num ${x.t.saldo > 0.5 ? "r" : ""}">${money(x.t.saldo)}</td><td class="small">${esc(sedeN(x.r.sede))}</td></tr>`;
            })
            .join("")}</tbody></table></div>`
        : `<div class="card empty"><h3>${T("No hay contratos en esta vista", "No contracts")}</h3></div>`
    }`;
    const qi = $("[data-q]", body);
    qi.oninput = debounce(() => {
      st.q = qi.value;
      viewContratos(el).then(() => {
        const n2 = $("[data-q]", el);
        if (n2) {
          n2.focus();
          n2.setSelectionRange(n2.value.length, n2.value.length);
        }
      });
    }, 300);
    $("[data-f]", body).onchange = (e) => {
      st.f = e.target.value;
      viewContratos(el);
    };
    const cs = $("[data-csv]", body);
    if (cs)
      cs.onclick = () =>
        csvExport(
          "contratos",
          [
            { k: "numero", l: ["Contrato", "Contract"] },
            { k: "placa", l: ["Placa", "Plate"] },
            { k: "modelo", l: ["Moto", "Bike"] },
            { k: "cliente", l: ["Cliente", "Customer"] },
            { k: "doc", l: ["Documento", "ID"] },
            { k: "cel", l: ["Celular", "Phone"] },
            { k: "fSalida", l: ["Salida", "Out"] },
            { k: "fRetorno", l: ["Regreso", "Due"] },
            { k: "fEntrada", l: ["Entrada", "In"] },
            {
              k: "_g",
              l: ["Estado general", "General status"],
              csv: (r) => ctGen(ctEst(r)).k,
            },
            {
              k: "_e",
              l: ["Estado", "Status"],
              csv: (r) => ctL2(ctEst(r).k),
            },
            {
              k: "_cm",
              l: ["Cambios de moto", "Bike changes"],
              csv: (r) =>
                (r.data.cambios || [])
                  .map(
                    (c) =>
                      `${c.fecha || ""} ${c.de}→${c.a} (${c.motivo || ""}${c.detalle || c.nota ? ": " + (c.detalle || c.nota) : ""})`,
                  )
                  .join(" | "),
            },
            {
              k: "_t",
              l: ["Total", "Total"],
              csv: (r) => ctTot(r.data).total,
            },
            {
              k: "_s",
              l: ["Saldo", "Balance"],
              csv: (r) => ctTot(r.data).saldo,
            },
          ],
          rows.map((x) => x.r),
        );
  } else if (st.tab === "insp") {
    const L = bySede(S.cache.inspecciones || [])
      .slice()
      .sort((a, b) =>
        String(b.data.fecha + b.data.hora).localeCompare(
          String(a.data.fecha + a.data.hora),
        ),
      );
    body.innerHTML = `${insLib.length ? `<div class="notice amber" style="margin-bottom:10px">${ic("alert")}<div>${insLib.length} ${T("inspección(es) sin contrato. Ábrelas para vincularlas cuando el contrato esté listo.", "unlinked inspection(s).")}</div></div>` : ""}${
      L.length
        ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Tipo", "Type")}</th><th>${T("Moto", "Bike")}</th><th>${T("Km / combustible", "Km / fuel")}</th><th>${T("Novedades", "Issues")}</th><th>${T("Contrato", "Contract")}</th><th>${T("Inspector", "Inspector")}</th></tr></thead><tbody>${L.map(
            (x) => {
              const d = x.data;
              const nv =
                Object.values(d.chk || {}).filter((v) => v.v === "mal").length +
                (d.danos || []).length;
              return `<tr data-in="${x.id}"><td class="nw">${fd(d.fecha)} ${esc(d.hora || "")}</td><td><span class="pill ${d.tipo === "Salida" ? "blue" : "amber"}">${d.tipo === "Salida" ? T("Entrega", "Delivery") : T("Devolución", "Return")}</span></td><td>${plateH(d.placa)}<div class="small muted">${esc(d.modelo || "")}</div></td><td class="small">${fmtN(d.km)} · ${esc(d.comb || "")}</td><td>${nv ? `<span class="pill amber">${nv}</span>` : `<span class="small" style="color:var(--green)">✓</span>`}</td><td>${d.contratoId ? `<b>${esc(d.numero || "")}</b><div class="small muted">${esc(d.cliente || "")}</div>` : `<span class="pill red">${T("Sin vincular", "Unlinked")}</span>`}</td><td class="small">${esc(staffName(d.inspector))}</td></tr>`;
            },
          ).join("")}</tbody></table></div>`
        : `<div class="card empty"><h3>${T("Aún no hay inspecciones", "No inspections yet")}</h3></div>`
    }`;
  } else if (st.tab === "rep") {
    body.innerHTML = "<div data-crep></div>";
    ctReporte($("[data-crep]", body), all);
  }
  el.onclick = (e) => {
    const q = (s) => e.target.closest(s);
    const rm = q("[data-rem]");
    if (rm) {
      e.stopPropagation();
      const [cid, tp] = rm.dataset.rem.split("|");
      const rr = (S.cache.contratos || []).find((x) => x.id === cid);
      if (rr) ctRecordar(rr, tp);
      return;
    }
    const qi = q("[data-qins]");
    if (qi) {
      e.stopPropagation();
      const [tp, cid] = qi.dataset.qins.split("|");
      return inForm({
        tipo: tp,
        contrato: (S.cache.contratos || []).find((x) => x.id === cid),
      });
    }
    const ql = q("[data-qliq]");
    if (ql) {
      e.stopPropagation();
      return ctLiquidar(ql.dataset.qliq);
    }
    const tb = q("[data-tab]");
    if (tb) {
      st.tab = tb.dataset.tab;
      return viewContratos(el);
    }
    const gt = q("[data-goto]");
    if (gt) {
      const [tb2, f2] = gt.dataset.goto.split("|");
      st.tab = tb2;
      if (f2) {
        st.f = f2;
        st.q = "";
      }
      return viewContratos(el);
    }
    if (q("[data-new]")) return ctNuevo();
    const ins = q("[data-ins]");
    if (ins) return inForm({ tipo: ins.dataset.ins });
    const fr = q("[data-fromres]");
    if (fr) {
      e.stopPropagation();
      return ctNuevo(fr.dataset.fromres);
    }
    const it = q("tr[data-in]");
    if (it) return inFicha(it.dataset.in);
    const c = q("[data-ct]");
    if (c && !q("button,a,select,input")) return ctFicha(c.dataset.ct);
    const rmm = q("[data-rm]");
    if (rmm) return;
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installContratosVista() {
  (function () {
    ROUTES.contratos.mods = ["contratos", "reservas", "inspecciones"];
    ROUTES.contratos.show = () =>
      lvl("contratos") >= 1 || lvl("inspecciones") >= 1;
  })();
}

export { viewContratos, installContratosVista };
