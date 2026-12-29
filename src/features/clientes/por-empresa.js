import { ROUTES } from "../../app/routes.js";
import { load } from "../../core/data.js";
import { L, T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { $, $$, curYM, esc, fd, fmtN, money, toast } from "../../core/utils.js";
import { cliIngIndex, viewClientes } from "./vista.js";
import { GASTO_EMPRESAS, gEmpInfo } from "../gastos/por-empresa.js";
import { ingBoldDesc, ingGross, ingNeto } from "../ingresos/bold-software.js";
import { lvlEmpI } from "../ingresos/por-empresa.js";
import { ingCuenta, ingUSD, usdTxt } from "../ingresos/ventas-usd.js";
import { showDetail } from "../../ui/detail.js";
import { closeDrawer } from "../../ui/modal.js";

/* ===== Clientes por empresa (CSF Rentals / CSF Software) =====
   Cada cliente pertenece a UNA empresa del grupo: data.empCsf (vacío = CSF Rentals; los clientes actuales no cambian).
   Ojo: data.empresa de un cliente es la empresa donde trabaja el cliente, no la del grupo.
   Permiso: staff.mods 'clientes#<Empresa>'. CSF Rentals hereda el permiso de Clientes; las demás, solo super o permiso explícito. */
function cEmp(d) {
  return (d && String(d.empCsf || "").trim()) || "CSF Rentals";
}

function lvlEmpC(e) {
  if (isSuper()) return 2;
  const base = lvl("clientes");
  const me = S.me && S.me.mods_emp_cli;
  if (me && me[e] != null) return Math.min(+me[e], base);
  return e === "CSF Rentals" ? base : 0;
}

function cliEmpCur() {
  const st = S.params.cemp || (S.params.cemp = {});
  return st.e || "CSF Rentals";
}

function cliOf(e) {
  const E = e || "CSF Rentals";
  return (S.cache.clientes || []).filter((c) => cEmp(c.data) === E);
}

function cliFormEmp(ov) {
  if (!ov) return "CSF Rentals";
  const s = ov.querySelector('select[data-k="empresa"]');
  if (s && GASTO_EMPRESAS.some((x) => x.k === s.value)) return s.value;
  return "CSF Rentals";
}

/* Hoja del cliente de otra empresa (CSF Software): solo sus ventas, nunca reservas, multas ni daños de alquiler */
async function cliEmpDetail(rec, el, d, top) {
  const E = cEmp(d);
  el.innerHTML = '<div class="spin"></div>';
  const canI = lvlEmpI(E) >= 1;
  if (canI) await load("ingresos");
  const IX = canI ? cliIngIndex("", E) : null;
  const g = (IX && IX.M.get(rec.id)) || {
    t: 0,
    n: 0,
    ids: [],
    last: "",
    net: 0,
  };
  const idS = new Set(g.ids);
  const ing = canI
    ? (S.cache.ingresos || [])
        .filter((r) => idS.has(r.id))
        .sort((a, b) =>
          String(b.data.fecha).localeCompare(String(a.data.fecha)),
        )
    : [];
  const desc = ing.reduce((s, r) => s + ingBoldDesc(r.data), 0),
    info = gEmpInfo(E);
  if (top)
    top.innerHTML =
      `<div class="notice" style="margin-bottom:12px;border-left:4px solid ${info.c};background:${info.c}0d">${ic("info")}<div>${T("Cliente de", "Customer of")} <b>${esc(E)}</b>. ${T("Solo se muestran sus compras en esta empresa.", "Only purchases in this company are shown.")}</div></div>` +
      (canI
        ? `<div class="grid g4" style="margin-bottom:12px"><div class="card kpi"><div class="l">${T("Ventas al cliente", "Sales to customer")}</div><div class="v" style="color:var(--green)">${money(g.t)}</div><div class="s">${g.n} ${g.n === 1 ? T("compra", "purchase") : T("compras", "purchases")}${g.usd ? " · " + usdTxt(g.usd) : ""}</div></div><div class="card kpi"><div class="l">${T("Descuentos de Bold", "Bold deductions")}</div><div class="v" ${desc ? 'style="color:var(--red)"' : ""}>${money(desc)}</div><div class="s">${T("comisión e impuestos", "fees and taxes")}</div></div><div class="card kpi"><div class="l">${T("Valor real disponible", "Net available")}</div><div class="v" style="color:var(--green)">${money(g.net || 0)}</div><div class="s">${T("lo que realmente queda", "what you keep")}</div></div><div class="card kpi"><div class="l">${T("Última compra", "Last purchase")}</div><div class="v" style="font-size:20px">${g.last ? fd(g.last) : "—"}</div><div class="s">${g.n ? T("Ticket promedio ", "Avg. ticket ") + money(g.t / g.n) : ""}</div></div></div>`
        : "");
  el.innerHTML = !canI
    ? `<p class="muted small">${T("No tienes permiso para ver las ventas de esta empresa.", "No permission to view this company sales.")}</p>`
    : ing.length
      ? `<div class="sec"><h3>${T("Ventas e ingresos", "Sales & income")} (${ing.length})</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Producto / servicio", "Product / service")}</th><th>${T("Pago", "Payment")}</th><th class="num">${T("Total", "Total")}</th><th class="num">${T("Desc. Bold", "Bold fees")}</th><th class="num">${T("Disponible", "Available")}</th><th class="num">US$</th></tr></thead><tbody>${ing
          .map(
            (r) =>
              `<tr data-cid="${r.id}" style="cursor:pointer"><td class="nw">${fd(r.data.fecha)}</td><td>${esc(tr(r.data.concepto || ""))}${r.data.idVenta ? `<div class="small muted">${esc(r.data.idVenta)}</div>` : ""}</td><td>${esc(r.data.pago || "")}<div class="small muted">${esc(ingCuenta(r.data))}</div></td><td class="num">${money(ingGross(r.data))}</td><td class="num">${ingBoldDesc(r.data) ? "−" + money(ingBoldDesc(r.data)) : "—"}</td><td class="num"><b>${money(ingNeto(r.data))}</b></td><td class="num nw">${(() => {
                const u = ingUSD(r.data);
                return u.usd ? usdTxt(u.usd) + (u.est ? "*" : "") : "—";
              })()}</td></tr>`,
          )
          .join("")}</tbody></table></div></div>`
      : `<p class="muted small">${T("Aún no hay ventas asociadas a este cliente.", "No sales yet.")}</p>`;
  el.onclick = (e) => {
    const t = e.target.closest("tr[data-cid]");
    if (!t) return;
    const r = (S.cache.ingresos || []).find((x) => x.id === t.dataset.cid);
    if (r) {
      closeDrawer();
      showDetail("ingresos", r);
    }
  };
}

async function viewClientesEmp(el) {
  const emps = GASTO_EMPRESAS.filter((e) => lvlEmpC(e.k) >= 1);
  if (!emps.length) {
    el.innerHTML = `<div class="card empty"><h3>${T("No tienes acceso a los clientes de ninguna empresa", "No access")}</h3></div>`;
    return;
  }
  const st = S.params.cemp || (S.params.cemp = {});
  if (!st.e || lvlEmpC(st.e) < 1) st.e = emps[0].k;
  const cur = st.e;
  el.innerHTML = '<div class="spin"></div>';
  await load("clientes");
  const ym = curYM(),
    info = gEmpInfo(cur);
  let h = "";
  if (emps.length > 1 || isSuper())
    h += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:14px">${emps
      .map((e) => {
        const on = e.k === cur,
          cs = cliOf(e.k),
          nw = cs.filter((c) =>
            String(c.data.desde || c.created_at || "").startsWith(ym),
          ).length;
        return `<button data-cemp="${esc(e.k)}" class="card" style="text-align:left;padding:12px 14px;cursor:pointer;border:${on ? `2px solid ${e.c}` : "1px solid var(--b)"};border-left:6px solid ${e.c};background:${on ? e.c + "0d" : "#fff"};font:inherit;color:inherit"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b style="font:800 16px var(--fd)">${esc(e.k)}</b>${lvlEmpC(e.k) < 2 ? `<span class="pill">${T("Solo ver", "View only")}</span>` : ""}</div><div class="small muted" style="margin:2px 0 6px">${esc(L(e.d))}</div><div class="small">${T("Clientes", "Customers")}: <b>${fmtN(cs.length)}</b> · ${nw} ${nw === 1 ? T("nuevo este mes", "new this month") : T("nuevos este mes", "new this month")}</div></button>`;
      })
      .join("")}</div>`;
  if (emps.length > 1 || isSuper())
    h += `<div class="notice" style="margin-bottom:12px;border-left:4px solid ${info.c};background:${info.c}0d">${ic("info")}<div>${T("Estás viendo la base de clientes de", "You are viewing the customers of")} <b>${esc(cur)}</b>. ${cur === "CSF Rentals" ? T("Incluye los clientes de reservas, contratos, depósitos, multas y daños, con sus ingresos de alquiler.", "Rental customers with their rental revenue.") : T("Base de clientes independiente: sus ingresos salen solo de las ventas de esta empresa y no se mezcla con los clientes de alquiler de CSF Rentals.", "Independent customer base, not mixed with CSF Rentals.")}</div></div>`;
  h += `<div data-cl></div>`;
  el.innerHTML = h;
  el.querySelectorAll("[data-cemp]").forEach(
    (b) =>
      (b.onclick = () => {
        if (st.e === b.dataset.cemp) return;
        st.e = b.dataset.cemp;
        if (S.params.cli) {
          S.params.cli.lim = 200;
          S.params.cli.con = "";
        }
        viewClientesEmp(el);
      }),
  );
  return viewClientes($("[data-cl]", el));
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installClientesPorEmpresa() {
  (function () {
    const M = MODS.clientes;
    if (!M || M._emp) return;
    M._emp = 1;
    const SWHIDE = [
      "licencia",
      "licCat",
      "licVence",
      "emergNombre",
      "emergCel",
    ];
    M.fields.unshift({
      k: "empCsf",
      l: ["Empresa del Grupo CSF", "CSF company"],
      t: "sel",
      w: 3,
      opts: (ctx) => {
        const a = GASTO_EMPRESAS.filter((e) => lvlEmpC(e.k) >= 2).map(
          (e) => e.k,
        );
        const c = ctx && ctx.data && ctx.data.empCsf;
        if (c && !a.includes(c)) a.push(c);
        return a;
      },
      def: () => {
        const e = cliEmpCur();
        return lvlEmpC(e) >= 2 ? e : "CSF Rentals";
      },
      hint: [
        "Cada empresa tiene su propia base de clientes; no se mezclan.",
        "Each company has its own customer base.",
      ],
    });
    for (const k of SWHIDE) {
      const f = M.fields.find((x) => x.k === k);
      if (f) {
        const o = f.show;
        f.show = (d) => cEmp(d) === "CSF Rentals" && (!o || o(d));
      }
    }
    const oc = M.onChange;
    M.onChange = (d, form, ctx) => {
      const s = $('[data-k="empCsf"]', form);
      if (s && !s.value && !s.dataset.pre) {
        s.dataset.pre = "1";
        const v =
          (ctx && ctx.rec && ctx.rec.data && cEmp(ctx.rec.data)) || cliEmpCur();
        if ([...s.options].some((o) => o.value === v)) {
          s.value = v;
          d.empCsf = v;
        }
      }
      if (oc) oc(d, form, ctx);
      const sw = cEmp(d) !== "CSF Rentals";
      $$(".fsec", form).forEach((h) => {
        const n = h.nextElementSibling;
        if (n && SWHIDE.includes(n.dataset.wrap))
          h.style.display = sw ? "none" : "";
      });
    };
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      const e = cEmp(d);
      if (lvlEmpC(e) < 2) {
        toast(
          T(
            `No tienes permiso para registrar clientes de ${e}`,
            `No permission for ${e} customers`,
          ),
          1,
        );
        return false;
      }
      if (rec && cEmp(rec.data) !== e && lvlEmpC(cEmp(rec.data)) < 2) {
        toast(
          T(
            "No tienes permiso para mover este cliente de empresa",
            "No permission to move this customer",
          ),
          1,
        );
        return false;
      }
      d.empCsf = e;
      const r = ob ? await ob(d, rec, ctx) : d;
      if (!r) return r;
      if (cEmp(r) === "CSF Rentals") delete r.empCsf;
      else {
        for (const k of SWHIDE) if (r[k] === "") delete r[k];
      }
      return r;
    };
    const od = M.detail;
    M.detail = async (rec, el, d, top) => {
      if (cEmp(d) === "CSF Rentals") return od(rec, el, d, top);
      return cliEmpDetail(rec, el, d, top);
    };
  })();

  if (ROUTES.clientes) ROUTES.clientes.fn = viewClientesEmp;
}

export {
  cEmp,
  lvlEmpC,
  cliEmpCur,
  cliOf,
  cliFormEmp,
  cliEmpDetail,
  viewClientesEmp,
  installClientesPorEmpresa,
};
