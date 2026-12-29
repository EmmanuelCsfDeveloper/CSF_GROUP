import { render } from "../../app/shell.js";
import { renderFiles } from "../../core/attachments.js";
import {
  delRec,
  load,
  loadStaff,
  saveRec,
  staffName,
} from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  $$,
  errMsg,
  esc,
  fd,
  fmtN,
  mIn,
  money,
  moneyFmt,
  norm,
  num,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { statusPill, sumL } from "../../domain/pagos.js";
import { GRUPO_EMP, VIAJE_CATS, VIAJE_COL } from "./modulo.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { csvExport } from "../../ui/list.js";
import { confirmBox, modal } from "../../ui/modal.js";

function viajeTot(v) {
  const gs = (S.cache.viajegasto || []).filter((g) => g.ref === v.id);
  const gast = gs.reduce((s, g) => s + num(g.data.valor), 0);
  const pres = sumL(v.data.presupuesto);
  const ant = sumL(v.data.anticipos);
  const conAnt = gs
    .filter((g) => g.data.pagadoCon === "Anticipo del viaje")
    .reduce((s, g) => s + num(g.data.valor), 0);
  const reemb = gs
    .filter((g) => /reembolsar/.test(g.data.pagadoCon || ""))
    .reduce((s, g) => s + num(g.data.valor), 0);
  return { gs, gast, pres, ant, conAnt, reemb, saldoAnt: ant - conAnt };
}

