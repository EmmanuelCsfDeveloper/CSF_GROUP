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
  if (error) return Object.assign([], { error });
  return (data || []).filter((f) => f.name && f.id);
}

/* Sube un archivo; reintenta una vez si se cortó la red. Devuelve el error, o null si quedó. */
async function subirArchivo(path, file) {
  const subir = async () => {
    try {
      const { error } = await SB.storage
        .from("adjuntos")
        .upload(path, file, { upsert: false });
      return error || null;
    } catch (e) {
      return e;
    }
  };
  const e1 = await subir();
  if (!e1 || !/fetch|network|load failed/i.test(e1.message || "")) return e1;
  await new Promise((r) => setTimeout(r, 1500));
  const e2 = await subir();
  /* El primer intento sí había llegado */
  return e2 && /already exists/i.test(e2.message || "") ? null : e2;
}

/* Para archivos que acompañan a un registro ya guardado: si no suben, hay que decirlo. */
async function subirOAvisar(path, file) {
  const error = await subirArchivo(path, file);
  if (error)
    toast(
      T(
        "No se pudo subir un archivo (foto, firma o documento). Ábrelo y adjúntalo de nuevo: ",
        "A file (photo, signature or document) could not be uploaded. Attach it again: ",
      ) + errMsg(error),
      1,
    );
  return !error;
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
  if (files.error) {
    el.innerHTML = `<p class="r small" style="margin:0 0 8px">${T("No se pudieron cargar los adjuntos.", "Attachments could not be loaded.")} <button class="btn sm">${T("Reintentar", "Retry")}</button></p>`;
    $("button", el).onclick = () => renderFiles(el, path, opts);
    return;
  }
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
      /* La ventana se abre antes de esperar: si no, Safari y el celular la bloquean */
      const w = window.open("", "_blank");
      const u = await signed(o.dataset.open).catch(() => null);
      if (!u) {
        if (w) w.close();
        toast(
          T("No se pudo abrir el archivo", "The file could not be opened"),
          1,
        );
      } else if (w) {
        w.opener = null;
        w.location.href = u;
      } else location.href = u;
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
      let ok = 0;
      for (const f of fs) {
        const safe = f.name
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .replace(/[^\w.\-]+/g, "_");
        const error = await subirArchivo(`${path}/${Date.now()}_${safe}`, f);
        if (error) toast(f.name + ": " + errMsg(error), 1);
        else ok++;
      }
      if (ok) toast(T("Archivos guardados", "Files saved"));
      renderFiles(el, path, opts);
      if (opts.onChange) opts.onChange();
    };
}

export { listFiles, signed, isImg, renderFiles, subirArchivo, subirOAvisar };
