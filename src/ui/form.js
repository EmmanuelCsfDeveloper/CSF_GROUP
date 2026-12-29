import { render } from "../app/shell.js";
import { subirArchivo } from "../core/attachments.js";
import { loadMotos, loadStaff, motoBy, saveRec } from "../core/data.js";
import { L, T, tr } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { lvl, myLoc } from "../core/permissions.js";
import { MODS } from "../core/registro.js";
import { S, SEDES } from "../core/state.js";
import { SB } from "../core/supabase.js";
import {
  $,
  $$,
  errMsg,
  esc,
  mIn,
  money,
  moneyFmt,
  monthName,
  num,
  plateN,
  sedeN,
  toast,
} from "../core/utils.js";
import { computeAlerts } from "../features/alertas/index.js";
import { CLI_MAP, clientSync } from "../features/clientes/modulo.js";
import { canEditLocked } from "../features/inventario/datos.js";
import {
  bindInvoiceScan,
  invoiceScanBlock,
} from "../services/lectura-facturas.js";
import { CB_SRC } from "./combo.js";
import { modal } from "./modal.js";

/* ================= FORM ENGINE ================= */
const YN = ["Sí", "No"];

function fieldVal(f, data) {
  let v = data[f.k];
  if (f.t === "calc") return f.calc(data);
  return v;
}

function inputHtml(f, v, ctx) {
  const id = "f_" + f.k,
    ro = f.ro ? "readonly" : "";
  const val = v ?? "";
  switch (f.t) {
    case "textarea":
      return `<textarea id="${id}" data-k="${f.k}" ${ro}>${esc(val)}</textarea>`;
    case "sel":
    case "bool": {
      const o =
        f.t === "bool"
          ? YN
          : typeof f.opts === "function"
            ? f.opts(ctx)
            : f.opts;
      return `<select id="${id}" data-k="${f.k}" ${f.ro ? "disabled" : ""}><option value="">—</option>${o
        .map((x) => {
          const [vv, ll] = Array.isArray(x) ? x : [x, tr(x)];
          return `<option value="${esc(vv)}" ${String(vv) === String(val) ? "selected" : ""}>${esc(ll)}</option>`;
        })
        .join("")}</select>`;
    }
    case "cbsel": {
      const o = CB_SRC[f.src] ? CB_SRC[f.src]() : [];
      const cur = o.find((x) => String(x[0]) === String(val));
      return `<div class="cb" data-src="${f.src}" data-cbk="${f.k}"><input class="cb-in" autocomplete="off" placeholder="${esc(f.ph ? T(...f.ph) : "")}" value="${esc(cur ? cur[1] : val || "")}"><input type="hidden" id="${id}" data-k="${f.k}" data-c="${f.k}" value="${esc(val)}"></div>`;
    }
    case "placa": {
      if (f.combo) {
        const m = motoBy(val);
        return `<div class="cb" data-src="resMoto" data-cbk="${f.k}"><input class="cb-in" autocomplete="off" placeholder="${esc(T("Escribe placa, marca o referencia (ej. 450MT, Hyper)…", "Type plate, make or model…"))}" value="${esc(m ? m.placa + " — " + ((m.marca || "") + " " + (m.modelo || "")).trim() : val)}"><input type="hidden" id="${id}" data-k="${f.k}" data-c="${f.k}" value="${esc(val)}"></div>`;
      }
      const ms = S.motos.filter(
        (m) =>
          (f.all || m.estado !== "Vendida") &&
          (!ctx.sede || !f.bySede || m.sede === ctx.sede || m.placa === val),
      );
      return `<input id="${id}" data-k="${f.k}" list="dl_${id}" value="${esc(val)}" placeholder="ABC12D" autocomplete="off" style="text-transform:uppercase"><datalist id="dl_${id}">${ms.map((m) => `<option value="${m.placa}">${esc((m.marca || "") + " " + (m.modelo || ""))} · ${sedeN(m.sede)}</option>`).join("")}</datalist>`;
    }
    case "staff": {
      return `<select id="${id}" data-k="${f.k}"><option value="">—</option>${S.staff
        .filter((s) => s.active)
        .map(
          (s) =>
            `<option value="${esc(s.email)}" ${s.email === val ? "selected" : ""}>${esc(s.name)}</option>`,
        )
        .join(
          "",
        )}${val && !S.staff.find((s) => s.email === val) ? `<option selected value="${esc(val)}">${esc(val)}</option>` : ""}</select>`;
    }
    case "calc":
      return `<input id="${id}" data-k="${f.k}" readonly value="${esc(f.fmt ? f.fmt(val) : val)}">`;
    case "money":
    case "num":
      return `<input id="${id}" data-k="${f.k}" type="text" inputmode="decimal" value="${val === "" || val == null ? "" : f.t === "money" ? mIn(num(val)) : val}" ${ro} ${f.t === "money" ? "data-money" : ""}>`;
    case "date":
      return `<input id="${id}" data-k="${f.k}" type="date" value="${esc(val)}" ${ro}>`;
    case "time":
      return `<input id="${id}" data-k="${f.k}" type="time" value="${esc(val)}" ${ro}>`;
    case "email":
      return `<input id="${id}" data-k="${f.k}" type="email" value="${esc(val)}" ${ro}>`;
    case "tel":
      return `<input id="${id}" data-k="${f.k}" type="tel" value="${esc(val)}" ${ro}>`;
    default:
      return `<input id="${id}" data-k="${f.k}" type="text" value="${esc(val)}" ${ro} ${f.upper ? 'style="text-transform:uppercase"' : ""}>`;
  }
}

