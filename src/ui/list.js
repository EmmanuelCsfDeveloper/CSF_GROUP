import { bySede, staffName } from "../core/data.js";
import { L, T, tr } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { lvl } from "../core/permissions.js";
import { MODS } from "../core/registro.js";
import { S } from "../core/state.js";
import {
  $,
  curYM,
  debounce,
  esc,
  fd,
  fmtN,
  money,
  monthName,
  norm,
  num,
  plateH,
  today,
} from "../core/utils.js";
import { showDetail } from "./detail.js";
import { openForm } from "./form.js";
import { msIs, msOpt } from "./multi-select.js";

/* ================= GENERIC LIST ================= */
/* Un registro con datos dañados no debe impedir ver el resto del listado */
function cellVal(c, r) {
  try {
    return cellHtml(c, r);
  } catch (e) {
    console.warn(e);
    return "—";
  }
}

function cellHtml(c, r) {
  const d = r.data;
  if (c.f) return c.f(r, d);
  const v = d[c.k];
  if (c.t === "money") return money(v);
  if (c.t === "date") return fd(v);
  if (c.t === "placa") return plateH(v);
  if (c.t === "staff") return esc(staffName(v));
  if (c.t === "tr") return esc(tr(v));
  return esc(v);
}

function csvExport(name, cols, rows) {
  const lines = [
    cols.map((c) => '"' + L(c.l).replace(/"/g, '""') + '"').join(";"),
  ];
  for (const r of rows) {
    lines.push(
      cols
        .map((c) => {
          let v = c.csv
            ? c.csv(r, r.data)
            : c.t === "staff"
              ? staffName(r.data[c.k])
              : r.data[c.k];
          if (v == null) v = "";
          return '"' + String(v).replace(/"/g, '""') + '"';
        })
        .join(";"),
    );
  }
  const blob = new Blob(["\ufeff" + lines.join("\n")], {
    type: "text/csv;charset=utf-8",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name + "_" + today() + ".csv";
  a.click();
}

/* ===== Periodo avanzado para listados (mes, año completo, varios meses, todo) y resumen agrupado ===== */
const ymShift = (ym, n) => {
  let [y, m] = String(ym).split("-").map(Number);
  m += n;
  while (m < 1) {
    m += 12;
    y--;
  }
  while (m > 12) {
    m -= 12;
    y++;
  }
  return y + "-" + String(m).padStart(2, "0");
};

function lvPer(st) {
  const pm = st.pm || "mes";
  if (pm === "anio") return st.year ? (f) => f.startsWith(st.year + "-") : null;
  if (pm === "multi") {
    const s = new Set(
      String(st.months || "")
        .split("||")
        .filter(Boolean),
    );
    return s.size ? (f) => s.has(f.slice(0, 7)) : null;
  }
  if (pm === "todo") return null;
  return st.month ? (f) => f.startsWith(st.month) : null;
}

function lvPerLabel(st) {
  const pm = st.pm || "mes";
  if (pm === "anio")
    return st.year
      ? T("Año completo ", "Full year ") + st.year
      : T("Todo el historial", "All time");
  if (pm === "multi") {
    const m = String(st.months || "")
      .split("||")
      .filter(Boolean)
      .sort();
    return !m.length
      ? T("Todo el historial", "All time")
      : m.length === 1
        ? monthName(m[0])
        : m.length + " " + T("meses seleccionados", "selected months");
  }
  if (pm === "todo") return T("Todo el historial", "All time");
  return st.month ? monthName(st.month) : T("Todo el historial", "All time");
}

function listView(mod, el, o = {}) {
  const M = MODS[mod];
  const st =
    S.params[mod] ||
    (S.params[mod] = {
      q: "",
      tab: (M.tabs && M.tabs[0].k) || "",
      month: M.monthKey ? M.monthDefault || curYM() : "",
      status: "",
      sort: M.sort || null,
      dir: -1,
    });
  const all = bySede(o.rows || S.cache[mod] || []);
  let rows = all;
  if (M.tabs) {
    const tb = M.tabs.find((t) => t.k === st.tab) || M.tabs[0];
    rows = rows.filter((r) => tb.fn(r.data, r));
  }
  if (M.periodPro && !st.pm) {
    st.pm = st.month ? "mes" : "todo";
    st.grp = st.grp || "mes";
  }
  if (M.monthKey && !M.periodPro && st.month)
    rows = rows.filter((r) =>
      String(r.data[M.monthKey] || "").startsWith(st.month),
    );
  if (M.statusKey && st.status)
    rows = rows.filter((r) =>
      msIs(st.status, M.statusFn ? M.statusFn(r.data, r) : r.data[M.statusKey]),
    );
  if (st.q) {
    const q = norm(st.q);
    rows = rows.filter((r) =>
      norm(JSON.stringify(r.data) + " " + staffName(r.created_by)).includes(q),
    );
  }
  let perBase = null;
  if (M.periodPro) {
    perBase = rows;
    const pf = lvPer(st);
    if (pf) rows = rows.filter((r) => pf(String(r.data[M.monthKey] || "")));
  }
  const cols = M.cols.filter((c) => !c.show || c.show());
  if (st.sort) {
    const c = cols.find((x) => x.k === st.sort) || { k: st.sort };
    const na = c.t === "money" || c.t === "num";
    const dk = M.monthKey || "fecha";
    const val = (r) => {
      let v = c.sv ? c.sv(r) : r.data[c.k];
      if (c.t === "tr" && v) v = tr(v);
      return v;
    };
    const emp = (v) =>
      v == null ||
      String(v).trim() === "" ||
      (na && !num(v) && String(v).trim() !== "0");
    rows = [...rows].sort((a, b) => {
      const va = val(a),
        vb = val(b),
        ea = emp(va),
        eb = emp(vb);
      if (ea !== eb) return ea ? 1 : -1;
      let x = 0;
      if (!ea)
        x =
          na || typeof va === "number"
            ? num(va) - num(vb)
            : String(va).trim().localeCompare(String(vb).trim(), "es", {
                numeric: true,
                sensitivity: "base",
              });
      return (
        x * st.dir ||
        String(b.data[dk] || "").localeCompare(String(a.data[dk] || "")) ||
        String(b.created_at || "").localeCompare(String(a.created_at || ""))
      );
    });
  }
  const months = M.monthKey
    ? [
        ...new Set(
          all
            .map((r) => String(r.data[M.monthKey] || "").slice(0, 7))
            .filter((x) => /^\d{4}-\d{2}$/.test(x)),
        ),
      ]
        .concat(curYM())
        .filter((v, i, a) => a.indexOf(v) === i)
        .sort()
        .reverse()
    : [];
  const statuses = M.statusKey
    ? M.statuses || [
        ...new Set(
          all
            .map((r) =>
              M.statusFn ? M.statusFn(r.data, r) : r.data[M.statusKey],
            )
            .filter(Boolean),
        ),
      ]
    : [];
  const limit = st.limit || 300;
  let h = "";
  if (M.tabs)
    h += `<div class="tabs">${M.tabs.map((t) => `<button data-tab="${t.k}" class="${t.k === st.tab ? "on" : ""}">${esc(L(t.l))} <span class="muted small">${all.filter((r) => t.fn(r.data, r)).length}</span></button>`).join("")}</div>`;
  if (M.periodPro) {
    const pm = st.pm || "mes";
    const years = [...new Set(months.map((x) => x.slice(0, 4)))]
      .sort()
      .reverse();
    if (pm === "anio" && !st.year) st.year = curYM().slice(0, 4);
    const cntM = (x) =>
      all.filter((r) => String(r.data[M.monthKey] || "").startsWith(x)).length;
    h += `<div class="toolbar" style="margin-bottom:10px"><div class="seg">${[
      ["mes", T("Por mes", "By month")],
      ["anio", T("Año completo", "Full year")],
      ["multi", T("Varios meses", "Several months")],
      ["todo", T("Todo", "All time")],
    ]
      .map(
        ([k, l]) =>
          `<button data-pmode="${k}" class="${pm === k ? "on" : ""}">${l}</button>`,
      )
      .join("")}</div>`;
    if (pm === "mes")
      h += `<button class="btn sm" data-pshift="-1" title="${T("Mes anterior", "Previous month")}" ${!st.month ? "disabled" : ""}>‹</button><select data-pmonth style="font-weight:700;min-width:180px"><option value="">${T("Todos los meses", "All months")}</option>${months.map((x) => `<option value="${x}" ${x === st.month ? "selected" : ""}>${esc(monthName(x))} (${cntM(x)})</option>`).join("")}</select><button class="btn sm" data-pshift="1" title="${T("Mes siguiente", "Next month")}" ${!st.month || st.month >= curYM() ? "disabled" : ""}>›</button>`;
    if (pm === "anio")
      h += `<button class="btn sm" data-yshift="-1" ${st.year <= years[years.length - 1] ? "disabled" : ""}>‹</button><select data-pyear style="font-weight:700;min-width:180px">${years.map((y) => `<option value="${y}" ${y === st.year ? "selected" : ""}>${T("Año completo ", "Full year ")}${y} (${cntM(y + "-")})</option>`).join("")}</select><button class="btn sm" data-yshift="1" ${st.year >= years[0] ? "disabled" : ""}>›</button>`;
    if (pm === "multi")
      h += `<select data-pmeses><option value="">${T("Elige los meses…", "Pick months…")}</option>${msOpt(st.months)}${months.map((x) => `<option value="${x}">${esc(monthName(x))} (${cntM(x)})</option>`).join("")}</select>${years
        .slice(0, 4)
        .map(
          (y) =>
            `<button class="btn sm" data-pyq="${y}" title="${T("Agregar o quitar todos los meses de ", "Add or remove all months of ")}${y}">${T("Meses de ", "Months of ")}${y}</button>`,
        )
        .join("")}`;
    if (pm !== "mes")
      h += `<span class="small muted" style="margin-left:6px">${T("Agrupar", "Group by")}</span><div class="seg">${[["mes", T("Mes", "Month")], ["anio", T("Año", "Year")], ...(M.statusKey ? [["tipo", T("Tipo", "Type")]] : []), ["", T("No", "None")]].map(([k, l]) => `<button data-grp="${k}" class="${(st.grp || "") === k ? "on" : ""}">${l}</button>`).join("")}</div>`;
    h += `</div>`;
  }
  h += `<div class="toolbar"><div class="search">${ic("search")}<input data-q placeholder="${T("Buscar…", "Search…")}" value="${esc(st.q)}"></div>`;
  if (M.monthKey && !M.periodPro)
    h += `<select data-month><option value="">${T("Todos los meses", "All months")}</option>${months.map((x) => `<option value="${x}" ${x === st.month ? "selected" : ""}>${esc(monthName(x))}</option>`).join("")}</select>`;
  if (M.statusKey)
    h += `<select data-status><option value="">${T("Todos los estados", "All statuses")}</option>${msOpt(st.status)}${statuses.map((x) => `<option value="${esc(x)}" ${x === st.status ? "selected" : ""}>${esc(tr(x))}</option>`).join("")}</select>`;
  h += `${o.tools || ""}<div class="sp"></div><span class="muted small">${rows.length} ${T("registros", "records")}</span><button class="btn sm" data-csv>${ic("dl", 15)} CSV</button>`;
  if (lvl(mod) >= 2 && !M.noNew)
    h += `<button class="btn pri" data-new>${ic("plus", 16)} ${esc(L(M.newL || ["Nuevo", "New"]))}</button>`;
  h += "</div>";
  if (M.periodPro && M.periodSum) h += lvPeriodPanel(mod, M, st, rows, perBase);
  if (o.above) h += o.above(rows);
  if (!rows.length)
    h += `<div class="card empty"><h3>${T("Sin registros", "No records")}</h3><p style="margin:0">${lvl(mod) >= 2 && !M.noNew ? T("Crea el primero con el botón “Nuevo”.", "Create the first one with “New”.") : T("No hay información para mostrar con estos filtros.", "Nothing to show with these filters.")}</p></div>`;
  else {
    h += `<div class="tbl-wrap"><table class="tbl"><thead><tr>${cols
      .map((c) => {
        const on = st.sort === c.k,
          isN = c.t === "money" || c.t === "num",
          isD = c.t === "date";
        const nx = on ? -st.dir : isN || isD ? -1 : 1;
        const tip = isN
          ? nx < 0
            ? T("Ordenar de mayor a menor", "Sort high to low")
            : T("Ordenar de menor a mayor", "Sort low to high")
          : isD
            ? nx < 0
              ? T("Ordenar del más reciente al más antiguo", "Newest first")
              : T("Ordenar del más antiguo al más reciente", "Oldest first")
            : nx > 0
              ? T("Ordenar de la A a la Z", "Sort A to Z")
              : T("Ordenar de la Z a la A", "Sort Z to A");
        return `<th data-sort="${c.k}" class="lvsort ${on ? "on" : ""} ${c.t === "money" || c.num ? "num" : ""}" title="${tip}" aria-sort="${on ? (st.dir > 0 ? "ascending" : "descending") : "none"}">${esc(L(c.l))}<span class="si">${on ? (st.dir > 0 ? "▲" : "▼") : "⇅"}</span></th>`;
      })
      .join("")}</tr></thead><tbody>`;
    for (const r of rows.slice(0, limit))
      h += `<tr data-id="${r.id}">${cols.map((c) => `<td class="${c.t === "money" || c.num ? "num" : ""} ${c.nw ? "nw" : ""}">${cellVal(c, r)}</td>`).join("")}</tr>`;
    h += "</tbody>";
    if (cols.some((c) => c.sum))
      h += `<tfoot><tr>${cols.map((c, i) => `<td class="${c.t === "money" || c.num ? "num" : ""}">${c.sum ? money(rows.reduce((s, r) => s + num(c.sv ? c.sv(r) : r.data[c.k]), 0)) : i === 0 ? T("Total", "Total") : ""}</td>`).join("")}</tr></tfoot>`;
    h += "</table></div>";
    if (rows.length > limit)
      h += `<div style="text-align:center;margin-top:12px"><button class="btn" data-more>${T("Mostrar más", "Show more")} (${rows.length - limit})</button></div>`;
  }
  el.innerHTML = h;
  const rer = () => listView(mod, el, o);
  const qi = $("[data-q]", el);
  if (qi) {
    qi.oninput = debounce(() => {
      st.q = qi.value;
      rer();
      const n = $("[data-q]", el);
      if (!n) return;
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    }, 250);
  }
  el.onclick = (e) => {
    const t = e.target.closest("[data-tab]");
    if (t) {
      st.tab = t.dataset.tab;
      rer();
      return;
    }
    if (M.periodPro) {
      const pmb = e.target.closest("[data-pmode]");
      if (pmb) {
        st.pm = pmb.dataset.pmode;
        if (st.pm === "mes" && !st.month) st.month = curYM();
        if (st.pm === "anio" && !st.year)
          st.year = (st.month || curYM()).slice(0, 4);
        if (st.pm === "multi" && !st.months && st.month) st.months = st.month;
        st.limit = 0;
        rer();
        return;
      }
      const ps = e.target.closest("[data-pshift]");
      if (ps) {
        st.month = ymShift(st.month || curYM(), +ps.dataset.pshift);
        rer();
        return;
      }
      const ys = e.target.closest("[data-yshift]");
      if (ys) {
        st.year = String(+st.year + +ys.dataset.yshift);
        rer();
        return;
      }
      const pyq = e.target.closest("[data-pyq]");
      if (pyq) {
        const y = pyq.dataset.pyq;
        const cur = new Set(
          String(st.months || "")
            .split("||")
            .filter(Boolean),
        );
        const ym = months.filter((x) => x.startsWith(y + "-"));
        const allIn = ym.every((x) => cur.has(x));
        ym.forEach((x) => (allIn ? cur.delete(x) : cur.add(x)));
        st.months = [...cur].sort().join("||");
        rer();
        return;
      }
      const gb = e.target.closest("[data-grp]");
      if (gb) {
        st.grp = gb.dataset.grp;
        rer();
        return;
      }
      const gsb = e.target.closest("[data-gsort]");
      if (gsb) {
        const k = gsb.dataset.gsort;
        if (st.gsort === k) st.gdir = -(st.gdir || -1);
        else {
          st.gsort = k;
          st.gdir = k === "k" ? 1 : -1;
        }
        rer();
        return;
      }
      const gs = e.target.closest("[data-gsel]");
      if (gs) {
        const k = gs.dataset.gsel,
          g = st.grp;
        if (g === "mes") {
          st.pm = "mes";
          st.month = k;
        } else if (g === "anio") {
          st.pm = "anio";
          st.year = k;
        } else if (g === "tipo") {
          st.status = k;
        }
        rer();
        return;
      }
      if (e.target.closest("[data-gcsv]")) {
        const G = lvGroups(M, st, rows);
        return csvExport(
          mod + "_resumen_" + (st.grp || ""),
          [
            {
              k: "k",
              l: [
                st.grp === "tipo" ? "Tipo" : st.grp === "anio" ? "Año" : "Mes",
                "",
              ],
              csv: (r) => r.lbl,
            },
            { k: "n", l: ["Registros", ""], csv: (r) => r.n },
            { k: "si", l: ["Sin IVA", ""], csv: (r) => Math.round(r.si) },
            {
              k: "iva",
              l: ["IVA", ""],
              csv: (r) => Math.round(r.t - r.si),
            },
            { k: "t", l: ["Total", ""], csv: (r) => Math.round(r.t) },
          ],
          G,
        );
      }
    }
    const s = e.target.closest("[data-sort]");
    if (s) {
      if (st.sort === s.dataset.sort) st.dir *= -1;
      else {
        const c = cols.find((x) => x.k === s.dataset.sort) || {};
        st.sort = s.dataset.sort;
        st.dir = c.t === "money" || c.t === "num" || c.t === "date" ? -1 : 1;
      }
      rer();
      return;
    }
    if (e.target.closest("[data-new]")) {
      (o.onNew || (() => openForm(mod, null)))();
      return;
    }
    if (e.target.closest("[data-csv]")) {
      csvExport(mod, cols, rows);
      return;
    }
    if (e.target.closest("[data-more]")) {
      st.limit = limit + 500;
      rer();
      return;
    }
    const tr = e.target.closest("tr[data-id]");
    if (tr) {
      const r = (S.cache[mod] || o.rows || []).find(
        (x) => x.id === tr.dataset.id,
      );
      if (r) (o.onOpen || showDetail)(mod, r);
    }
  };
  el.onchange = (e) => {
    if (e.target.matches("[data-month]")) {
      st.month = e.target.value;
      rer();
    }
    if (e.target.matches("[data-status]")) {
      st.status = e.target.value;
      rer();
    }
    if (e.target.matches("[data-pmonth]")) {
      st.month = e.target.value;
      st.limit = 0;
      rer();
    }
    if (e.target.matches("[data-pyear]")) {
      st.year = e.target.value;
      st.limit = 0;
      rer();
    }
    if (e.target.matches("[data-pmeses]")) {
      st.months = e.target.value;
      st.limit = 0;
      rer();
    }
  };
}

function lvGroups(M, st, rows) {
  const g = st.grp,
    m = {};
  for (const r of rows) {
    const f = String(r.data[M.monthKey] || "");
    const k =
      g === "anio"
        ? f.slice(0, 4)
        : g === "tipo"
          ? (M.statusFn ? M.statusFn(r.data, r) : r.data[M.statusKey]) || "—"
          : f.slice(0, 7);
    if (!k) continue;
    const a = M.periodSum(r.data);
    m[k] = m[k] || { k, n: 0, t: 0, si: 0 };
    m[k].n++;
    m[k].t += a.t;
    m[k].si += a.si;
  }
  return Object.values(m)
    .map((x) =>
      Object.assign(x, {
        lbl: g === "mes" ? monthName(x.k) : g === "anio" ? x.k : tr(x.k),
      }),
    )
    .sort((a, b) => {
      const gs = st.gsort,
        gd = st.gdir || -1;
      if (gs === "t" || gs === "n" || gs === "si")
        return (a[gs] - b[gs]) * gd || String(b.k).localeCompare(String(a.k));
      if (gs === "k")
        return (
          String(a.k).localeCompare(String(b.k), "es", {
            numeric: true,
            sensitivity: "base",
          }) * gd
        );
      return g === "tipo" ? b.t - a.t : String(b.k).localeCompare(String(a.k));
    });
}

function lvPeriodPanel(mod, M, st, rows, base) {
  const pm = st.pm || "mes";
  const S2 = (a) =>
    a.reduce(
      (s, r) => {
        const x = M.periodSum(r.data);
        s.t += x.t;
        s.si += x.si;
        return s;
      },
      { t: 0, si: 0 },
    );
  const tot = S2(rows);
  const lbl = lvPerLabel(st);
  const ms = new Set(
    rows
      .map((r) => String(r.data[M.monthKey] || "").slice(0, 7))
      .filter(Boolean),
  );
  let cmp = "";
  if (pm === "mes" && st.month && base) {
    const pr = S2(
      base.filter((r) =>
        String(r.data[M.monthKey] || "").startsWith(ymShift(st.month, -1)),
      ),
    );
    if (pr.t) {
      const d = Math.round(((tot.t - pr.t) / pr.t) * 1000) / 10;
      cmp = `<span style="color:${d > 0 ? "var(--red)" : "var(--green)"};font-weight:700">${d > 0 ? "▲" : "▼"} ${Math.abs(d)}%</span> ${T("vs", "vs")} ${esc(monthName(ymShift(st.month, -1)))} (${money(pr.t)})`;
    }
  }
  if (pm === "anio" && st.year && base) {
    const pr = S2(
      base.filter((r) =>
        String(r.data[M.monthKey] || "").startsWith(+st.year - 1 + "-"),
      ),
    );
    if (pr.t) {
      const d = Math.round(((tot.t - pr.t) / pr.t) * 1000) / 10;
      cmp = `<span style="color:${d > 0 ? "var(--red)" : "var(--green)"};font-weight:700">${d > 0 ? "▲" : "▼"} ${Math.abs(d)}%</span> ${T("vs año", "vs year")} ${+st.year - 1} (${money(pr.t)})`;
    }
  }
  const filt = !!(st.q || st.status);
  let h = `<div class="grid g4" style="margin-bottom:12px"><div class="card kpi" ${filt ? 'style="outline:2px solid var(--red);outline-offset:-2px"' : ""}><div class="l" title="${esc(
    pm === "multi"
      ? String(st.months || "")
          .split("||")
          .filter(Boolean)
          .sort()
          .map((x) => monthName(x))
          .join(", ")
      : lbl,
  )}">${filt ? T("Total del filtro", "Filtered total") : T("Total gastos", "Total expenses")} · ${esc(lbl)}</div><div class="v">${money(tot.t)}</div><div class="s">${cmp || (filt ? T("Solo los registros del filtro actual", "Only filtered records") : "")}</div></div>
   <div class="card kpi" title="${T("Si un gasto no tiene registrado el valor sin IVA, se toma su total (sin IVA descontable)", "If no pre-VAT amount is recorded, the total is used")}"><div class="l">${T("Sin IVA / IVA", "Pre-VAT / VAT")}</div><div class="v">${money(tot.si)}</div><div class="s">IVA ${money(tot.t - tot.si)} · ${T("gastos sin valor sin IVA cuentan por su total", "no pre-VAT amount = total")}</div></div>
   <div class="card kpi"><div class="l">${T("Registros", "Records")}</div><div class="v">${fmtN(rows.length)}</div><div class="s">${T("Promedio por registro", "Average per record")} ${money(rows.length ? tot.t / rows.length : 0)}</div></div>
   <div class="card kpi"><div class="l">${pm === "mes" ? T("Mayor gasto del mes", "Largest expense") : T("Promedio mensual", "Monthly average")}</div>${
     pm === "mes"
       ? (() => {
           const mx = rows
             .slice()
             .sort((a, b) => M.periodSum(b.data).t - M.periodSum(a.data).t)[0];
           return mx
             ? `<div class="v">${money(M.periodSum(mx.data).t)}</div><div class="s">${esc(String(mx.data.proveedor || "").slice(0, 40))}${mx.data[M.statusKey] ? " · " + esc(tr(mx.data[M.statusKey])) : ""}</div>`
             : `<div class="v">—</div>`;
         })()
       : `<div class="v">${money(ms.size ? tot.t / ms.size : 0)}</div><div class="s">${ms.size} ${ms.size === 1 ? T("mes con registros", "month with records") : T("meses con registros", "months with records")}</div>`
   }</div></div>`;
  if (pm !== "mes" && st.grp && rows.length) {
    const G = lvGroups(M, st, rows);
    const mx = Math.max(...G.map((x) => x.t), 1);
    h += `<div class="card" style="margin-bottom:14px;overflow:hidden"><div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid var(--line,#eee);gap:8px;flex-wrap:wrap"><b>${st.grp === "anio" ? T("Gastos agrupados por año", "Expenses by year") : st.grp === "tipo" ? T("Gastos agrupados por tipo", "Expenses by type") : T("Gastos agrupados por mes", "Expenses by month")}</b><span style="display:flex;gap:8px;align-items:center"><span class="small muted">${T("Clic en una fila para ver su detalle", "Click a row to drill in")}</span><button class="btn sm" data-gcsv>${ic("dl", 14)} CSV</button></span></div>
    <div class="tbl-wrap" style="border:0;border-radius:0;max-height:420px;overflow:auto"><table class="tbl"><thead><tr>${(() => {
      const Hs = (k, l, cl) => {
        const on = st.gsort === k;
        return `<th data-gsort="${k}" class="lvsort ${on ? "on" : ""} ${cl || ""}" title="${T("Ordenar", "Sort")}">${l}<span class="si">${on ? ((st.gdir || -1) > 0 ? "▲" : "▼") : "⇅"}</span></th>`;
      };
      return (
        Hs(
          "k",
          st.grp === "anio"
            ? T("Año", "Year")
            : st.grp === "tipo"
              ? T("Tipo", "Type")
              : T("Mes", "Month"),
        ) +
        Hs("n", T("Registros", "Records"), "num") +
        Hs("si", T("Sin IVA", "Pre-VAT"), "num") +
        `<th class="num">IVA</th>` +
        Hs("t", "Total", "num")
      );
    })()}<th style="width:30%">${T("Participación", "Share")}</th></tr></thead><tbody>${G.map((x) => `<tr data-gsel="${esc(x.k)}" style="cursor:pointer"><td><b>${esc(x.lbl)}</b></td><td class="num">${fmtN(x.n)}</td><td class="num">${money(x.si)}</td><td class="num">${money(x.t - x.si)}</td><td class="num"><b>${money(x.t)}</b></td><td><div style="display:flex;align-items:center;gap:8px"><div style="flex:1;height:8px;background:#eee;border-radius:4px"><div style="height:8px;width:${(Math.max(0, x.t) / mx) * 100}%;background:var(--red);border-radius:4px"></div></div><span class="small muted nw" style="width:44px;text-align:right">${tot.t ? Math.round((x.t / tot.t) * 1000) / 10 : 0}%</span></div></td></tr>`).join("")}</tbody><tfoot><tr><td>${T("Total", "Total")} · ${G.length} ${st.grp === "anio" ? (G.length === 1 ? T("año", "year") : T("años", "years")) : st.grp === "tipo" ? (G.length === 1 ? T("tipo", "type") : T("tipos", "types")) : G.length === 1 ? T("mes", "month") : T("meses", "months")}</td><td class="num">${fmtN(rows.length)}</td><td class="num">${money(tot.si)}</td><td class="num">${money(tot.t - tot.si)}</td><td class="num">${money(tot.t)}</td><td></td></tr></tfoot></table></div></div>`;
  }
  return h;
}

export {
  cellVal,
  csvExport,
  ymShift,
  lvPer,
  lvPerLabel,
  listView,
  lvGroups,
  lvPeriodPanel,
};
