import { render } from "../app/shell.js";
import { renderFiles } from "../core/attachments.js";
import { delRec, staffName } from "../core/data.js";
import { L, T, tr } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { isSuper, lvl } from "../core/permissions.js";
import { MODS } from "../core/registro.js";
import { SB } from "../core/supabase.js";
import {
  $,
  errMsg,
  esc,
  fd,
  fdt,
  money,
  plateH,
  sedeN,
  toast,
} from "../core/utils.js";
import { openForm } from "./form.js";
import { closeDrawer, confirmBox, drawer } from "./modal.js";

/* ================= DETAIL ================= */
function kvHtml(M, d, fields) {
  let h = "",
    open = false;
  for (const f of fields) {
    if (f.t === "list") continue;
    if (f.sec) {
      const i0 = fields.indexOf(f);
      let j0 = i0 + 1;
      while (j0 < fields.length && !fields[j0].sec) j0++;
      const grp = fields.slice(i0, j0);
      if (
        grp.every(
          (x) =>
            x.show &&
            !x.show(d) &&
            (x.t === "calc" || d[x.k] === "" || d[x.k] == null),
        )
      ) {
        if (!open) {
          h += '<div class="kv">';
          open = true;
        }
        continue;
      }
    }
    if (f.sec) {
      if (open) h += "</div>";
      h += `<div class="sec"><h3>${esc(L(f.sec))}</h3></div><div class="kv">`;
      open = true;
    } else if (!open) {
      h += '<div class="kv">';
      open = true;
    }
    const v = f.t === "calc" ? f.calc(d) : d[f.k];
    if (v === "" || v == null) continue;
    let s;
    if (f.t === "money") s = money(v);
    else if (f.t === "date") s = fd(v);
    else if (f.t === "placa") s = plateH(v);
    else if (f.t === "staff") s = esc(staffName(v));
    else if (f.t === "calc") s = esc(f.fmt ? f.fmt(v) : v);
    else if (f.t === "sel") {
      let o = [];
      try {
        o = typeof f.opts === "function" ? f.opts({}) : f.opts;
      } catch (_) {}
      const p = (o || []).find(
        (x) => Array.isArray(x) && String(x[0]) === String(v),
      );
      s = esc(p ? p[1] : tr(v));
    } else s = esc(tr(v));
    h += `<div style="${f.w === 6 || f.t === "textarea" ? "grid-column:1/-1" : ""}"><label>${esc(L(f.l))}</label><span>${s}</span></div>`;
  }
  if (open) h += "</div>";
  return h;
}

function subTable(f, rows) {
  if (!rows || !rows.length)
    return `<p class="muted small" style="margin:0">${T("Sin registros", "No records")}</p>`;
  let h = `<div class="tbl-wrap"><table class="tbl"><thead><tr>${f.cols.map((c) => `<th class="${c.t === "money" ? "num" : ""}">${esc(L(c.l))}</th>`).join("")}</tr></thead><tbody>`;
  for (const r of rows)
    h += `<tr style="cursor:default">${f.cols
      .map((c) => {
        const v = r[c.k];
        return `<td class="${c.t === "money" ? "num" : ""}">${c.t === "money" ? money(v) : c.t === "date" ? fd(v) : c.fmt ? c.fmt(v) : esc(tr(v))}</td>`;
      })
      .join("")}</tr>`;
  h += "</tbody>";
  if (f.total)
    h += `<tfoot><tr><td colspan="${f.cols.length}" class="num">${T("Total", "Total")}: ${money(f.total(rows))}</td></tr></tfoot>`;
  return h + "</table></div>";
}

async function showDetail(mod, rec) {
  const M = MODS[mod];
  const d = rec.data;
  let privData = {};
  if (M.fields.some((f) => f.priv) && lvl(mod + "_priv") >= 1) {
    const { data: pr } = await SB.from("records")
      .select("data")
      .eq("module", mod + "_priv")
      .eq("ref", rec.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (pr) privData = pr.data;
  }
  const dd = Object.assign({}, d, privData);
  const fields = M.fields.filter((f) => !f.priv || lvl(mod + "_priv") >= 1);
  const acts = `${lvl(mod) >= 2 && !M.noEdit ? `<button class="btn sm" data-edit>${ic("edit", 15)} ${T("Editar", "Edit")}</button>` : ""}${isSuper() ? `<button class="btn sm danger" data-del title="${T("Eliminar", "Delete")}">${ic("trash", 15)}</button>` : ""}`;
  const body = document.createElement("div");
  let h = "";
  if (M.head) h += M.head(rec, dd);
  if (rec.sede)
    h += `<div class="muted small" style="margin-bottom:10px">${T("Sede", "Location")}: <b>${sedeN(rec.sede)}</b></div>`;
  h += `<div data-custom-top></div>`;
  h += kvHtml(M, dd, fields);
  for (const f of fields.filter((f) => f.t === "list"))
    h += `<div class="sec"><h3>${esc(L(f.l))}</h3>${subTable(f, dd[f.k])}</div>`;
  h += `<div data-custom></div>`;
  if (M.files !== false)
    h += `<div class="sec"><h3>${ic("file")} ${T("Adjuntos", "Attachments")}</h3><div data-files></div></div>`;
  h += `<div class="sec small muted">${T("Creado por", "Created by")} <b>${esc(staffName(rec.created_by))}</b> · ${fdt(rec.created_at)}${rec.updated_by ? ` &nbsp;|&nbsp; ${T("Última modificación", "Last change")}: <b>${esc(staffName(rec.updated_by))}</b> · ${fdt(rec.updated_at)}` : ""}</div>`;
  body.innerHTML = h;
  const dr = drawer(esc(M.title1 ? M.title1(dd) : L(M.one)), body, acts);
  if (M.detail)
    await M.detail(
      rec,
      $("[data-custom]", body),
      dd,
      $("[data-custom-top]", body),
    );
  if (M.files !== false)
    renderFiles($("[data-files]", body), `${mod}/${rec.id}`, {
      canUpload: lvl(mod) >= 2 || M.anyUpload,
    });
  const eb = $("[data-edit]", dr);
  if (eb)
    eb.onclick = () => {
      closeDrawer();
      openForm(mod, rec);
    };
  const db = $("[data-del]", dr);
  if (db)
    db.onclick = async () => {
      if (
        !(await confirmBox(
          T(
            "¿Eliminar este registro de forma permanente?",
            "Permanently delete this record?",
          ),
        ))
      )
        return;
      try {
        await delRec(mod, rec.id);
        closeDrawer();
        toast(T("Eliminado", "Deleted"));
        render();
      } catch (e) {
        toast(errMsg(e), 1);
      }
    };
}

export { kvHtml, subTable, showDetail };
