import { load, loadStaff, staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl, myLoc } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  curYM,
  esc,
  fd,
  money,
  monthName,
  norm,
  num,
  sedeN,
} from "../../core/utils.js";
import { statusPill } from "../../domain/pagos.js";
import { cajaById, cajaSaldo, cajaSig } from "./modulo.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { csvExport } from "../../ui/list.js";

async function viewCaja(el) {
  await Promise.all([load("cajas"), load("caja"), loadStaff()]);
  const st = S.params.cj || (S.params.cj = { sel: null, month: curYM() });
  const so = (c) =>
    (c.sede === myLoc() ? "0" : c.sede === "MED" ? "1" : "2") +
    (c.data.activa === "No" ? "1" : "0") +
    (c.data.privada === "Sí" ? "1" : "0") +
    c.data.nombre;
  const cajas = (S.cache.cajas || [])
    .filter((c) => S.sede === "ALL" || c.sede === S.sede)
    .sort((a, b) => so(a).localeCompare(so(b)));
  if (!st.sel || !cajas.find((c) => c.id === st.sel))
    st.sel = cajas[0] ? cajas[0].id : null;
  const ym = curYM();
  let h = `<div class="page-h"><div><p>${T("Cada sede y cada responsable puede tener su propia caja menor con su capital. Las cajas marcadas con 🔒 solo las ven y editan los super administradores. Los gastos pagados “con caja menor” se descuentan solos de la caja que elijas.", "Each location and custodian can have its own petty cash box with its capital. Boxes marked 🔒 are visible and editable only by super admins. Expenses paid “with petty cash” are deducted from the box you choose.")}</p></div>${isSuper() ? `<button class="btn pri" data-newbox>${ic("plus", 16)} ${T("Nueva caja menor", "New petty cash box")}</button>` : ""}</div>`;
  if (!cajas.length) {
    el.innerHTML =
      h +
      `<div class="card empty"><h3>${T("No tienes cajas menores asignadas", "No petty cash boxes assigned to you")}</h3>${isSuper() ? T("Crea la primera con “Nueva caja menor”.", "Create the first one with “New petty cash box”.") : T("Pide al super administrador que te dé acceso a una caja.", "Ask the super admin to give you access to a box.")}</div>`;
    el.onclick = (e) => {
      if (e.target.closest("[data-newbox]")) openForm("cajas", null);
    };
    return;
  }
  h += `<div class="grid g4" style="margin-bottom:10px">${cajas
    .map((c) => {
      const d = c.data,
        s = cajaSaldo(c.id),
        cap = num(d.capital),
        pct = cap ? Math.max(0, Math.min(100, (s / cap) * 100)) : 0,
        low = cap && pct <= num(d.umbral || 20);
      const gm = (S.cache.caja || [])
        .filter(
          (r) =>
            r.data.cajaId === c.id &&
            r.data.tipo === "Egreso" &&
            String(r.data.fecha).startsWith(ym),
        )
        .reduce((a, r) => a + num(r.data.valor), 0);
      return `<div class="card kpi" style="cursor:pointer;${c.id === st.sel ? "outline:2px solid var(--black);outline-offset:-1px;" : ""}${d.activa === "No" ? "opacity:.55;" : ""}" data-box="${c.id}"><div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:4px"><span class="pill">${esc(sedeN(c.sede))}</span><span class="pill">${esc(tr(d.tipo || "Sede"))}</span>${d.privada === "Sí" ? `<span class="pill dark">🔒 ${T("Solo super admin", "Super admin only")}</span>` : ""}${d.activa === "No" ? `<span class="pill">${T("Inactiva", "Inactive")}</span>` : ""}</div><div class="b" style="font-size:15px">${esc(d.nombre)}</div><div class="small muted">${d.responsable ? esc(staffName(d.responsable)) : T("Sin responsable asignado", "No custodian")}</div><div class="v ${low || s < 0 ? "r" : ""}">${money(s)}</div><div class="s">${cap ? `${T("de", "of")} ${money(cap)} · ${Math.round(pct)}%` : T("Sin capital definido", "No capital set")}</div>${cap ? `<div class="bar ${low ? "" : "ok"}" style="margin-top:6px"><i style="width:${pct}%"></i></div>` : ""}<div class="s" style="margin-top:6px">${T("Gastado este mes", "Spent this month")}: <b>${money(gm)}</b></div></div>`;
    })
    .join("")}</div>`;
  const box = cajaById(st.sel);
  const d = box.data;
  const cap = num(d.capital);
  const all = (S.cache.caja || [])
    .filter((r) => r.data.cajaId === box.id)
    .sort((a, b) =>
      (String(a.data.fecha) + a.created_at).localeCompare(
        String(b.data.fecha) + b.created_at,
      ),
    );
  const months = [
    ...new Set(
      all
        .map((r) => String(r.data.fecha || "").slice(0, 7))
        .filter((x) => /^\d{4}-\d{2}$/.test(x))
        .concat([ym]),
    ),
  ]
    .sort()
    .reverse();
  const m = st.month;
  const rows = m ? all.filter((r) => String(r.data.fecha).startsWith(m)) : all;
  const ini = m ? cajaSaldo(box.id, m + "-01") : 0;
  const ing = rows
      .filter((r) => r.data.tipo === "Ingreso")
      .reduce((s, r) => s + num(r.data.valor), 0),
    egr = rows
      .filter((r) => r.data.tipo === "Egreso")
      .reduce((s, r) => s + num(r.data.valor), 0);
  const saldoAct = cajaSaldo(box.id);
  const can2 = lvl("caja") >= 2;
  h += `<div class="card pad"><div class="toolbar" style="margin-bottom:10px"><h2 style="margin-right:6px">${esc(d.nombre)}</h2>${d.privada === "Sí" ? `<span class="pill dark">🔒</span>` : ""}<select data-month class="inp"><option value="">${T("Todos los movimientos", "All entries")}</option>${months.map((x) => `<option value="${x}" ${x === m ? "selected" : ""}>${esc(monthName(x))}</option>`).join("")}</select><div class="sp"></div>
   ${can2 ? `<button class="btn pri" data-eg>${ic("cash", 15)} ${T("Registrar gasto", "Record expense")}</button><button class="btn" data-in>${ic("plus", 15)} ${T("Ingreso / fondeo", "Income / funding")}</button>` : ""}${can2 && cap && saldoAct < cap ? `<button class="btn" data-repo title="${T("Completa la caja hasta su capital", "Top up to capital")}">${ic("repeat", 15)} ${T("Reponer", "Replenish")} ${money(cap - saldoAct)}</button>` : ""}<button class="btn sm" data-csv>${ic("dl", 15)} CSV</button>${isSuper() ? `<button class="btn sm" data-editbox>${ic("edit", 15)} ${T("Editar caja", "Edit box")}</button>` : ""}</div>
   <div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${m ? T("Saldo inicial del mes", "Opening balance") : T("Capital asignado", "Assigned capital")}</div><div class="v">${money(m ? ini : cap)}</div></div><div class="card kpi"><div class="l">${T("Entradas", "Money in")}</div><div class="v">${money(ing)}</div></div><div class="card kpi"><div class="l">${T("Salidas", "Money out")}</div><div class="v">${money(egr)}</div></div><div class="card kpi ${(m ? ini + ing - egr : saldoAct) < 0 ? "hot" : ""}"><div class="l">${m ? T("Saldo al cierre", "Closing balance") : T("Saldo actual", "Current balance")}</div><div class="v">${money(m ? ini + ing - egr : saldoAct)}</div></div></div>`;
  if (!rows.length)
    h += `<div class="empty">${T("Sin movimientos en este periodo.", "No entries in this period.")}</div>`;
  else {
    let run = ini;
    h += `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Tipo", "Type")}</th><th>${T("Clasificación", "Category")}</th><th>${T("Concepto", "Concept")}</th><th>${T("Proveedor / recibe", "Payee")}</th><th>${T("Responsable", "Responsible")}</th><th class="num">${T("Entrada", "In")}</th><th class="num">${T("Salida", "Out")}</th><th class="num">${T("Saldo", "Balance")}</th></tr></thead><tbody>${rows
      .map((r) => {
        const x = r.data;
        run += cajaSig(r);
        return `<tr data-mv="${r.id}"><td class="nw">${fd(x.fecha)}</td><td>${statusPill(x.tipo, { Ingreso: "green", Egreso: "red" })}</td><td class="small">${esc(tr(x.clase || ""))}</td><td>${esc(x.concepto || "")}${x.gastoId ? ` <span class="pill" title="${T("Viene de Gastos y costos", "From Expenses")}">${T("gasto", "expense")}</span>` : ""}${x.ingresoId ? ` <span class="pill green" title="${T("Viene de Ventas e ingresos", "From Sales & income")}">${T("venta", "sale")}</span>` : ""}</td><td class="small">${esc(x.tercero || "")}</td><td class="small">${esc(staffName(x.responsable || r.created_by))}</td><td class="num">${x.tipo === "Ingreso" ? money(x.valor) : ""}</td><td class="num">${x.tipo === "Egreso" ? money(x.valor) : ""}</td><td class="num b ${run < 0 ? "r" : ""}">${money(run)}</td></tr>`;
      })
      .join(
        "",
      )}</tbody><tfoot><tr><td colspan="6">${T("Totales", "Totals")}</td><td class="num">${money(ing)}</td><td class="num">${money(egr)}</td><td class="num">${money(run)}</td></tr></tfoot></table></div>`;
  }
  h += "</div>";
  el.innerHTML = h;
  el.onchange = (e) => {
    if (e.target.matches("[data-month]")) {
      st.month = e.target.value;
      viewCaja(el);
    }
  };
  el.onclick = (e) => {
    const b = e.target.closest("[data-box]");
    if (b) {
      st.sel = b.dataset.box;
      viewCaja(el);
      return;
    }
    if (e.target.closest("[data-newbox]")) return openForm("cajas", null);
    if (e.target.closest("[data-editbox]")) return openForm("cajas", box);
    if (e.target.closest("[data-eg]"))
      return openForm("caja", null, {
        preset: { cajaId: box.id, tipo: "Egreso" },
      });
    if (e.target.closest("[data-in]"))
      return openForm("caja", null, {
        preset: { cajaId: box.id, tipo: "Ingreso", clase: "Reposición" },
      });
    if (e.target.closest("[data-repo]"))
      return openForm("caja", null, {
        preset: {
          cajaId: box.id,
          tipo: "Ingreso",
          clase: "Reposición",
          valor: cap - saldoAct,
          concepto: T("Reposición de caja menor", "Petty cash replenishment"),
        },
      });
    if (e.target.closest("[data-csv]")) {
      let run = ini;
      return csvExport(
        "caja_" + norm(d.nombre).replace(/\W+/g, "_"),
        [
          { k: "fecha", l: ["Fecha", "Date"] },
          { k: "tipo", l: ["Tipo", "Type"] },
          { k: "clase", l: ["Clasificación", "Category"] },
          { k: "concepto", l: ["Concepto", "Concept"] },
          { k: "tercero", l: ["Proveedor", "Payee"] },
          { k: "nfactura", l: ["Factura", "Invoice"] },
          {
            k: "responsable",
            l: ["Responsable", "Responsible"],
            t: "staff",
          },
          { k: "valor", l: ["Valor", "Amount"] },
          {
            k: "saldo",
            l: ["Saldo", "Balance"],
            csv: (r) => {
              run += cajaSig(r);
              return run;
            },
          },
          { k: "justificacion", l: ["Justificación", "Justification"] },
        ],
        rows,
      );
    }
    const tr2 = e.target.closest("tr[data-mv]");
    if (tr2)
      showDetail(
        "caja",
        S.cache.caja.find((x) => x.id === tr2.dataset.mv),
      );
  };
}

export { viewCaja };