function subHtml(f, rows) {
  rows = rows && rows.length ? rows : [];
  const EL =
    (MODS[S._formMod] || {}).superEdit &&
    typeof canEditLocked === "function" &&
    canEditLocked();
  const cols = f.cols;
  const cell = (c, r, i) => {
    const v = r[c.k] ?? "";
    if (c.t === "sel" && c.search) {
      const o = typeof c.opts === "function" ? c.opts() : c.opts;
      const cur = o.find((x) => Array.isArray(x) && String(x[0]) === String(v));
      const lbl = cur ? cur[1] : r.desc || v || "";
      const dis = r._lock && c.lock && !EL;
      return `<div class="cb" data-cbk="${c.k}"><input class="cb-in" autocomplete="off" placeholder="${esc(T("Escribe para buscar…", "Type to search…"))}" value="${esc(lbl)}" ${dis ? "disabled" : ""}><input type="hidden" data-c="${c.k}" value="${esc(v)}"></div>`;
    }
    if (c.t === "sel") {
      const o = typeof c.opts === "function" ? c.opts() : c.opts;
      return `<select data-c="${c.k}" ${r._lock && c.lock && !EL ? "disabled" : ""}><option value=""></option>${o
        .map((x) => {
          const [vv, ll] = Array.isArray(x) ? x : [x, tr(x)];
          return `<option value="${esc(vv)}" ${String(vv) === String(v) ? "selected" : ""}>${esc(ll)}</option>`;
        })
        .join("")}</select>`;
    }
    if (c.t === "date")
      return `<input type="date" data-c="${c.k}" value="${esc(v)}" ${r._lock && c.lock && !EL ? "disabled" : ""}>`;
    if (c.t === "money" || c.t === "num")
      return `<input data-c="${c.k}" inputmode="decimal" ${c.t === "money" ? "data-money" : ""} value="${v === "" ? "" : c.t === "money" ? mIn(num(v)) : v}" ${r._lock && c.lock && !EL ? "disabled" : ""} style="text-align:right">`;
    return `<input data-c="${c.k}" value="${esc(v)}" ${r._lock && c.lock && !EL ? "disabled" : ""}>`;
  };
  return `<div class="sub" data-sub="${f.k}"><table><thead><tr>${cols.map((c) => `<th style="${c.w ? "width:" + c.w : ""}">${esc(L(c.l))}</th>`).join("")}<th style="width:34px"></th></tr></thead><tbody>${rows.map((r, i) => `<tr data-lock="${r._lock ? 1 : ""}" data-extra='${esc(JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => !cols.find((c) => c.k === k)))))}'>${cols.map((c) => `<td>${cell(c, r, i)}</td>`).join("")}<td>${r._lock && !EL ? '<span title="' + T("Registrado", "Recorded") + '">🔒</span>' : `<button type="button" class="x" data-rm title="${r._lock ? T("Quitar (se revierte el movimiento de inventario)", "Remove (inventory movement is reversed)") : ""}">${ic("x", 14)}</button>`}</td></tr>`).join("")}</tbody></table><div class="addrow"><button type="button" class="btn sm" data-add="${f.k}">${ic("plus", 14)} ${esc(L(f.addL || ["Agregar fila", "Add row"]))}</button><span class="small b" data-subtot="${f.k}"></span></div></div>`;
}

