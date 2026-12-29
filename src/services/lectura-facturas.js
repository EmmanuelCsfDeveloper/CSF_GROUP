import { L, T } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { MODS } from "../core/registro.js";
import {
  $,
  diffD,
  esc,
  fd,
  mIn,
  monthName,
  norm,
  num,
  pad,
  today,
} from "../core/utils.js";
import { readMatricula } from "../features/motos/lectura-matricula.js";

/* ================= LECTURA DE FACTURAS (PDF / FOTO) ================= */
const loadScript = (src) =>
  new Promise((res, rej) => {
    if (document.querySelector(`script[data-src="${src}"]`)) {
      const s = document.querySelector(`script[data-src="${src}"]`);
      if (s.dataset.ok) return res();
      s.addEventListener("load", res);
      s.addEventListener("error", rej);
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.dataset.src = src;
    s.onload = () => {
      s.dataset.ok = 1;
      res();
    };
    s.onerror = () => rej(new Error("No se pudo cargar " + src));
    document.head.appendChild(s);
  });

const PDFJS =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js",
  PDFJS_W =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js",
  JSQR = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";

function moneyParse(s) {
  s = String(s || "").replace(/[^\d.,]/g, "");
  if (!s) return 0;
  const lc = s.lastIndexOf(","),
    ld = s.lastIndexOf(".");
  let dec = -1;
  if (lc > -1 && ld > -1) dec = Math.max(lc, ld);
  else {
    const p = Math.max(lc, ld);
    if (p > -1 && s.length - p - 1 !== 3) dec = p;
  }
  let ip = dec > -1 ? s.slice(0, dec) : s,
    fp = dec > -1 ? s.slice(dec + 1) : "";
  ip = ip.replace(/[.,]/g, "");
  const v = parseFloat(ip + (fp ? "." + fp : ""));
  return isNaN(v) ? 0 : Math.round(v);
}

function dateParse(s) {
  s = String(s || "");
  let m = s.match(/(20\d{2})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = s.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](20\d{2})/);
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  const MM = {
    ene: 1,
    feb: 2,
    mar: 3,
    abr: 4,
    may: 5,
    jun: 6,
    jul: 7,
    ago: 8,
    sep: 9,
    set: 9,
    oct: 10,
    nov: 11,
    dic: 12,
  };
  m = norm(s).match(
    /(\d{1,2})\s*(?:de\s*)?(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?\s*(?:de\s*)?(20\d{2})/,
  );
  if (m) return `${m[3]}-${pad(MM[m[2]])}-${pad(+m[1])}`;
  return "";
}

function parseQR(t) {
  if (!t) return {};
  const g = (k) => {
    const m = t.match(new RegExp(k + "\\s*[:=]\\s*([^\\n\\r;|]+)", "i"));
    return m ? m[1].trim() : "";
  };
  const o = {};
  o.nfactura = g("NumFac") || g("NumDS") || g("NumNC");
  o.fecha = dateParse(g("FecFac") || g("FecDS"));
  o.nit = (g("NitFac") || g("NitOFE") || "").replace(/[^\d-]/g, "");
  const tot = g("ValTolFac") || g("ValTotFac") || g("ValTotal");
  if (tot) o.total = Math.round(parseFloat(tot.replace(/,/g, "")));
  const sub = g("ValFac");
  if (sub) o.subtotal = Math.round(parseFloat(sub.replace(/,/g, "")));
  const iva = g("ValIva");
  if (iva) o.iva = Math.round(parseFloat(iva.replace(/,/g, "")));
  o.cufe = g("CUFE") || g("CUDE");
  for (const k in o) if (!o[k]) delete o[k];
  return o;
}

function parseText(txt) {
  const o = {};
  const T0 = txt.replace(/\r/g, "");
  const lines = T0.split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  const flat = lines.join(" ");
  let m = flat.match(
    /\bNIT\.?\s*[:#]?\s*(\d{3}[.\s]?\d{3}[.\s]?\d{3}\s*-?\s*\d?)/i,
  );
  if (m) o.nit = m[1].replace(/[\s.]/g, "");
  m = flat.match(
    /(?:factura(?:\s+electr[oó]nica)?(?:\s+de\s+venta)?|documento\s+equivalente(?:\s+pos)?(?:\s+electr[oó]nico)?(?:\s+de\s+venta)?|n[uú]mero\s+de\s+factura|fact\.?)\s*(?:no\.?|n[°º.]|#|:)?\s*[:#]?\s*([A-Z0-9]{0,6}[\s-]?\d{2,12})/i,
  );
  if (m) o.nfactura = m[1].replace(/\s/g, "");
  m = flat.match(
    /(?:fecha(?:\s+de)?\s*(?:emisi[oó]n|expedici[oó]n|factura|generaci[oó]n)?)\s*[:\s]\s*([0-9]{1,4}[-\/.][0-9]{1,2}[-\/.][0-9]{1,4}|\d{1,2}\s*(?:de\s*)?[a-zA-Z]{3,10}\.?\s*(?:de\s*)?20\d{2})/i,
  );
  o.fecha = dateParse(m ? m[1] : flat);
  const totals = [];
  const re =
    /(total\s*(?:a\s*pagar|factura|neto|general)?|valor\s*total|neto\s*a\s*pagar)\s*[:$]?\s*(?:COP)?\s*\$?\s*([0-9][0-9.,\s]{2,})/gi;
  let r;
  while ((r = re.exec(flat))) {
    const v = moneyParse(r[2].replace(/\s/g, ""));
    if (v > 0) totals.push({ k: norm(r[1]), v });
  }
  const pref = totals.filter((x) => /pagar|neto|factura/.test(x.k));
  if (pref.length) o.total = pref[pref.length - 1].v;
  else if (totals.length) o.total = Math.max(...totals.map((x) => x.v));
  m = flat.match(/subtotal\s*[:$]?\s*\$?\s*([0-9][0-9.,]{2,})/i);
  if (m) o.subtotal = moneyParse(m[1]);
  m = flat.match(/\bIVA\b[^0-9$]{0,20}\$?\s*([0-9][0-9.,]{2,})/i);
  if (m) {
    const v = moneyParse(m[1]);
    if (v && (!o.total || v < o.total)) o.iva = v;
  }
  m = flat.match(
    /(?:raz[oó]n\s+social|emisor|vendedor|proveedor)\s*[:\-]\s*([A-ZÁÉÍÓÚÑ0-9&.,\s]{3,60}?)(?=\s+(?:NIT|NIT\.|Direcci|Tel|R[eé]gimen|$))/i,
  );
  if (m) o.proveedor = m[1].trim();
  else {
    const cand = lines
      .slice(0, 8)
      .find(
        (l) =>
          /[A-ZÁÉÍÓÚÑ]{3}/.test(l) &&
          !/factura|nit|fecha|p[aá]gina|cufe|www|http|resoluci|documento|cliente|se[nñ]or/i.test(
            l,
          ) &&
          l.length <= 60,
      );
    if (cand) o.proveedor = cand.replace(/\s{2,}/g, " ").trim();
  }
  for (const k in o) if (!o[k]) delete o[k];
  return o;
}

async function readInvoice(file) {
  const out = { text: "", qr: "", fields: {} };
  const qrFromCanvas = async (cv) => {
    await loadScript(JSQR);
    const ctx = cv.getContext("2d");
    const tryRegion = (x, y, w, h) => {
      try {
        const im = ctx.getImageData(x, y, w, h);
        const c = jsQR(im.data, w, h, {
          inversionAttempts: "attemptBoth",
        });
        return c && c.data;
      } catch (_) {
        return null;
      }
    };
    const W = cv.width,
      H = cv.height;
    return (
      tryRegion(0, 0, W, H) ||
      tryRegion(0, 0, (W / 2) | 0, (H / 2) | 0) ||
      tryRegion((W / 2) | 0, 0, (W / 2) | 0, (H / 2) | 0) ||
      tryRegion(0, (H / 2) | 0, (W / 2) | 0, (H / 2) | 0) ||
      tryRegion((W / 2) | 0, (H / 2) | 0, (W / 2) | 0, (H / 2) | 0)
    );
  };
  if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) {
    await loadScript(PDFJS);
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_W;
    const pdf = await pdfjsLib.getDocument({
      data: await file.arrayBuffer(),
    }).promise;
    for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
      const pg = await pdf.getPage(i);
      const tc = await pg.getTextContent();
      let last = null,
        line = "";
      const ls = [];
      for (const it of tc.items) {
        const y = Math.round(it.transform[5]);
        if (last !== null && Math.abs(y - last) > 3) {
          ls.push(line);
          line = "";
        }
        line += (line && !line.endsWith(" ") ? " " : "") + it.str;
        last = y;
      }
      ls.push(line);
      out.text += ls.join("\n") + "\n";
      if (!out.qr && i <= 2) {
        for (const sc of [2.5, 4]) {
          const vp = pg.getViewport({ scale: sc });
          const cv = document.createElement("canvas");
          cv.width = vp.width;
          cv.height = vp.height;
          await pg.render({
            canvasContext: cv.getContext("2d"),
            viewport: vp,
          }).promise;
          out.qr = (await qrFromCanvas(cv)) || "";
          if (out.qr) break;
        }
      }
    }
  } else if (/^image\//.test(file.type)) {
    const url = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const sc = Math.min(1, 2400 / Math.max(img.width, img.height));
    const cv = document.createElement("canvas");
    cv.width = (img.width * sc) | 0;
    cv.height = (img.height * sc) | 0;
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    out.qr = (await qrFromCanvas(cv)) || "";
    URL.revokeObjectURL(url);
  } else
    throw new Error(
      T(
        "Formato no soportado. Usa PDF o imagen.",
        "Unsupported format. Use PDF or image.",
      ),
    );
  const a = parseText(out.text),
    b = parseQR(out.qr);
  out.fields = Object.assign({}, a, b);
  if (a.proveedor) out.fields.proveedor = a.proveedor;
  return out;
}

function invoiceScanBlock(mod) {
  if (mod === "motos")
    return `<div class="f w6" data-scanbox><div class="notice blue" style="align-items:center;margin:0">${ic("file")}<div style="flex:1">${T("¿Tienes la tarjeta de propiedad (licencia de tránsito) en foto o PDF? El sistema lee placa, marca, línea, modelo, color, cilindraje, VIN, motor y organismo de tránsito para llenar el formulario, y la deja adjunta al guardar.", "Have the registration card as photo or PDF? The system reads plate, make, model, year, color, cc, VIN, engine and transit authority to fill the form, and attaches it on save.")}</div><label class="btn dark sm" style="cursor:pointer">${ic("upload", 14)} ${T("Leer tarjeta de propiedad", "Read registration card")}<input type="file" hidden accept="application/pdf,image/*" data-scanfile></label></div><div data-scanres class="small" style="margin-top:6px"></div></div>`;
  return `<div class="f w6" data-scanbox><div class="notice blue" style="align-items:center;margin:0">${ic("file")}<div style="flex:1">${T("¿Tienes la factura en PDF o foto? El sistema intenta leer proveedor, NIT, número, fecha y valores para llenar el formulario, y la deja adjunta al guardar.", "Have the invoice as PDF or photo? The system tries to read supplier, tax ID, number, date and amounts to fill the form, and attaches it on save.")}</div><label class="btn dark sm" style="cursor:pointer">${ic("upload", 14)} ${T("Leer factura", "Read invoice")}<input type="file" hidden accept="application/pdf,image/*" data-scanfile></label></div><div data-scanres class="small" style="margin-top:6px"></div></div>`;
}

const SCAN_MAP = {
  viajegasto: (f) => ({
    fecha: f.fecha,
    nfactura: f.nfactura,
    proveedor: f.proveedor || (f.nit ? "NIT " + f.nit : ""),
    valor: f.total,
    obs: [
      f.nit ? "NIT " + f.nit : "",
      f.cufe ? "CUFE " + f.cufe.slice(0, 20) + "…" : "",
    ]
      .filter(Boolean)
      .join(" · "),
  }),
  gastos: (f) => ({
    fecha: f.fecha,
    nfactura: f.nfactura,
    proveedor: (f.proveedor || (f.nit ? "NIT " + f.nit : "")).toUpperCase(),
    conIva: f.total,
    sinIva: f.subtotal || (f.total && f.iva ? f.total - f.iva : ""),
    obs: [
      f.nit ? "NIT " + f.nit : "",
      f.cufe ? "CUFE " + f.cufe.slice(0, 20) + "…" : "",
    ]
      .filter(Boolean)
      .join(" · "),
  }),
};

function bindInvoiceScan(mod, form, modal) {
  const inp = $("[data-scanfile]", form);
  if (!inp) return;
  inp.onchange = async () => {
    const file = inp.files[0];
    if (!file) return;
    const res = $("[data-scanres]", form);
    res.innerHTML = `<span class="muted">${mod === "motos" ? T("Leyendo tarjeta de propiedad… (la primera vez con fotos puede tardar unos segundos)", "Reading registration card… (first photo may take a few seconds)") : T("Leyendo factura…", "Reading invoice…")}</span>`;
    modal._pendingFiles = [file];
    try {
      const r =
        mod === "motos"
          ? await readMatricula(file, (p) => {
              res.innerHTML = `<span class="muted">${T("Leyendo la imagen…", "Reading image…")} ${p}%</span>`;
            })
          : await readInvoice(file);
      const vals = SCAN_MAP[mod](r.fields);
      const done = [];
      for (const [k, v] of Object.entries(vals)) {
        if (v === "" || v == null || v === 0) continue;
        const el = $(`[data-k="${k}"]`, form);
        if (!el) continue;
        if (
          k === "obs" &&
          el.value &&
          el.value.includes(String(v).slice(0, 10))
        )
          continue;
        if (el.matches("[data-money]")) el.value = mIn(num(v));
        else if (k === "obs" && el.value) el.value = el.value + " · " + v;
        else el.value = v;
        el.style.background = "#fff8e1";
        done.push(
          L((MODS[mod].fields.find((f) => f.k === k) || { l: [k, k] }).l),
        );
      }
      form.dispatchEvent(new Event("input", { bubbles: true }));
      form.dispatchEvent(new Event("change", { bubbles: true }));
      const fq =
        vals.fecha && Math.abs(diffD(today(), vals.fecha)) > 45
          ? `<div class="notice" style="margin:6px 0">${ic("alert")}<div>${T("La fecha leída de la factura es", "The invoice date read is")} <b>${fd(vals.fecha)}</b>. ${T("Verifica que sea la correcta: el gasto quedará registrado en", "Check it is correct: the expense will be filed under")} <b>${esc(monthName(vals.fecha.slice(0, 7)))}</b>.</div></div>`
          : "";
      res.innerHTML =
        fq +
        (done.length
          ? `<span style="color:var(--green)">✓ ${T("Se llenaron", "Filled")}: <b>${esc(done.join(", "))}</b>.</span> ${T("Revisa los campos resaltados antes de guardar.", "Please check the highlighted fields before saving.")}${r.qr ? ` <span class="pill green">${T("Código QR DIAN leído", "DIAN QR read")}</span>` : ""} · ${T("El archivo quedará adjunto al guardar.", "The file will be attached on save.")}`
          : `<span class="r">${T("No se pudo leer información de este archivo (puede ser una imagen escaneada sin texto ni código QR legible). Llénalo manualmente; el archivo igual quedará adjunto al guardar.", "Could not read data from this file (it may be a scanned image without text or a readable QR). Fill it in manually; the file will still be attached on save.")}</span>`);
    } catch (err) {
      res.innerHTML = `<span class="r">${esc(err.message || String(err))}. ${T("El archivo igual quedará adjunto al guardar.", "The file will still be attached on save.")}</span>`;
    }
  };
}

export {
  loadScript,
  PDFJS,
  PDFJS_W,
  JSQR,
  moneyParse,
  dateParse,
  parseQR,
  parseText,
  readInvoice,
  invoiceScanBlock,
  SCAN_MAP,
  bindInvoiceScan,
};