async function viewViajes(el) {
  await Promise.all([load("viajes"), load("viajegasto"), loadStaff()]);
  const st = S.params.vj || (S.params.vj = { trip: null, f: "act" });
  const all = S.cache.viajes || [];
  if (st.trip) {
    const v = all.find((x) => x.id === st.trip);
    if (v) return viajeDetalle(el, v);
    st.trip = null;
  }
  const tabs = [
    [
      "act",
      T("Activos y por distribuir", "Active & to allocate"),
      (d) => !["Distribuido", "Cancelado"].includes(d.estado),
    ],
    ["done", T("Distribuidos", "Allocated"), (d) => d.estado === "Distribuido"],
    ["all", T("Todos", "All"), () => true],
  ];
  const rows = all
    .filter((v) => tabs.find((t) => t[0] === st.f)[2](v.data))
    .sort((a, b) =>
      String(b.data.fInicio).localeCompare(String(a.data.fInicio)),
    );
  const pend = all.filter((v) => v.data.estado === "Finalizado");
  let h = `<div class="page-h"><div><p>${T("Registro y presupuesto de los viajes de trabajo del personal. Estos gastos se llevan aparte: no afectan los gastos de ninguna sede hasta que, al finalizar el viaje, decidas cómo repartirlos entre las sedes o empresas del grupo.", "Budget and log of staff business trips. These expenses are kept separate: they do not affect any location until, once the trip ends, you decide how to split them among locations or group companies.")}</p></div>${lvl("viajes") >= 2 ? `<button class="btn pri" data-nv>${ic("plus", 16)} ${T("Nuevo viaje", "New trip")}</button>` : ""}</div>`;
  if (pend.length)
    h += `<div class="notice">${ic("alert")}<div>${pend.length} ${T("viaje(s) finalizado(s) pendiente(s) de distribuir el gasto.", "finished trip(s) pending expense allocation.")}</div></div>`;
  h += `<div class="tabs">${tabs.map((t) => `<button data-f="${t[0]}" class="${st.f === t[0] ? "on" : ""}">${t[1]} <span class="muted small">${all.filter((v) => t[2](v.data)).length}</span></button>`).join("")}</div>`;
  if (!rows.length)
    h += `<div class="card empty"><h3>${T("Sin viajes en esta lista", "No trips in this list")}</h3>${lvl("viajes") >= 2 ? T("Crea el primero con “Nuevo viaje”.", "Create the first one with “New trip”.") : ""}</div>`;
  else
    h += `<div class="grid g3">${rows
      .map((v) => {
        const d = v.data,
          t = viajeTot(v);
        const pct = t.pres ? Math.min(100, (t.gast / t.pres) * 100) : 0;
        const over = t.pres && t.gast > t.pres;
        return `<div class="card kpi" data-trip="${v.id}" style="cursor:pointer"><div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px">${statusPill(d.estado, VIAJE_COL)}<span class="pill">${esc(d.destino || "")}</span></div><div class="b" style="font-size:16px">${esc(d.nombre)}</div><div class="small muted">${fd(d.fInicio)}${d.fFin ? " → " + fd(d.fFin) : ""} · ${(d.viajeros || []).length} ${T("viajero(s)", "traveler(s)")}</div><div class="v ${over ? "r" : ""}">${money(t.gast)}</div><div class="s">${t.pres ? `${T("de", "of")} ${money(t.pres)} ${T("presupuestado", "budgeted")} · ${Math.round((t.gast / t.pres) * 100)}%` : T("Sin presupuesto", "No budget")}</div>${t.pres ? `<div class="bar ${over ? "" : "ok"}" style="margin-top:6px"><i style="width:${pct}%"></i></div>` : ""}</div>`;
      })
      .join("")}</div>`;
  el.innerHTML = h;
  el.onclick = (e) => {
    const f = e.target.closest("[data-f]");
    if (f) {
      st.f = f.dataset.f;
      viewViajes(el);
      return;
    }
    if (e.target.closest("[data-nv]"))
      return openForm("viajes", null, {
        onSaved: (r) => {
          st.trip = r.id;
          render();
        },
      });
    const t = e.target.closest("[data-trip]");
    if (t) {
      st.trip = t.dataset.trip;
      viewViajes(el);
    }
  };
}

async function viajeDetalle(el, v) {
  const d = v.data,
    t = viajeTot(v),
    st = S.params.vj,
    can2 = lvl("viajes") >= 2;
  const byCat = {};
  for (const c of VIAJE_CATS) byCat[c] = { p: 0, g: 0 };
  for (const p of d.presupuesto || []) {
    const c = p.categoria || "Otros";
    (byCat[c] = byCat[c] || { p: 0, g: 0 }).p += num(p.valor);
  }
  for (const g of t.gs) {
    const c = g.data.categoria || "Otros";
    (byCat[c] = byCat[c] || { p: 0, g: 0 }).g += num(g.data.valor);
  }
  const cats = Object.entries(byCat).filter(([k, x]) => x.p || x.g);
  const gs = t.gs
    .slice()
    .sort((a, b) => String(a.data.fecha).localeCompare(String(b.data.fecha)));
  let h = `<div class="toolbar"><button class="btn sm" data-back>‹ ${T("Viajes", "Trips")}</button><h2 style="margin:0 6px">${esc(d.nombre)}</h2>${statusPill(d.estado, VIAJE_COL)}<div class="sp"></div>${can2 && d.estado !== "Distribuido" ? `<button class="btn pri" data-ng>${ic("plus", 15)} ${T("Registrar gasto del viaje", "Record trip expense")}</button>` : ""}${can2 ? `<button class="btn" data-ed>${ic("edit", 15)} ${T("Editar viaje", "Edit trip")}</button>` : ""}${isSuper() && d.estado === "Finalizado" ? `<button class="btn dark" data-dist>${ic("swap", 15)} ${T("Distribuir gasto", "Allocate expense")}</button>` : ""}${isSuper() && d.estado === "Distribuido" ? `<button class="btn danger" data-undo>${T("Revertir distribución", "Undo allocation")}</button>` : ""}${isSuper() ? `<button class="btn sm danger" data-del title="${T("Eliminar viaje", "Delete trip")}">${ic("trash", 15)}</button>` : ""}</div>
  <div class="small muted" style="margin:-6px 0 14px">${esc(d.destino || "")} · ${fd(d.fInicio)}${d.fFin ? " → " + fd(d.fFin) : ""}${d.responsable ? " · " + T("Responsable: ", "Lead: ") + esc(staffName(d.responsable)) : ""}</div>
  ${d.estado === "Finalizado" ? `<div class="notice">${ic("alert")}<div>${T("Viaje finalizado. Cuando decidas cómo repartir el gasto entre sedes o empresas, usa “Distribuir gasto”.", "Trip finished. When you decide how to split the expense among locations or companies, use “Allocate expense”.")}${isSuper() ? "" : " " + T("(Solo el super administrador puede distribuir.)", "(Only the super admin can allocate.)")}</div></div>` : ""}
  ${d.estado === "En curso" || d.estado === "Planeado" ? `<div class="notice blue">${ic("info")}<div>${T("Al terminar el viaje, cámbialo a estado “Finalizado” con “Editar viaje” para poder distribuir el gasto.", "When the trip ends, set it to “Finished” with “Edit trip” to allocate the expense.")}</div></div>` : ""}
  <div class="grid g4" style="margin-bottom:14px"><div class="card kpi"><div class="l">${T("Presupuesto", "Budget")}</div><div class="v">${money(t.pres)}</div></div><div class="card kpi ${t.pres && t.gast > t.pres ? "hot" : ""}"><div class="l">${T("Gastado", "Spent")}</div><div class="v">${money(t.gast)}</div><div class="s">${t.pres ? (t.gast > t.pres ? T("Excede en ", "Over by ") + money(t.gast - t.pres) : T("Disponible ", "Remaining ") + money(t.pres - t.gast)) : ""}</div></div><div class="card kpi"><div class="l">${T("Anticipos entregados", "Advances given")}</div><div class="v">${money(t.ant)}</div><div class="s">${t.ant ? (t.saldoAnt >= 0 ? T("Por legalizar / devolver: ", "To settle / return: ") + money(t.saldoAnt) : T("Gastado de más con anticipo: ", "Overspent from advance: ") + money(-t.saldoAnt)) : ""}</div></div><div class="card kpi ${t.reemb ? "hot" : ""}"><div class="l">${T("Reembolsos a empleados", "Employee reimbursements")}</div><div class="v">${money(t.reemb)}</div></div></div>`;
  h += `<div class="grid g2" style="align-items:start;margin-bottom:14px"><div class="card pad"><h3 style="margin-bottom:10px">${T("Presupuesto vs. ejecutado", "Budget vs. actual")}</h3>${cats.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Concepto", "Item")}</th><th class="num">${T("Presupuesto", "Budget")}</th><th class="num">${T("Gastado", "Spent")}</th><th class="num">${T("Diferencia", "Difference")}</th></tr></thead><tbody>${cats.map(([k, x]) => `<tr style="cursor:default"><td>${esc(tr(k))}</td><td class="num">${money(x.p)}</td><td class="num">${money(x.g)}</td><td class="num ${x.g > x.p ? "r" : ""}">${money(x.p - x.g)}</td></tr>`).join("")}</tbody><tfoot><tr><td>Total</td><td class="num">${money(t.pres)}</td><td class="num">${money(t.gast)}</td><td class="num ${t.gast > t.pres ? "r" : ""}">${money(t.pres - t.gast)}</td></tr></tfoot></table></div>` : `<p class="muted small">${T("Agrega el presupuesto con “Editar viaje”.", "Add the budget with “Edit trip”.")}</p>`}</div>
  <div class="card pad"><h3 style="margin-bottom:10px">${T("Viajeros y anticipos", "Travelers & advances")}</h3>${(d.viajeros || []).length ? (d.viajeros || []).map((x) => `<div class="small" style="padding:3px 0"><b>${esc(x.nombre)}</b>${x.cargo ? " · " + esc(x.cargo) : ""}${x.empresa ? " · " + esc((GRUPO_EMP.find((e) => e[0] === x.empresa) || [0, x.empresa])[1]) : ""}</div>`).join("") : `<p class="muted small">${T("Sin viajeros registrados.", "No travelers recorded.")}</p>`}${(d.anticipos || []).length ? `<div class="small b" style="margin-top:10px">${T("Anticipos", "Advances")}</div>` + (d.anticipos || []).map((a) => `<div class="small" style="padding:2px 0">${fd(a.fecha)} · ${money(a.valor)} · ${esc(a.a || "")} ${a.medio ? "· " + esc(tr(a.medio)) : ""}</div>`).join("") : ""}${d.motivo ? `<div class="small b" style="margin-top:10px">${T("Motivo", "Purpose")}</div><div class="small" style="white-space:pre-wrap">${esc(d.motivo)}</div>` : ""}</div></div>`;
  h += `<div class="card pad" style="margin-bottom:14px"><div class="toolbar" style="margin-bottom:8px"><h3>${T("Gastos del viaje", "Trip expenses")} (${gs.length})</h3><div class="sp"></div><button class="btn sm" data-csv>${ic("dl", 15)} CSV</button></div>${gs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Concepto", "Item")}</th><th>${T("Descripción", "Description")}</th><th>${T("Proveedor", "Supplier")}</th><th>${T("Pagado con", "Paid with")}</th><th>${T("Viajero", "Traveler")}</th><th class="num">${T("Valor", "Amount")}</th></tr></thead><tbody>${gs.map((g) => `<tr data-g="${g.id}"><td class="nw">${fd(g.data.fecha)}</td><td>${esc(tr(g.data.categoria))}</td><td>${esc(g.data.concepto || "")}</td><td class="small">${esc(g.data.proveedor || "")}</td><td class="small">${esc(tr(g.data.pagadoCon || ""))}</td><td class="small">${esc(g.data.viajero || "")}</td><td class="num">${money(g.data.valor)}</td></tr>`).join("")}</tbody><tfoot><tr><td colspan="6">Total</td><td class="num">${money(t.gast)}</td></tr></tfoot></table></div>` : `<p class="muted small" style="margin:0">${T("Aún no hay gastos. Registra tiquetes, hospedaje, alimentación y demás con su soporte.", "No expenses yet. Record airfare, lodging, meals and more with their receipt.")}</p>`}</div>`;
  if ((d.distribucion || []).length)
    h += `<div class="card pad" style="margin-bottom:14px"><h3 style="margin-bottom:10px">${T("Distribución del gasto", "Expense allocation")} ${d.fDistribucion ? `<span class="small muted">· ${fd(d.fDistribucion)}</span>` : ""}</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Sede / empresa", "Location / company")}</th><th class="num">%</th><th class="num">${T("Valor", "Amount")}</th><th>${T("Fecha de cargue", "Posting date")}</th><th>${T("Cargado a Gastos y costos", "Posted to Expenses")}</th></tr></thead><tbody>${d.distribucion.map((x) => `<tr style="cursor:default"><td>${esc((GRUPO_EMP.find((e) => e[0] === x.destino) || [0, x.destino])[1])}</td><td class="num">${x.pct ? fmtN(x.pct) + "%" : ""}</td><td class="num">${money(x.valor)}</td><td>${fd(x.fecha)}</td><td>${x.gastoId ? `<span class="pill green">${T("Sí", "Yes")}</span>` : `<span class="pill">${T("Registro interno", "Internal record")}</span>`}</td></tr>`).join("")}</tbody></table></div></div>`;
  h += `<div class="card pad"><h3 style="margin-bottom:10px">${ic("file")} ${T("Documentos del viaje (itinerario, reservas, informe)", "Trip documents (itinerary, bookings, report)")}</h3><div data-files></div></div>`;
  el.innerHTML = h;
  renderFiles($("[data-files]", el), "viajes/" + v.id, {
    canUpload: can2,
  });
  const reload = () =>
    viajeDetalle(el, (S.cache.viajes || []).find((x) => x.id === v.id) || v);
  el.onclick = async (e) => {
    if (e.target.closest("[data-back]")) {
      st.trip = null;
      return viewViajes(el);
    }
    if (e.target.closest("[data-ng]"))
      return openForm("viajegasto", null, {
        preset: { viajeId: v.id },
        onSaved: () => reload(),
      });
    if (e.target.closest("[data-ed]"))
      return openForm("viajes", v, { onSaved: () => reload() });
    if (e.target.closest("[data-dist]"))
      return viajeDistribuir(v, t, () => reload());
    if (e.target.closest("[data-csv]"))
      return csvExport(
        "viaje_" + norm(d.nombre).replace(/\W+/g, "_"),
        [
          { k: "fecha", l: ["Fecha", "Date"] },
          { k: "categoria", l: ["Concepto", "Item"] },
          { k: "concepto", l: ["Descripción", "Description"] },
          { k: "proveedor", l: ["Proveedor", "Supplier"] },
          { k: "nfactura", l: ["Factura", "Invoice"] },
          { k: "pagadoCon", l: ["Pagado con", "Paid with"] },
          { k: "viajero", l: ["Viajero", "Traveler"] },
          { k: "valor", l: ["Valor", "Amount"] },
        ],
        gs,
      );
    if (e.target.closest("[data-undo]")) {
      if (
        !(await confirmBox(
          T(
            "Se eliminarán los registros que la distribución creó en Gastos y costos y el viaje volverá a “Finalizado”. ¿Continuar?",
            "The entries the allocation created in Expenses will be deleted and the trip will return to “Finished”. Continue?",
          ),
        ))
      )
        return;
      try {
        for (const x of d.distribucion || [])
          if (x.gastoId) {
            await delRec("gastos", x.gastoId);
          }
        const nd = Object.assign({}, d, {
          estado: "Finalizado",
          distribucion: [],
          fDistribucion: "",
        });
        await saveRec("viajes", v, nd, null, null);
        delete S.cache.gastos;
        toast(T("Distribución revertida", "Allocation undone"));
        reload();
      } catch (err) {
        toast(errMsg(err), 1);
      }
      return;
    }
    if (e.target.closest("[data-del]")) {
      if (
        !(await confirmBox(
          T(
            `¿Eliminar el viaje “${esc(d.nombre)}” y sus ${t.gs.length} gastos registrados? ${(d.distribucion || []).some((x) => x.gastoId) ? "Los registros ya cargados a Gastos y costos se conservan." : ""}`,
            `Delete trip “${esc(d.nombre)}” and its ${t.gs.length} expenses?`,
          ),
        ))
      )
        return;
      try {
        for (const g of t.gs) await delRec("viajegasto", g.id);
        await delRec("viajes", v.id);
        st.trip = null;
        toast(T("Viaje eliminado", "Trip deleted"));
        viewViajes(el);
      } catch (err) {
        toast(errMsg(err), 1);
      }
      return;
    }
    const g = e.target.closest("tr[data-g]");
    if (g) {
      const r = S.cache.viajegasto.find((x) => x.id === g.dataset.g);
      S._afterDrawer = null;
      showDetail("viajegasto", r);
    }
  };
}

function viajeDistribuir(v, t, done) {
  const d = v.data;
  const total = t.gast;
  if (!total)
    return toast(
      T(
        "El viaje no tiene gastos registrados para distribuir.",
        "The trip has no expenses to allocate.",
      ),
      1,
    );
  const lineH = (x = {}) =>
    `<tr><td><select data-dst>${GRUPO_EMP.map((e) => `<option value="${e[0]}" ${x.destino === e[0] ? "selected" : ""}>${esc(e[1])}</option>`).join("")}</select></td><td style="width:80px"><input data-pct inputmode="decimal" value="${x.pct ?? ""}" style="text-align:right"></td><td style="width:150px"><input data-val data-money value="${x.valor ? mIn(x.valor) : ""}" style="text-align:right"></td><td style="width:150px"><input type="date" data-fe value="${x.fecha || d.fFin || today()}"></td><td style="width:80px;text-align:center"><input type="checkbox" data-cg ${x.cargar === false ? "" : "checked"} style="width:18px;height:18px;accent-color:var(--red)"></td><td style="width:34px"><button type="button" class="x" data-rm>${ic("x", 14)}</button></td></tr>`;
  const h = `<p class="muted" style="margin-top:0">${T("Total del viaje a distribuir:", "Trip total to allocate:")} <b>${money(total)}</b>. ${T("Reparte por porcentaje o por valor. Para las sedes de CSF Rentals puedes cargarlo a Gastos y costos en la fecha que elijas; para las demás empresas queda como registro interno.", "Split by percentage or amount. For CSF Rentals locations you can post it to Expenses on the date you choose; for other companies it stays as an internal record.")}</p>
  <div class="sub"><table><thead><tr><th>${T("Sede / empresa", "Location / company")}</th><th>%</th><th>${T("Valor", "Amount")}</th><th>${T("Fecha de cargue", "Posting date")}</th><th>${T("Cargar a gastos", "Post to expenses")}</th><th></th></tr></thead><tbody data-lines>${lineH({ destino: "MED", pct: 50, valor: Math.round(total / 2) })}${lineH({ destino: "BOG", pct: 50, valor: total - Math.round(total / 2) })}</tbody></table><div class="addrow"><button type="button" class="btn sm" data-add>${ic("plus", 14)} ${T("Agregar destino", "Add destination")}</button><span class="small b" data-sum></span></div></div>`;
  const m = modal(
    T("Distribuir gasto · ", "Allocate expense · ") + esc(d.nombre),
    h,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("check", 16)} ${T("Confirmar distribución", "Confirm allocation")}</button>`,
    },
  );
  const rows = () => $$("[data-lines] tr", m);
  const sum = () => {
    const s = rows().reduce((a, tr) => a + num($("[data-val]", tr).value), 0);
    const el = $("[data-sum]", m);
    el.textContent = `${T("Distribuido", "Allocated")}: ${money(s)} / ${money(total)}`;
    el.style.color = Math.abs(s - total) > 1 ? "var(--red)" : "var(--green)";
    rows().forEach((tr) => {
      const cg = $("[data-cg]", tr);
      const sd = ["MED", "BOG"].includes($("[data-dst]", tr).value);
      cg.disabled = !sd;
      if (!sd) cg.checked = false;
    });
    return s;
  };
  m.addEventListener("input", (e) => {
    const tr = e.target.closest("tr");
    if (e.target.matches("[data-pct]") && tr) {
      const v2 = Math.round((total * num(e.target.value)) / 100);
      $("[data-val]", tr).value = v2 ? v2.toLocaleString("es-CO") : "";
    }
    if (e.target.matches("[data-money]")) {
      moneyFmt(e.target, e);
      const n = num(e.target.value);
      if (tr)
        $("[data-pct]", tr).value = n
          ? Math.round((+n / total) * 10000) / 100
          : "";
    }
    sum();
  });
  m.addEventListener("change", sum);
  m.addEventListener("click", (e) => {
    if (e.target.closest("[data-add]")) {
      $("[data-lines]", m).insertAdjacentHTML(
        "beforeend",
        lineH({ destino: "CSF Compraventa" }),
      );
      sum();
    }
    const rm = e.target.closest("[data-rm]");
    if (rm && rows().length > 1) {
      rm.closest("tr").remove();
      sum();
    }
  });
  sum();
  /* Gastos ya cargados en un intento que falló a la mitad: al reintentar se actualizan */
  const hechos = [];
  $("[data-ok]", m).onclick = unaVez(async () => {
    const s = sum();
    if (Math.abs(s - total) > 1)
      return toast(
        T(
          "La suma distribuida debe ser igual al total del viaje.",
          "The allocated sum must equal the trip total.",
        ),
        1,
      );
    const lines = rows()
      .map((tr) => ({
        destino: $("[data-dst]", tr).value,
        pct: num($("[data-pct]", tr).value),
        valor: num($("[data-val]", tr).value),
        fecha: $("[data-fe]", tr).value || today(),
        cargar: $("[data-cg]", tr).checked,
      }))
      .filter((x) => x.valor > 0);
    if (lines.some((x) => x.cargar && !x.fecha))
      return toast(T("Indica la fecha de cargue", "Enter the posting date"), 1);
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    try {
      for (const [i, x] of lines.entries()) {
        if (x.cargar && ["MED", "BOG"].includes(x.destino)) {
          const g = await saveRec(
            "gastos",
            hechos[i] || null,
            {
              fecha: x.fecha,
              proveedor: ("VIAJE · " + d.nombre).toUpperCase(),
              tipo: "Viajes y viáticos",
              sinIva: x.valor,
              conIva: x.valor,
              referencia: `${d.nombre} · ${d.destino || ""}`.trim(),
              obs: `${T("Distribución del viaje empresarial", "Business trip allocation")} (${x.pct ? fmtN(x.pct) + "% · " : ""}${T("total del viaje", "trip total")} ${money(total)})`,
              viajeId: v.id,
              src: "viaje",
            },
            x.destino,
            null,
          );
          hechos[i] = g;
          x.gastoId = g.id;
        }
      }
      const nd = Object.assign({}, d, {
        estado: "Distribuido",
        distribucion: lines,
        fDistribucion: today(),
      });
      await saveRec("viajes", v, nd, null, null);
      delete S.cache.gastos;
      m.remove();
      toast(T("Gasto distribuido", "Expense allocated"));
      done && done();
    } catch (err) {
      btn.disabled = false;
      toast(errMsg(err), 1);
    }
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installViajesVista() {
  MODS.viajegasto.ref = (d) => d.viajeId;

  MODS.viajegasto.beforeSave = async (d, rec) => {
    if (!rec && d.nfactura) {
      const nf = norm(d.nfactura).replace(/[\s-]/g, "");
      const dup = (S.cache.viajegasto || []).find(
        (g) =>
          g.ref === d.viajeId &&
          norm(g.data.nfactura).replace(/[\s-]/g, "") === nf,
      );
      if (
        dup &&
        !(await confirmBox(
          T(
            `Este viaje ya tiene registrada la factura <b>${esc(d.nfactura)}</b> (${money(dup.data.valor)}, ${fd(dup.data.fecha)}). ¿Registrarla otra vez?`,
            `This trip already has invoice ${esc(d.nfactura)}. Register it again?`,
          ),
        ))
      )
        return false;
    }
    return d;
  };
}

export {
  viajeTot,
  viewViajes,
  viajeDetalle,
  viajeDistribuir,
  installViajesVista,
};