function readSub(wrap, f) {
  return $$("tbody tr", wrap)
    .map((tr) => {
      const o = JSON.parse(tr.dataset.extra || "{}");
      for (const c of f.cols) {
        const el = $(`[data-c="${c.k}"]`, tr);
        let v = el.value;
        if (c.t === "money" || c.t === "num") v = v === "" ? "" : num(v);
        o[c.k] = v;
      }
      if (tr.dataset.lock) o._lock = true;
      return o;
    })
    .filter((o) => f.cols.some((c) => o[c.k] !== "" && o[c.k] != null));
}

async function openForm(mod, rec, opt = {}) {
  S._formMod = mod;
  const prevSnap = rec ? JSON.parse(JSON.stringify(rec)) : null;
  const M = MODS[mod];
  const data = Object.assign({}, opt.preset || {}, rec ? rec.data : {});
  if (!rec)
    for (const f of M.fields)
      if (f.def !== undefined && data[f.k] === undefined)
        data[f.k] = typeof f.def === "function" ? f.def(data) : f.def;
  let privRec = null,
    privData = {};
  const privMod = mod + "_priv",
    hasPriv = M.fields.some((f) => f.priv) && lvl(privMod) >= 1;
  if (hasPriv && rec) {
    /* Si esto falla no se abre el formulario: los datos privados saldrían vacíos y al guardar
       reemplazarían a los reales */
    const { data: pr, error } = await SB.from("records")
      .select("*")
      .eq("module", privMod)
      .eq("ref", rec.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (pr) {
      privRec = pr;
      privData = pr.data;
    }
  }
  Object.assign(data, privData);
  const scoped = M.sede !== false;
  let sede = rec
    ? rec.sede
    : opt.sede ||
      (myLoc() !== "ALL" ? myLoc() : S.sede !== "ALL" ? S.sede : "MED");
  const ctx = { sede, rec, data };
  if (M.needMotos) await loadMotos();
  if (M.needStaff && !S.staff.length) await loadStaff();
  if (M.prepare) await M.prepare(ctx);
  const visible = M.fields.filter((f) => (!f.priv || hasPriv) && !f.hidden);
  let h = '<form class="form" novalidate>';
  if (M.scan && lvl(mod) >= 2) h += invoiceScanBlock(mod);
  if (scoped)
    h += `<div class="f w2"><label>${T("Sede", "Location")} <span class="req">*</span></label><select data-sede ${myLoc() !== "ALL" ? "disabled" : ""}>${Object.entries(
      SEDES,
    )
      .map(
        ([k, v]) =>
          `<option value="${k}" ${k === sede ? "selected" : ""}>${v}</option>`,
      )
      .join("")}</select></div>`;
  for (const f of visible) {
    if (f.sec)
      h += `<div class="fsec">${esc(L(f.sec))}${f.priv ? `<span class="lock">${T("Solo autorizados", "Restricted")}</span>` : ""}</div>`;
    if (f.t === "list") {
      h += `<div class="f w6" data-wrap="${f.k}"><label>${esc(L(f.l))}</label>${subHtml(f, data[f.k])}${f.hint ? `<div class="hint">${esc(L(f.hint))}</div>` : ""}</div>`;
      continue;
    }
    h += `<div class="f w${f.w || 2}" data-wrap="${f.k}" ${f.show && !f.show(data) ? 'style="display:none"' : ""}><label for="f_${f.k}">${esc(L(f.l))}${f.req ? ' <span class="req">*</span>' : ""}</label>${inputHtml(f, fieldVal(f, data), ctx)}${f.hint ? `<div class="hint">${esc(L(f.hint))}</div>` : ""}</div>`;
  }
  h += "</form>";
  const title =
    opt.title ||
    (rec
      ? T("Editar", "Edit") + " · " + L(M.one)
      : T("Nuevo", "New") + " · " + L(M.one));
  const m = modal(esc(title), h, {
    size: M.formSize || "",
    foot: `${M.formExtra ? M.formExtra(rec) : ""}<span style="flex:1"></span><button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-save>${ic("check", 16)} ${T("Guardar", "Save")}</button>`,
  });
  const form = $("form", m);
  const read = () => {
    const d = Object.assign({}, rec ? rec.data : {}, opt.preset || {});
    for (const f of visible) {
      if (f.t === "list") {
        d[f.k] = readSub($(`[data-sub="${f.k}"]`, form), f);
        continue;
      }
      if (f.t === "calc") continue;
      const el = $(`[data-k="${f.k}"]`, form);
      if (!el) continue;
      let v = el.value;
      if (f.t === "money" || f.t === "num") v = v === "" ? "" : num(v);
      if (f.t === "placa" || f.upper)
        v =
          plateN(v) && f.t === "placa"
            ? plateN(v)
            : f.upper
              ? String(v).toUpperCase().trim()
              : v;
      if (typeof v === "string") v = v.trim();
      d[f.k] = v;
    }
    for (const f of visible) if (f.t === "calc") d[f.k] = f.calc(d);
    const sd = $("[data-sede]", form);
    return { d, sede: sd ? sd.value : null };
  };
  const refresh = () => {
    const { d, sede: sd } = read();
    ctx.sede = sd;
    for (const f of visible) {
      const w = $(`[data-wrap="${f.k}"]`, form);
      if (!w) continue;
      if (f.show) w.style.display = f.show(d) ? "" : "none";
      if (f.t === "calc") {
        $("input", w).value = f.fmt ? f.fmt(f.calc(d)) : f.calc(d);
      }
    }
    for (const f of visible.filter((f) => f.t === "list" && f.total)) {
      const s = $(`[data-subtot="${f.k}"]`, form);
      if (s)
        s.textContent = T("Total: ", "Total: ") + money(f.total(d[f.k] || []));
    }
    if (M.onChange) M.onChange(d, form, ctx);
  };
  form.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) {
      moneyFmt(e.target, e);
      try {
      } catch (_) {}
    }
    refresh();
  });
  form.addEventListener("change", refresh);
  form.addEventListener("click", (e) => {
    const a = e.target.closest("[data-add]");
    if (a) {
      const f = M.fields.find((x) => x.k === a.dataset.add);
      const tb = $(`[data-sub="${f.k}"] tbody`, form);
      const tmp = document.createElement("tbody");
      tmp.innerHTML = subHtml(f, [{}]).match(/<tbody>([\s\S]*)<\/tbody>/)[1];
      const row = tmp.firstElementChild;
      if (f.newRow) {
        const nr = f.newRow();
        row.dataset.extra = JSON.stringify({});
        for (const k in nr) {
          const el = $(`[data-c="${k}"]`, row);
          if (el) el.value = nr[k];
        }
      }
      tb.appendChild(row);
      refresh();
      return;
    }
    const r = e.target.closest("[data-rm]");
    if (r) {
      r.closest("tr").remove();
      refresh();
    }
  });
  refresh();
  if (M.scan) bindInvoiceScan(mod, form, m);
  $("[data-save]", m).onclick = async () => {
    let { d, sede: sd } = read();
    $$(".f.err", form).forEach((x) => x.classList.remove("err"));
    const miss = visible.filter(
      (f) =>
        f.req &&
        (!f.show || f.show(d)) &&
        (d[f.k] === "" ||
          d[f.k] == null ||
          (Array.isArray(d[f.k]) && !d[f.k].length)),
    );
    if (miss.length) {
      miss.forEach((f) => {
        const w = $(`[data-wrap="${f.k}"]`, form);
        if (w) w.classList.add("err");
      });
      toast(
        T("Completa los campos obligatorios: ", "Fill in required fields: ") +
          miss.map((f) => L(f.l)).join(", "),
        1,
      );
      return;
    }
    const btn = $("[data-save]", m);
    btn.disabled = true;
    let row = null;
    try {
      const pv = {};
      if (hasPriv)
        for (const f of visible.filter((f) => f.priv)) {
          pv[f.k] = d[f.k];
          delete d[f.k];
        }
      if (M.beforeSave) {
        const r = await M.beforeSave(d, prevSnap, {
          sede: sd,
          form,
          modal: m,
        });
        if (r === false) {
          btn.disabled = false;
          return;
        }
        if (r && typeof r === "object") d = r;
      }
      row = await saveRec(
        mod,
        rec,
        d,
        M.sedeFrom ? M.sedeFrom(d) : scoped ? sd : null,
        M.ref ? M.ref(d) : null,
      );
      if (hasPriv && lvl(privMod) >= 2) {
        await saveRec(privMod, privRec, pv, null, row.id);
        if (privMod === "motos_priv") {
          S._mpriv = null;
          S._cvFin = null;
        }
      }
      if (m._pendingFiles && m._pendingFiles.length) {
        for (const f of m._pendingFiles) {
          const safe = f.name
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^\w.\-]+/g, "_");
          const ue = await subirArchivo(
            `${mod}/${row.id}/${Date.now()}_${safe}`,
            f,
          );
          if (ue)
            toast(
              T(
                "El registro se guardó, pero no se pudo adjuntar el archivo: ",
                "Saved, but the file could not be attached: ",
              ) + errMsg(ue),
              1,
            );
        }
      }
      if (M.afterSave) await M.afterSave(row, prevSnap, d);
      if (
        typeof CLI_MAP !== "undefined" &&
        CLI_MAP[mod] &&
        mod !== "cventa" &&
        mod !== "revcore"
      )
        clientSync(mod, row.data);
      m.remove();
      let savedMsg = T("Guardado", "Saved");
      if (M.monthKey) {
        const stL = S.params[mod];
        const ym = String(row.data[M.monthKey] || "").slice(0, 7);
        if (stL && stL.month && /^\d{4}-\d{2}$/.test(ym) && stL.month !== ym) {
          stL.month = ym;
          savedMsg =
            T("Guardado en ", "Saved in ") +
            monthName(ym) +
            T(
              " (según su fecha). La lista ahora muestra ese mes.",
              " (by its date). The list now shows that month.",
            );
        }
      }
      toast(savedMsg);
      if (opt.onSaved) opt.onSaved(row);
      else {
        render();
      }
      computeAlerts();
    } catch (e) {
      const msg = typeof e === "string" ? e : errMsg(e);
      if (row) {
        /* Ya se guardó: si el formulario siguiera abierto, reintentar lo duplicaría */
        m.remove();
        toast(
          T(
            "El registro SÍ se guardó, pero falló un paso posterior. Ábrelo y revísalo; no lo registres de nuevo: ",
            "The record WAS saved, but a later step failed. Open and check it; do not add it again: ",
          ) + msg,
          1,
        );
        render();
        return;
      }
      /* Solo si el servidor rechazó el guardado; con un corte de red pudo haber quedado */
      if (m._deshacer && e && e.code) await m._deshacer();
      btn.disabled = false;
      toast(msg, 1);
    }
  };
  return m;
}

export { YN, fieldVal, inputHtml, subHtml, readSub, openForm };
