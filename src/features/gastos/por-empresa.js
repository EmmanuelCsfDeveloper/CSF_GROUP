import { bySede, load, loadMotos, loadStaff } from "../../core/data.js";
import { L, T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { $, $$, curYM, esc, money, num, toast } from "../../core/utils.js";
import { listView } from "../../ui/list.js";

/* ===== Costos y gastos por empresa (CSF Rentals, CSF Software…) =====
   Cada gasto guarda data.empresa (vacío = CSF Rentals). El permiso por empresa lo valida también la base de datos (gasto_emp_ok). */
const GASTO_EMPRESAS = [
  {
    k: "CSF Rentals",
    c: "#d3121b",
    d: [
      "Alquiler y venta de motos: flota, sedes, taller y hojas de vida",
      "Motorcycle rental & sales",
    ],
  },
  {
    k: "CSF Software",
    c: "#2f6fdb",
    d: [
      "Ventas digitales de archivos y servicios en línea",
      "Digital file sales & online services",
    ],
  },
];

const GASTO_TIPOS_EMP = {
  "CSF Software": [
    "Mercancía e inventario",
    "Importaciones (compra en el exterior)",
    "Fletes y envíos",
    "Aranceles e impuestos de importación",
    "Agenciamiento aduanero",
    "Empaques y embalaje",
    "Comisiones de plataformas y pasarelas",
    "Publicidad y marketing digital",
    "Software y suscripciones",
    "Desarrollo y diseño",
    "Nómina",
    "Honorarios",
    "Arriendo",
    "Servicios públicos",
    "Papelería",
    "Transporte",
    "Garantías y devoluciones",
    "Impuestos",
    "Otros",
  ],
};

const gEmp = (d) => (d && String(d.empresa || "").trim()) || "CSF Rentals";

const gEmpInfo = (k) =>
  GASTO_EMPRESAS.find((e) => e.k === k) || {
    k,
    c: "#6b6b73",
    d: ["", ""],
  };

function lvlEmp(e) {
  if (isSuper()) return 2;
  const base = lvl("gastos");
  const me = S.me && S.me.mods_emp;
  if (me && me[e] != null) return Math.min(+me[e], base);
  return e === "CSF Rentals" ? base : 0;
}

const gEmpCur = () => {
  const s = S.params.gemp && S.params.gemp.e;
  return s && lvlEmp(s) >= 1
    ? s
    : (
        GASTO_EMPRESAS.find((x) => lvlEmp(x.k) >= 1) || {
          k: "CSF Rentals",
        }
      ).k;
};

async function viewGastosEmp(el) {
  const emps = GASTO_EMPRESAS.filter((e) => lvlEmp(e.k) >= 1);
  if (!emps.length) {
    el.innerHTML = `<div class="card empty"><h3>${T("No tienes acceso a los costos y gastos de ninguna empresa", "No access")}</h3></div>`;
    return;
  }
  const st = S.params.gemp || (S.params.gemp = {});
  if (!st.e || lvlEmp(st.e) < 1) st.e = emps[0].k;
  const cur = st.e;
  el.innerHTML = '<div class="spin"></div>';
  await Promise.all([load("gastos"), loadMotos(), loadStaff()]);
  const all = bySede(S.cache.gastos || []);
  const ym = curYM();
  const tot = (e) =>
    all.filter(
      (r) => gEmp(r.data) === e && String(r.data.fecha || "").startsWith(ym),
    );
  const info = gEmpInfo(cur);
  let h = "";
  if (emps.length > 1 || isSuper())
    h += `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:14px">${emps
      .map((e) => {
        const on = e.k === cur,
          m = tot(e.k),
          v = m.reduce((s, r) => s + num(r.data.conIva), 0);
        return `<button data-gemp="${esc(e.k)}" class="card" style="text-align:left;padding:12px 14px;cursor:pointer;border:${on ? `2px solid ${e.c}` : "1px solid var(--b)"};border-left:6px solid ${e.c};background:${on ? e.c + "0d" : "#fff"};font:inherit;color:inherit"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b style="font:800 16px var(--fd)">${esc(e.k)}</b>${lvlEmp(e.k) < 2 ? `<span class="pill">${T("Solo ver", "View only")}</span>` : ""}</div><div class="small muted" style="margin:2px 0 6px">${esc(L(e.d))}</div><div class="small">${T("Este mes", "This month")}: <b>${money(v)}</b> · ${m.length} ${m.length === 1 ? T("registro", "record") : T("registros", "records")}</div></button>`;
      })
      .join("")}</div>`;
  h += `<div class="notice" style="margin-bottom:12px;border-left:4px solid ${info.c};background:${info.c}0d">${ic("info")}<div>${T("Estás viendo los costos y gastos de", "You are viewing expenses of")} <b>${esc(cur)}</b>. ${T("Los nuevos registros se guardan en esta empresa y usan sus propios tipos de gasto.", "New records are saved to this company with its own expense types.")}${cur !== "CSF Rentals" ? " " + T("No incluye la parte de motos, hojas de vida ni inventario de repuestos de CSF Rentals, y no entra en los informes financieros de CSF Rentals.", "Not included in CSF Rentals reports.") : ""}</div></div><div data-gl></div>`;
  el.innerHTML = h;
  el.querySelectorAll("[data-gemp]").forEach(
    (b) =>
      (b.onclick = () => {
        if (st.e === b.dataset.gemp) return;
        st.e = b.dataset.gemp;
        if (S.params.gastos) {
          S.params.gastos.status = "";
          S.params.gastos.limit = 0;
        }
        viewGastosEmp(el);
      }),
  );
  listView("gastos", $("[data-gl]", el), {
    rows: (S.cache.gastos || []).filter((r) => gEmp(r.data) === cur),
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installGastosPorEmpresa() {
  (function () {
    const M = MODS.gastos;
    if (!M || M._emp) return;
    M._emp = 1;
    const RT = M.fields.find((f) => f.k === "tipo");
    const rOpts = Array.isArray(RT.opts) ? RT.opts.slice() : [];
    RT.opts = (ctx) => {
      const e = ctx && ctx.data ? gEmp(ctx.data) : gEmpCur();
      return GASTO_TIPOS_EMP[e] || rOpts;
    };
    M.fields.unshift({
      k: "empresa",
      l: ["Empresa", "Company"],
      t: "sel",
      req: 1,
      w: 2,
      opts: () => {
        const a = GASTO_EMPRESAS.filter((e) => lvlEmp(e.k) >= 2).map(
          (e) => e.k,
        );
        return a.length ? a : ["CSF Rentals"];
      },
      def: () => {
        const c = gEmpCur();
        return lvlEmp(c) >= 2
          ? c
          : (
              GASTO_EMPRESAS.find((e) => lvlEmp(e.k) >= 2) || {
                k: "CSF Rentals",
              }
            ).k;
      },
      hint: [
        "Cada empresa tiene sus propios tipos de gasto y su propia vista",
        "Each company has its own expense types and view",
      ],
    });
    const RENT = [
      "multi",
      "placa",
      "km",
      "taller",
      "tipoCobro",
      "repartoModo",
      "reparto",
      "inv",
      "consumo",
    ];
    for (const f of M.fields)
      if (RENT.includes(f.k)) {
        const o = f.show;
        f.show = (d) => gEmp(d) === "CSF Rentals" && (!o || o(d));
      }
    const oc = M.onChange;
    M.onChange = (d, form, ctx) => {
      if (oc) oc(d, form, ctx);
      const e = gEmp(d),
        rent = e === "CSF Rentals";
      $$(".fsec", form).forEach((s) => {
        const n = s.nextElementSibling;
        if (n && RENT.includes(n.dataset.wrap))
          s.style.display = rent ? "" : "none";
      });
      const ts = $('[data-k="tipo"]', form);
      if (ts && ts.dataset.emp !== e) {
        const cur = ts.value,
          ops = GASTO_TIPOS_EMP[e] || rOpts;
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
        }
      }
    };
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      const e = gEmp(d);
      d.empresa = e;
      if (lvlEmp(e) < 2) {
        toast(
          T(
            `No tienes permiso para registrar o editar costos y gastos de ${e}`,
            `No permission for ${e} expenses`,
          ),
          1,
        );
        return false;
      }
      if (rec && gEmp(rec.data) !== e && lvlEmp(gEmp(rec.data)) < 2) {
        toast(
          T(
            "No puedes mover este gasto a otra empresa",
            "Cannot move this expense",
          ),
          1,
        );
        return false;
      }
      if (e !== "CSF Rentals") {
        d.multi = "No";
        d.placa = "";
        d.km = "";
        d.reparto = [];
        if (!(d.inv || []).some((l) => l._lock)) d.inv = [];
        if (!(d.consumo || []).some((l) => l._lock)) d.consumo = [];
      }
      return ob ? ob(d, rec, ctx) : d;
    };
    const t1 = M.title1;
    M.title1 = (d) =>
      (gEmp(d) !== "CSF Rentals" ? gEmp(d) + " · " : "") +
      (t1 ? t1(d) : d.proveedor || "");
  })();
}

export {
  GASTO_EMPRESAS,
  GASTO_TIPOS_EMP,
  gEmp,
  gEmpInfo,
  lvlEmp,
  gEmpCur,
  viewGastosEmp,
  installGastosPorEmpresa,
};
