import { T } from "./i18n.js";
import { ic } from "./icons.js";
import { isSuper } from "./permissions.js";
import { SB } from "./supabase.js";
import { $, $$, errMsg, esc, toast } from "./utils.js";

/* ================= ATTACHMENTS ================= */
async function listFiles(path) {
  const { data, error } = await SB.storage.from("adjuntos").list(path, {
    limit: 200,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (error) return [];
  return (data || []).filter((f) => f.name && f.id);
}

async function signed(path) {
  const { data } = await SB.storage
    .from("adjuntos")
    .createSignedUrl(path, 3600);
  return data && data.signedUrl;
}

const isImg = (n) => /\.(png|jpe?g|webp|gif|heic)$/i.test(n);

async function renderFiles(el, path, opts = {}) {
  el.innerHTML = '<div class="spin" style="margin:10px auto"></div>';
  const files = await listFiles(path);
  const canUp = opts.canUpload !== false;
  let h = '<div class="gal">';
  for (const f of files) {
    const full = path + "/" + f.name,
      nm = f.name.replace(/^\d+_/, "");
    h += `<div class="it" data-p="${esc(full)}"><div class="th" data-open="${esc(full)}">${isImg(f.name) ? "" : esc((f.name.split(".").pop() || "").toUpperCase())}</div><div class="nm" title="${esc(nm)}">${esc(nm)}</div>${isSuper() ? `<button class="del" data-del="${esc(full)}">✕</button>` : ""}</div>`;
  }
  h += "</div>";
  if (!files.length)
    h = `<p class="muted small" style="margin:0 0 8px">${T("Sin archivos adjuntos.", "No attachments yet.")}</p>`;
  if (canUp)
    h += `<label class="drop" style="display:block;margin-top:8px">${ic("upload", 16)} ${T("Adjuntar imágenes, PDF u otros documentos", "Attach images, PDFs or other documents")}<input type="file" multiple hidden accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx"></label>`;
  el.innerHTML = h;
  for (const it of $$(".it", el)) {
    const p = it.dataset.p;
    if (isImg(p)) {
      signed(p).then((u) => {
        if (u) $(".th", it).style.backgroundImage = `url("${u}")`;
      });
    }
  }
  el.onclick = async (e) => {
    const o = e.target.closest("[data-open]");
    if (o) {
      const u = await signed(o.dataset.open);
      if (u) window.open(u, "_blank");
      return;
    }
    const d = e.target.closest("[data-del]");
    if (d) {
      if (!confirm(T("¿Eliminar este archivo?", "Delete this file?"))) return;
      const { error } = await SB.storage
        .from("adjuntos")
        .remove([d.dataset.del]);
      if (error) toast(errMsg(error), 1);
      renderFiles(el, path, opts);
      if (opts.onChange) opts.onChange();
    }
  };
  const inp = $("input[type=file]", el);
  if (inp)
    inp.onchange = async () => {
      const fs = [...inp.files];
      if (!fs.length) return;
      toast(T("Subiendo…", "Uploading…"));
      for (const f of fs) {
        const safe = f.name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^\w.\-]+/g, "_");
        const { error } = await SB.storage
          .from("adjuntos")
          .upload(`${path}/${Date.now()}_${safe}`, f, { upsert: false });
        if (error) {
          toast(errMsg(error), 1);
        }
      }
      toast(T("Archivos guardados", "Files saved"));
      renderFiles(el, path, opts);
      if (opts.onChange) opts.onChange();
    };
}

export { listFiles, signed, isImg, renderFiles };
