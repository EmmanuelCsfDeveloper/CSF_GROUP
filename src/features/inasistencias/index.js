import { documentCss } from "../../core/document-css.js";
import { ROUTES } from "../../app/routes.js";
import { bySede, load } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { LOGO } from "../../core/logo.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  MES,
  MON,
  curYM,
  diffD,
  esc,
  fd,
  fdt,
  fmtN,
  monthName,
  num,
  toast,
} from "../../core/utils.js";
import { openForm } from "../../ui/form.js";
import { listView } from "../../ui/list.js";
import { confirmBox } from "../../ui/modal.js";
import { MS_KEYS, msIs, msOpt } from "../../ui/multi-select.js";

const INA_COL = {
  Falta: "#d3121b",
  Retraso: "#e08a00",
  Permiso: "#2f6fdb",
  Incapacidad: "#7b3fe4",
  Vacaciones: "#1a9b5a",
  Licencia: "#0b7a75",
  Calamidad: "#b35c00",
};

async function viewInasistencias(el) {
  el.innerHTML = '<div class="spin"></div>';
  const all = bySede(await load("inasistencias"));
  const st =
    S.params.ina ||
    (S.params.ina = {
      tab: "rep",
      per: "ano",
      y: String(new Date().getFullYear()),
      m: curYM(),
      d1: "",
      d2: "",
      emp: "",
      q: "",
    });
  const years = [
    ...new Set(
      all
        .map((r) => String(r.data.fDesde || "").slice(0, 4))
        .filter(Boolean)
        .concat([String(new Date().getFullYear())]),
    ),
  ]
    .sort()
    .reverse();
  const inP = (r) => {
    const f = String(r.data.fDesde || "");
    if (st.per === "ano") return f.startsWith(st.y);
    if (st.per === "mes") return f.startsWith(st.m);
    if (st.per === "rango")
      return (!st.d1 || f >= st.d1) && (!st.d2 || f <= st.d2);
    return true;
  };
  const R = all.filter(inP).filter((r) => msIs(st.emp, r.data.empleado || ""));
  const cnt = (a) => a.length,
    dias = (a) => a.reduce((s, r) => s + num(r.data.dias), 0),
    hrs = (a) => a.reduce((s, r) => s + num(r.data.horas), 0);
  const jus = R.filter((r) => r.data.justificada === "Sí"),
    noj = R.filter((r) => r.data.justificada !== "Sí");
  const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  const grp = (f) => {
    const m = {};
    for (const r of R) {
      const k = f(r) || "—";
      const g = m[k] || (m[k] = { k, n: 0, d: 0, h: 0, j: 0 });
      g.n++;
      g.d += num(r.data.dias);
      g.h += num(r.data.horas);
      if (r.data.justificada === "Sí") g.j++;
    }
    return Object.values(m);
  };
  const porTipo = grp((r) => r.data.tipo).sort((a, b) => b.n - a.n);
  const porMot = grp((r) => {
    const x = String(r.data.motivo || "").trim();
    return x
      ? x.charAt(0).toUpperCase() +
          x.slice(1).toLowerCase().replace(/\s+/g, " ")
      : T("Sin motivo registrado", "No reason");
  }).sort((a, b) => b.n - a.n);
  const porEmp = grp((r) => r.data.empleado).sort(
    (a, b) => b.n - a.n || b.d - a.d,
  );
  const MESL = S.lang === "en" ? MON : MES;
  const yr =
    st.per === "ano"
      ? st.y
      : st.per === "mes"
        ? st.m.slice(0, 4)
        : String(new Date().getFullYear());
  const meses = [...Array(12)].map((_, i) => {
    const ym = yr + "-" + String(i + 1).padStart(2, "0");
    const a = all.filter(
      (r) =>
        String(r.data.fDesde || "").startsWith(ym) &&
        msIs(st.emp, r.data.empleado || ""),
    );
    return { ym, i, a };
  });
  const mxM = Math.max(1, ...meses.map((x) => x.a.length));
  const peor = meses.slice().sort((a, b) => b.a.length - a.a.length)[0];
  const bar = (v, mx, c) =>
    `<div style="height:8px;background:#eee;border-radius:4px;overflow:hidden"><div style="height:8px;width:${mx ? (v / mx) * 100 : 0}%;background:${c};border-radius:4px"></div></div>`;
  const emps = [
    ...new Set(all.map((r) => r.data.empleado).filter(Boolean)),
  ].sort();
  const lbl =
    st.per === "ano"
      ? st.y
      : st.per === "mes"
        ? monthName(st.m)
        : st.per === "rango"
          ? `${st.d1 ? fd(st.d1) : "…"} – ${st.d2 ? fd(st.d2) : "…"}`
          : T("Todo el historial", "All time");
  let h = `<div class="ctw"><div class="hero"><h2>${T("Inasistencias y novedades del personal", "Staff absences")}</h2><p>${T("Faltas, retrasos, permisos, incapacidades y vacaciones: control, estadísticas e informes por periodo, causa y empleado.", "Absences, delays, leave: stats and reports.")}</p><div class="hact">${lvl("inasistencias") >= 2 ? `<button class="btn pri" data-new>${ic("plus", 16)} ${T("Nuevo registro", "New record")}</button>` : ""}<span style="flex:1"></span><span class="small" style="color:#c9c9cf;align-self:center">${T("Periodo", "Period")}: <b style="color:#fff">${esc(lbl)}</b></span></div></div>
   <div class="toolbar" style="flex-wrap:wrap"><div class="seg">${[
     ["ano", T("Año", "Year")],
     ["mes", T("Mes", "Month")],
     ["rango", T("Rango", "Range")],
     ["todo", T("Todo", "All")],
   ]
     .map(
       ([k, l]) =>
         `<button data-per="${k}" class="${st.per === k ? "on" : ""}">${l}</button>`,
     )
     .join(
       "",
     )}</div>${st.per === "ano" ? `<select data-y>${years.map((y) => `<option ${st.y === y ? "selected" : ""}>${y}</option>`).join("")}</select>` : ""}${st.per === "mes" ? `<input type="month" data-m value="${st.m}">` : ""}${st.per === "rango" ? `<input type="date" data-d1 value="${st.d1}"><span class="muted small">→</span><input type="date" data-d2 value="${st.d2}">` : ""}<select data-iemp><option value="">${T("Todos los empleados", "All employees")}</option>${msOpt(st.emp)}${emps.map((e) => `<option ${st.emp === e ? "selected" : ""} value="${esc(e)}">${esc(e)}</option>`).join("")}</select><div class="sp"></div><div class="seg">${[
     ["rep", T("Estadísticas e informe", "Stats & report")],
     ["list", T("Registros", "Records")],
   ]
     .map(
       ([k, l]) =>
         `<button data-tab="${k}" class="${st.tab === k ? "on" : ""}">${l}</button>`,
     )
     .join(
       "",
     )}</div>${st.tab === "rep" ? `<button class="btn sm" data-print>${ic("file", 14)} ${T("Imprimir informe", "Print report")}</button>` : ""}</div><div data-body></div></div>`;
  el.innerHTML = h;
  const body = $("[data-body]", el);
  if (st.tab === "list") {
    listView("inasistencias", body, {
      rows: R.slice().sort((a, b) =>
        String(b.data.fDesde).localeCompare(String(a.data.fDesde)),
      ),
      onNew: () => openForm("inasistencias", null),
    });
  } else {
    body.innerHTML = `<div data-rep><div class="kp">${[
      [T("Registros", "Records"), cnt(R), "#0b0b0b"],
      [T("Días perdidos", "Days lost"), fmtN(dias(R)), "#d3121b"],
      [T("Horas perdidas", "Hours lost"), fmtN(hrs(R)), "#e08a00"],
      [
        T("Justificadas (con permiso)", "Justified"),
        `${cnt(jus)} · ${pct(cnt(jus), cnt(R))}%`,
        "#1a9b5a",
      ],
      [
        T("No justificadas", "Not justified"),
        `${cnt(noj)} · ${pct(cnt(noj), cnt(R))}%`,
        "#d3121b",
      ],
      [T("Empleados con novedades", "Employees"), porEmp.length, "#2f6fdb"],
    ]
      .map(
        ([l, n, c]) =>
          `<div><div class="n" style="color:${c};font-size:${String(n).length > 9 ? "19px" : "24px"}">${n}</div><div class="l"><span class="dot" style="background:${c}"></span>${l}</div></div>`,
      )
      .join("")}</div>
    <div class="grid g2" style="gap:10px;align-items:start;margin-bottom:10px"><div class="card pad"><h3 style="margin-bottom:4px">${T("Novedades por mes", "By month")} · ${esc(yr)}</h3><div class="small muted" style="margin-bottom:10px">${peor && peor.a.length ? `${T("Mes con más novedades", "Month with most")}: <b>${esc(MESL[peor.i])}</b> (${peor.a.length})` : T("Sin registros en el año", "No records")}</div>
      <div style="display:flex;align-items:flex-end;gap:6px;height:170px">${meses
        .map((x) => {
          const j = x.a.filter((r) => r.data.justificada === "Sí").length,
            n = x.a.length;
          return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;cursor:pointer" data-mym="${x.ym}" title="${esc(MESL[x.i])}: ${n} · ${T("justificadas", "justified")} ${j} · ${T("días", "days")} ${fmtN(dias(x.a))} · ${T("horas", "hours")} ${fmtN(hrs(x.a))}"><span class="small b">${n || ""}</span><div style="width:100%;height:${(n / mxM) * 130}px;display:flex;flex-direction:column;border-radius:4px 4px 0 0;overflow:hidden;min-height:${n ? 3 : 0}px"><div style="flex:${n - j};background:#d3121b"></div><div style="flex:${j};background:#1a9b5a"></div></div><span class="small muted">${esc(MESL[x.i].slice(0, 3))}</span></div>`;
        })
        .join(
          "",
        )}</div><div class="small" style="margin-top:8px"><span style="display:inline-block;width:10px;height:10px;background:#1a9b5a"></span> ${T("Justificadas", "Justified")} &nbsp; <span style="display:inline-block;width:10px;height:10px;background:#d3121b"></span> ${T("No justificadas", "Not justified")}</div></div>
     <div class="card pad"><h3 style="margin-bottom:10px">${T("Por tipo de novedad", "By type")}</h3>${porTipo.length ? porTipo.map((g) => `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;font-size:13px"><span><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${INA_COL[g.k] || "#888"}"></span> <b>${esc(tr(g.k))}</b> · ${g.n}</span><span class="small">${fmtN(g.d)} ${T("días", "days")} · ${fmtN(g.h)} h · <span style="color:var(--green)">${g.j} ${T("just.", "just.")}</span> / <span class="r">${g.n - g.j} ${T("no", "not")}</span></span></div>${bar(g.n, porTipo[0].n, INA_COL[g.k] || "#888")}</div>`).join("") : `<p class="muted small">—</p>`}</div></div>
    <div class="grid g2" style="gap:10px;align-items:start;margin-bottom:10px"><div class="card pad"><h3 style="margin-bottom:10px">${T("Principales causas (motivos)", "Top reasons")}</h3>${
      porMot
        .slice(0, 10)
        .map(
          (g, i) =>
            `<div style="margin:7px 0"><div style="display:flex;justify-content:space-between;font-size:13px"><span>${i === 0 ? "🏆 " : ""}${esc(g.k)} · <b>${g.n}</b></span><span class="small">${pct(g.n, cnt(R))}% · <span style="color:var(--green)">${g.j}</span>/<span class="r">${g.n - g.j}</span></span></div>${bar(g.n, porMot[0] ? porMot[0].n : 1, "#0b0b0b")}</div>`,
        )
        .join("") || `<p class="muted small">—</p>`
    }</div>
     <div class="card pad"><h3 style="margin-bottom:10px">${T("Justificadas vs. no justificadas", "Justified vs not")}</h3><div style="display:flex;height:22px;border-radius:6px;overflow:hidden;margin-bottom:8px"><div style="width:${pct(cnt(jus), cnt(R))}%;background:#1a9b5a"></div><div style="width:${pct(cnt(noj), cnt(R))}%;background:#d3121b"></div></div><div class="kv"><div><label>${T("Con permiso / justificadas", "Justified")}</label><span style="color:var(--green)"><b>${cnt(jus)}</b> (${pct(cnt(jus), cnt(R))}%) · ${fmtN(dias(jus))} ${T("días", "days")} · ${fmtN(hrs(jus))} h</span></div><div><label>${T("Sin permiso / no justificadas", "Not justified")}</label><span class="r"><b>${cnt(noj)}</b> (${pct(cnt(noj), cnt(R))}%) · ${fmtN(dias(noj))} ${T("días", "days")} · ${fmtN(hrs(noj))} h</span></div><div><label>${T("Faltas no justificadas", "Unjustified absences")}</label><span>${noj.filter((r) => r.data.tipo === "Falta").length}</span></div><div><label>${T("Retrasos no justificados", "Unjustified delays")}</label><span>${noj.filter((r) => r.data.tipo === "Retraso").length}</span></div></div></div></div>
    <div class="card pad"><h3 style="margin-bottom:10px">${T("Por empleado", "By employee")}</h3>${
      porEmp.length
        ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Empleado", "Employee")}</th><th class="num">${T("Registros", "Records")}</th><th class="num">${T("Faltas", "Absences")}</th><th class="num">${T("Retrasos", "Delays")}</th><th class="num">${T("Días", "Days")}</th><th class="num">${T("Horas", "Hours")}</th><th class="num">${T("Justificadas", "Justified")}</th><th class="num">${T("No justificadas", "Not justified")}</th></tr></thead><tbody>${porEmp
            .map((g) => {
              const a = R.filter((r) => (r.data.empleado || "—") === g.k);
              return `<tr data-emp="${esc(g.k)}" style="cursor:pointer"><td><b>${esc(g.k)}</b><div class="small muted">${esc((a[0] && a[0].data.cargo) || "")}</div></td><td class="num b">${g.n}</td><td class="num">${a.filter((r) => r.data.tipo === "Falta").length}</td><td class="num">${a.filter((r) => r.data.tipo === "Retraso").length}</td><td class="num">${fmtN(g.d)}</td><td class="num">${fmtN(g.h)}</td><td class="num" style="color:var(--green)">${g.j}</td><td class="num ${g.n - g.j ? "r b" : ""}">${g.n - g.j}</td></tr>`;
            })
            .join("")}</tbody></table></div>`
        : `<p class="muted small">${T("Sin registros en el periodo.", "No records.")}</p>`
    }</div></div>`;
  }
  const re = () => viewInasistencias(el);
  el.onchange = (e) => {
    const t = e.target;
    if (t.matches("[data-y]")) st.y = t.value;
    else if (t.matches("[data-m]")) st.m = t.value || curYM();
    else if (t.matches("[data-d1]")) st.d1 = t.value;
    else if (t.matches("[data-d2]")) st.d2 = t.value;
    else if (t.matches("[data-iemp]")) st.emp = t.value;
    else return;
    re();
  };
  el.onclick = (e) => {
    const q = (s) => e.target.closest(s);
    const p = q("[data-per]");
    if (p) {
      st.per = p.dataset.per;
      return re();
    }
    const tb = q(".seg [data-tab]");
    if (tb) {
      st.tab = tb.dataset.tab;
      return re();
    }
    if (q("[data-new]")) return openForm("inasistencias", null);
    const mm = q("[data-mym]");
    if (mm) {
      st.per = "mes";
      st.m = mm.dataset.mym;
      st.tab = "list";
      return re();
    }
    const em = q("tr[data-emp]");
    if (em) {
      st.emp = em.dataset.emp;
      st.tab = "list";
      return re();
    }
    if (q("[data-print]")) {
      const w = window.open("", "_blank");
      if (!w)
        return toast(T("Permite las ventanas emergentes", "Allow pop-ups"), 1);
      const css = documentCss();
      w.document.write(
        `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${T("Informe de inasistencias", "Absence report")}</title><style>${css}body{background:#fff;padding:18px;height:auto;overflow:auto}@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}.card{break-inside:avoid}}</style></head><body><div style="display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #c40000;padding-bottom:8px;margin-bottom:12px"><div><img src="${LOGO}" style="height:28px;background:#000;padding:3px 7px;border-radius:4px"><h2 style="margin:6px 0 0">${T("Informe de inasistencias y novedades del personal", "Staff absence report")}</h2></div><div style="text-align:right">${T("Periodo", "Period")}: <b>${esc(lbl)}</b>${st.emp ? `<br>${esc(st.emp)}` : ""}<br><span class="small">${fdt(new Date().toISOString())}</span></div></div><div class="ctw">${$("[data-rep]", el).innerHTML}</div><script>setTimeout(()=>print(),700)<\/script></body></html>`,
      );
      w.document.close();
    }
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installInasistencias() {
  /* ===================== INASISTENCIAS · días editables + estadísticas e informes ===================== */
  (function () {
    const M = MODS.inasistencias;
    const di = M.fields.findIndex((f) => f.k === "dias");
    const calcD = (d) =>
      d.fDesde
        ? d.fHasta
          ? Math.max(1, diffD(d.fDesde, d.fHasta) + 1)
          : 1
        : "";
    if (di >= 0)
      M.fields[di] = {
        k: "dias",
        l: ["Días perdidos", "Days lost"],
        t: "num",
        w: 1,
        hint: [
          "Se calcula con las fechas; puedes poner 0 si solo fueron horas",
          "Auto from dates; set 0 if only hours",
        ],
      };
    const hi = M.fields.find((f) => f.k === "horas");
    if (hi) hi.hint = ["Ej: 1.5 para hora y media", "e.g. 1.5"];
    const oc = M.onChange;
    M.onChange = (d, form, ctx) => {
      if (oc) oc(d, form, ctx);
      if (!form.dataset.inaw) {
        form.dataset.inaw = 1;
        S._inaDias = undefined;
        const mark = (e) => {
          if (e.target.dataset && e.target.dataset.k === "dias") {
            form.dataset.diasTouched = 1;
            S._inaDias = e.target.value;
          }
        };
        form.addEventListener("input", mark, true);
        form.addEventListener("change", mark, true);
      }
      const di2 = $('[data-k="dias"]', form);
      if (!di2 || form.dataset.diasTouched) return;
      const porHoras =
        ["Retraso"].includes(d.tipo) ||
        (num(d.horas) > 0 && !d.fHasta && ["Permiso"].includes(d.tipo));
      const v = porHoras ? 0 : calcD(d);
      if (String(di2.value) !== String(v)) {
        di2.value = v;
      }
    };
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      if (S._inaDias !== undefined && String(S._inaDias).trim() !== "") {
        d.dias = num(S._inaDias);
      } else if (d.dias === "" || d.dias == null) {
        d.dias = ["Retraso"].includes(d.tipo) ? 0 : calcD(d);
      }
      S._inaDias = undefined;
      d.dias = num(d.dias);
      if (d.dias < 0) {
        toast(
          T("Los días no pueden ser negativos", "Days cannot be negative"),
          1,
        );
        return false;
      }
      if (
        !d.dias &&
        !num(d.horas) &&
        !(await confirmBox(
          T(
            "El registro no tiene días ni horas perdidas. ¿Guardar de todas formas?",
            "No days or hours. Save anyway?",
          ),
        ))
      )
        return false;
      return ob ? ob(d, rec, ctx) : d;
    };
  })();

  (function () {
    if (ROUTES.inasistencias) ROUTES.inasistencias.fn = viewInasistencias;
  })();

  MS_KEYS.push("iemp");
}

export { INA_COL, viewInasistencias, installInasistencias };
