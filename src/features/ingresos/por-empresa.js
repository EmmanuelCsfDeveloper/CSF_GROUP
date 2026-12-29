import { ROUTES } from "../../app/routes.js";
import { bySede, load } from "../../core/data.js";
import { L, T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { $, $$, curYM, esc, money, num, r2, toast } from "../../core/utils.js";
import { GASTO_EMPRESAS, gEmpInfo } from "../gastos/por-empresa.js";
import { viewIngresos } from "./vista.js";

/* ===== Ventas e ingresos por empresa (CSF Rentals, CSF Software…) =====
   Cada ingreso guarda data.empresa (vacío = CSF Rentals). Permiso 'ingresos#<Empresa>' validado también en la base de datos. */
const ING_TIPOS_EMP = {
  "CSF Software": [
    "Venta de accesorios",
    "Venta en línea (tienda / marketplace)",
    "Venta mayorista / distribuidores",
    "Envíos cobrados al cliente",
    "Instalación y servicio técnico",
    "Garantías y reposiciones",
    "Otro",
  ],
};

const iEmp = (d) => (d && String(d.empresa || "").trim()) || "CSF Rentals";

function lvlEmpI(e) {
  if (isSuper()) return 2;
  const base = lvl("ingresos");
  const me = S.me && S.me.mods_emp_ing;
  if (me && me[e] != null) return Math.min(+me[e], base);
  return e === "CSF Rentals" ? base : 0;
}

const iEmpCur = () => {
  const s = S.params.iemp && S.params.iemp.e;
  return s && lvlEmpI(s) >= 1
    ? s
    : (
        GASTO_EMPRESAS.find((x) => lvlEmpI(x.k) >= 1) || {
          k: "CSF Rentals",
        }
      ).k;
};

async function viewIngresosEmp(el) {
  const emps = GASTO_EMPRESAS.filter((e) => lvlEmpI(e.k) >= 1);
  if (!emps.length) {
    el.innerHTML = `<div class="card empty"><h3>${T("No tienes acceso a las ventas e ingresos de ninguna empresa", "No access")}</h3></div>`;
    return;
  }
  const st = S.params.iemp || (S.params.iemp = {});
  if (!st.e || lvlEmpI(st.e) < 1) st.e = emps[0].k;
  const cur = st.e;
  el.innerHTML = '<div class="spin"></div>';
  await load("ingresos");
  const all = bySede(S.cache.ingresos || []);
  const ym = curYM();
  const vt = (d) =>
    num(d.total) ||
    r2(num(d.cantidad || 1) * num(d.precio) * (1 + num(d.ivaPct) / 100));
  const info = gEmpInfo(cur);
  let h = "";
  if (emps.length > 1 || isSuper())
    h += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:14px">${emps
      .map((e) => {
        const on = e.k === cur,
          m = all.filter(
            (r) =>
              iEmp(r.data) === e.k && String(r.data.fecha || "").startsWith(ym),
          ),
          v = m.reduce((s, r) => s + vt(r.data), 0);
        return `<button data-iemp="${esc(e.k)}" class="card" style="text-align:left;padding:12px 14px;cursor:pointer;border:${on ? `2px solid ${e.c}` : "1px solid var(--b)"};border-left:6px solid ${e.c};background:${on ? e.c + "0d" : "#fff"};font:inherit;color:inherit"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b style="font:800 16px var(--fd)">${esc(e.k)}</b>${lvlEmpI(e.k) < 2 ? `<span class="pill">${T("Solo ver", "View only")}</span>` : ""}</div><div class="small muted" style="margin:2px 0 6px">${esc(L(e.d))}</div><div class="small">${T("Ventas este mes", "Sales this month")}: <b style="color:var(--green)">${money(v)}</b> · ${m.length} ${m.length === 1 ? T("registro", "record") : T("registros", "records")}</div></button>`;
      })
      .join("")}</div>`;
  if (emps.length > 1 || isSuper())
    h += `<div class="notice" style="margin-bottom:12px;border-left:4px solid ${info.c};background:${info.c}0d">${ic("info")}<div>${T("Estás viendo las ventas e ingresos de", "You are viewing income of")} <b>${esc(cur)}</b>. ${T("Los nuevos registros se guardan en esta empresa con sus propios productos y servicios.", "New records are saved to this company.")}${cur !== "CSF Rentals" ? " " + T("No ocupa motos ni entra en reservas, clientes de alquiler ni informes financieros de CSF Rentals.", "Not included in CSF Rentals reports.") : ""}</div></div>`;
  h += `<div data-il></div>`;
  el.innerHTML = h;
  el.querySelectorAll("[data-iemp]").forEach(
    (b) =>
      (b.onclick = () => {
        if (st.e === b.dataset.iemp) return;
        st.e = b.dataset.iemp;
        if (S.params.ig) {
          S.params.ig.con = "";
          S.params.ig.sel = [];
        }
        viewIngresosEmp(el);
      }),
  );
  return viewIngresos($("[data-il]", el));
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosPorEmpresa() {
  (function () {
    const M = MODS.ingresos;
    if (!M || M._emp) return;
    M._emp = 1;
    const RC = M.fields.find((f) => f.k === "concepto");
    const rOpts = Array.isArray(RC.opts) ? RC.opts.slice() : [];
    RC.opts = (ctx) => {
      const e = ctx && ctx.data ? iEmp(ctx.data) : iEmpCur();
      return ING_TIPOS_EMP[e] || rOpts;
    };
    M.fields.unshift({
      k: "empresa",
      l: ["Empresa", "Company"],
      t: "sel",
      req: 1,
      w: 2,
      opts: () => {
        const a = GASTO_EMPRESAS.filter((e) => lvlEmpI(e.k) >= 2).map(
          (e) => e.k,
        );
        return a.length ? a : ["CSF Rentals"];
      },
      def: () => {
        const c = iEmpCur();
        return lvlEmpI(c) >= 2
          ? c
          : (
              GASTO_EMPRESAS.find((e) => lvlEmpI(e.k) >= 2) || {
                k: "CSF Rentals",
              }
            ).k;
      },
      hint: [
        "Cada empresa tiene sus propios productos y servicios y su propia vista",
        "Each company has its own items and view",
      ],
    });
    const RENT = [
      "ref",
      "placa",
      "invLines",
      "sinOcup",
      "fSalida",
      "hSalida",
      "fRetorno",
      "hRetorno",
      "adic",
      "dw",
      "dwPct",
      "dwInfo",
      "aCaja",
      "cajaSel",
    ];
    for (const f of M.fields)
      if (RENT.includes(f.k)) {
        const o = f.show;
        f.show = (d) => iEmp(d) === "CSF Rentals" && (!o || o(d));
      }
    const oc = M.onChange;
    M.onChange = (d, form, ctx) => {
      if (oc) oc(d, form, ctx);
      const e = iEmp(d),
        rent = e === "CSF Rentals";
      $$(".fsec", form).forEach((s) => {
        const n = s.nextElementSibling;
        if (n && RENT.includes(n.dataset.wrap))
          s.style.display = rent ? "" : "none";
      });
      const ts = $('[data-k="concepto"]', form);
      if (ts && ts.dataset.emp !== e) {
        const cur = ts.value,
          ops = (ING_TIPOS_EMP[e] || rOpts).slice();
        if (cur && ts.dataset.emp === undefined && !ops.includes(cur))
          ops.push(cur);
        const had = ts.dataset.emp !== undefined;
        ts.dataset.emp = e;
        if (had || !ops.includes(cur)) {
          ts.innerHTML =
            `<option value="">—</option>` +
            ops
              .map(
                (x) =>
                  `<option value="${esc(x)}" ${x === cur ? "selected" : ""}>${esc(tr(x))}</option>`,
              )
              .join("");
          if (had) ts.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
    };
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      const e = iEmp(d);
      d.empresa = e;
      if (lvlEmpI(e) < 2) {
        toast(
          T(
            `No tienes permiso para registrar o editar ventas e ingresos de ${e}`,
            `No permission for ${e} income`,
          ),
          1,
        );
        return false;
      }
      if (rec && iEmp(rec.data) !== e && lvlEmpI(iEmp(rec.data)) < 2) {
        toast(
          T(
            "No puedes mover este ingreso a otra empresa",
            "Cannot move this record",
          ),
          1,
        );
        return false;
      }
      if (e !== "CSF Rentals") {
        d.placa = "";
        d.ref = "";
        d.sinOcup = "Sí";
        d.fSalida = "";
        d.hSalida = "";
        d.fRetorno = "";
        d.hRetorno = "";
        d.adic = [];
        d.dw = "No";
        d.aCaja = "No";
        if (!(d.invLines || []).some((l) => l.mv)) d.invLines = [];
      }
      return ob ? ob(d, rec, ctx) : d;
    };
  })();

  if (ROUTES.ingresos) ROUTES.ingresos.fn = viewIngresosEmp;
}

export {
  ING_TIPOS_EMP,
  iEmp,
  lvlEmpI,
  iEmpCur,
  viewIngresosEmp,
  installIngresosPorEmpresa,
};
