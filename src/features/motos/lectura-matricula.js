import { load } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { $, esc, fd, mIn, num, toast } from "../../core/utils.js";
import {
  PDFJS,
  PDFJS_W,
  SCAN_MAP,
  dateParse,
  loadScript,
} from "../../services/lectura-facturas.js";

/* ===== Crear moto desde la tarjeta de propiedad / licencia de tránsito + referencia existente ===== */
const TESS =
  "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

const MOTO_MARCAS = [
  "DUCATI",
  "CFMOTO",
  "CF MOTO",
  "YAMAHA",
  "HONDA",
  "KTM",
  "BAJAJ",
  "SUZUKI",
  "TRIUMPH",
  "BMW",
  "TVS",
  "KAWASAKI",
  "AKT",
  "HERO",
  "ROYAL ENFIELD",
  "VICTORY",
  "BENELLI",
  "VOGE",
  "HUSQVARNA",
  "AUTECO",
  "HARLEY",
  "APRILIA",
  "MV AGUSTA",
  "ZONTES",
  "KYMCO",
  "SYM",
  "PIAGGIO",
  "VESPA",
  "LONCIN",
  "CERONTE",
  "UM",
  "JIALING",
];

async function ocrCanvas(cv, onp) {
  await loadScript(TESS);
  const r = await Tesseract.recognize(cv, "spa", {
    logger: (m) => {
      if (onp && m.status === "recognizing text")
        onp(Math.round(m.progress * 100));
    },
  });
  return r.data.text || "";
}

function prepCanvas(img) {
  const W = img.width || img.naturalWidth,
    H = img.height || img.naturalHeight;
  const sc = Math.min(2.5, 2200 / Math.max(W, H));
  const cv = document.createElement("canvas");
  cv.width = (W * sc) | 0;
  cv.height = (H * sc) | 0;
  const ctx = cv.getContext("2d");
  ctx.filter = "grayscale(1) contrast(1.35)";
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  return cv;
}

async function readMatricula(file, onp) {
  let text = "";
  if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name)) {
    await loadScript(PDFJS);
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_W;
    const pdf = await pdfjsLib.getDocument({
      data: await file.arrayBuffer(),
    }).promise;
    for (let i = 1; i <= Math.min(pdf.numPages, 2); i++) {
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
      text += ls.join("\n") + "\n";
    }
    if (text.replace(/\s/g, "").length < 40) {
      const pg = await pdf.getPage(1);
      const vp = pg.getViewport({ scale: 3 });
      const cv = document.createElement("canvas");
      cv.width = vp.width;
      cv.height = vp.height;
      await pg.render({
        canvasContext: cv.getContext("2d"),
        viewport: vp,
      }).promise;
      text = await ocrCanvas(prepCanvas(cv), onp);
    }
  } else if (/^image\//.test(file.type)) {
    const url = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    text = await ocrCanvas(prepCanvas(img), onp);
    URL.revokeObjectURL(url);
  } else
    throw new Error(
      T(
        "Formato no soportado. Usa PDF o imagen.",
        "Unsupported format. Use PDF or image.",
      ),
    );
  return { text, fields: parseMatricula(text) };
}

function parseMatricula(raw) {
  const txt = raw
    .toUpperCase()
    .replace(/[“”"|]/g, " ")
    .replace(/[ÁÀ]/g, "A")
    .replace(/[ÉÈ]/g, "E")
    .replace(/[ÍÌ]/g, "I")
    .replace(/[ÓÒ]/g, "O")
    .replace(/[ÚÙ]/g, "U");
  const lines = txt
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const flat = lines.join(" \n ");
  const o = {};
  const after = (re, valRe) => {
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(re);
      if (!m) continue;
      const rest = lines[i]
        .slice(m.index + m[0].length)
        .replace(/^[\s:.\-]+/, "");
      const cands = [rest, lines[i + 1] || "", lines[i + 2] || ""];
      for (const c of cands) {
        if (!c) continue;
        const v = valRe ? (c.match(valRe) || [])[1] : c;
        if (
          v &&
          !/APELLIDO|NOMBRE\(S\)/.test(v) &&
          !/^(MARCA|LINEA|MODELO|COLOR|SERVICIO|CILINDRADA|CLASE|PLACA|MOTOR|CHASIS|VIN|SERIE|COMBUSTIBLE|CAPACIDAD|CARROCERIA)\b/.test(
            v.trim(),
          )
        )
          return v.trim();
      }
    }
    return "";
  };
  const LBL = [
    ["CLASE DE VEHICULO", "clase"],
    ["TIPO CARROCERIA", "carroceria"],
    ["TIPO DE CARROCERIA", "carroceria"],
    ["CILINDRADA CC", "cc"],
    ["CILINDRADA", "cc"],
    ["COMBUSTIBLE", "comb"],
    ["CAPACIDAD", "cap"],
    ["SERVICIO", "servicio"],
    ["PLACA", "placa"],
    ["MARCA", "marca"],
    ["LINEA", "modelo"],
    ["MODELO", "anio"],
    ["COLOR", "color"],
  ];
  const hv = {};
  for (let i = 0; i < lines.length - 1; i++) {
    let rest = lines[i].replace(/[:.]/g, " ").replace(/\s+/g, " ").trim();
    const found = [];
    let guard = 0;
    while (rest && guard++ < 12) {
      const l = LBL.find(([k]) => rest.startsWith(k));
      if (!l) break;
      found.push(l[1]);
      rest = rest.slice(l[0].length).trim();
    }
    if (found.length >= 2 && !rest) {
      const tk = lines[i + 1].split(" ").filter(Boolean);
      const n = found.length;
      if (tk.length >= n) {
        found.forEach((k, j) => {
          hv[k] = j < n - 1 ? tk[j] : tk.slice(j).join(" ");
        });
      }
    }
  }
  let m =
    txt.match(/\bPLACA\b[^A-Z0-9]{0,15}([A-Z]{3}\s?\d{2}[A-Z])\b/) ||
    txt.match(/\b([A-Z]{3}\s?\d{2}[A-Z])\b/) ||
    txt.match(/\bPLACA\b[^A-Z0-9]{0,15}([A-Z]{3}\s?\d{3})\b/);
  if (m) o.placa = m[1].replace(/\s/g, "");
  const mk = MOTO_MARCAS.find((b) => new RegExp("\\b" + b + "\\b").test(txt));
  o.marca = mk
    ? mk === "CF MOTO"
      ? "CFMOTO"
      : mk
    : (hv.marca || after(/\bMARCA\b/, /^([A-Z][A-Z .\-]{1,20})/) || "")
        .split(" ")
        .slice(0, 2)
        .join(" ");
  o.modelo =
    hv.modelo ||
    after(/\bLINEA\b/, /^([A-Z0-9][A-Z0-9 .\-\/]{1,30})/).replace(
      /\s+(MODELO|COLOR|CILINDRADA).*$/,
      "",
    );
  m =
    hv.anio && /^(19[89]\d|20[0-4]\d)$/.test(hv.anio)
      ? hv.anio
      : after(/\bMODELO\b/, /\b(19[89]\d|20[0-4]\d)\b/);
  if (m) o.anio = +m;
  else {
    const y = txt.match(/\bMODELO\b[^0-9]{0,40}\b(19[89]\d|20[0-4]\d)\b/);
    if (y) o.anio = +y[1];
  }
  m =
    hv.cc && /^\d{2,4}$/.test(hv.cc)
      ? hv.cc
      : after(/\bCILINDRADA( C\.?C\.?)?\b/, /\b(\d{2,4})\b/);
  if (m && !/^(19[89]\d|20[0-4]\d)$/.test(m)) o.cc = m;
  o.color =
    hv.color ||
    after(/\bCOLOR\b/, /^([A-Z][A-Z \/]{2,30})/).replace(
      /\s+(SERVICIO|CLASE|CILINDRADA|MODELO).*$/,
      "",
    );
  m = txt.match(/\b([A-HJ-NPR-Z0-9]{17})\b/);
  if (m) o.vin = m[1];
  m = after(
    /\b(NUMERO DE MOTOR|NO\.? ?MOTOR|N[°º] ?MOTOR|MOTOR)\b/,
    /\b([A-Z0-9\-]{6,22})\b/,
  );
  if (m && m !== o.vin) o.motor = m;
  m =
    txt.match(
      /(SECRETARIA[A-Z .]*(MOVILIDAD|TRANSITO)[A-Z .]*?(DE|DEL)\s+[A-Z ]{3,30})/,
    ) ||
    txt.match(/(STRIA[A-Z .]*TTO[A-Z .]{0,40})/) ||
    txt.match(/(INSTITUTO[A-Z .]*TRANSITO[A-Z .]{0,40})/);
  o.transito = m
    ? m[1].replace(/\s+/g, " ").trim().slice(0, 60)
    : after(/\bORGANISMO DE TRANSITO\b/);
  m = txt.match(
    /FECHA (DE )?MATRICULA[^0-9]{0,15}(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4}|\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2})/,
  );
  if (m) o.fMatricula = dateParse(m[2]);
  o.propietarioDoc = after(/\bPROPIETARIO\b/, /^([A-Z][A-Z .&]{4,60})/);
  if (o.placa && o.modelo && o.modelo.includes(o.placa))
    o.modelo = o.modelo
      .replace(o.placa, "")
      .replace(o.marca || "@@", "")
      .trim();
  for (const k in o) if (!o[k]) delete o[k];
  const cap = (s) =>
    String(s)
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase());
  if (o.color) o.color = cap(o.color);
  if (o.transito) o.transito = cap(o.transito);
  return o;
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMotosLecturaMatricula() {
  SCAN_MAP.motos = (f) => ({
    placa: f.placa,
    marca: f.marca,
    modelo: f.modelo,
    anio: f.anio,
    color: f.color,
    cc: f.cc,
    vin: f.vin,
    motor: f.motor,
    transito: f.transito,
    obs: [
      f.fMatricula
        ? T("Fecha de matrícula: ", "Registration date: ") + fd(f.fMatricula)
        : "",
      f.propietarioDoc
        ? T("Propietario en la tarjeta: ", "Owner on card: ") + f.propietarioDoc
        : "",
    ]
      .filter(Boolean)
      .join(" · "),
  });

  (function () {
    const M = MODS.motos;
    M.scan = true;
    const modelos = () => {
      const m = {};
      for (const r of S.cache.motos || []) {
        const d = r.data;
        if (!d.marca && !d.modelo) continue;
        const k = `${(d.marca || "").trim()}|${(d.modelo || "").trim()}`;
        (m[k] = m[k] || []).push(r);
      }
      return Object.entries(m).sort((a, b) =>
        a[0].localeCompare(b[0], "es", { numeric: true }),
      );
    };
    M.fields.unshift({
      sec: ["Referencia", "Model"],
      k: "baseModelo",
      l: [
        "Usar una referencia que ya tenemos (llena marca, modelo y datos comunes)",
        "Use an existing model (fills make, model and common data)",
      ],
      t: "sel",
      opts: () =>
        modelos().map(([k, rs]) => [
          k,
          `${k.replace("|", " ")} · ${rs.length} ${T("moto(s)", "bike(s)")}`,
        ]),
      w: 6,
      show: (d) => !d._edit,
    });
    const oldPrep = M.prepare;
    M.prepare = async () => {
      if (oldPrep) await oldPrep();
      await load("motos");
    };
    M.onChange = (d, form, ctx) => {
      if (!form.dataset.dl) {
        form.dataset.dl = 1;
        const mk = [
            ...new Set(
              (S.cache.motos || [])
                .map((r) => (r.data.marca || "").trim())
                .filter(Boolean),
            ),
          ].sort(),
          md = [
            ...new Set(
              (S.cache.motos || [])
                .map((r) => (r.data.modelo || "").trim())
                .filter(Boolean),
            ),
          ].sort();
        form.insertAdjacentHTML(
          "beforeend",
          `<datalist id="dl_marcas">${mk.map((x) => `<option value="${esc(x)}">`).join("")}</datalist><datalist id="dl_modelos">${md.map((x) => `<option value="${esc(x)}">`).join("")}</datalist>`,
        );
        const a = $('[data-k="marca"]', form),
          b = $('[data-k="modelo"]', form);
        if (a) a.setAttribute("list", "dl_marcas");
        if (b) b.setAttribute("list", "dl_modelos");
        if (ctx.rec) {
          const w = $('[data-wrap="baseModelo"]', form);
          if (w) w.style.display = "none";
        }
      }
      const sel = $('[data-k="baseModelo"]', form);
      if (!sel || !sel.value || sel.dataset.applied === sel.value) return;
      sel.dataset.applied = sel.value;
      const rs = (modelos().find(([k]) => k === sel.value) || [0, []])[1];
      if (!rs.length) return;
      const ref = rs
        .slice()
        .sort((a, b) =>
          String(b.created_at).localeCompare(String(a.created_at)),
        )[0].data;
      const mode = (k) => {
        const c = {};
        for (const r of rs) {
          const v = r.data[k];
          if (v !== "" && v != null) c[v] = (c[v] || 0) + 1;
        }
        return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0];
      };
      const set = (k, v, force) => {
        const el = $(`[data-k="${k}"]`, form);
        if (!el || v == null || v === "") return;
        if (!force && el.value) return;
        el.value = el.matches("[data-money]") ? mIn(num(v)) : v;
        el.style.background = "#fff8e1";
      };
      set("marca", ref.marca, true);
      set("modelo", ref.modelo, true);
      for (const k of [
        "cc",
        "anio",
        "diaria",
        "semanal",
        "propietario",
        "uso",
        "seguroTipo",
        "reposicion",
        "gps",
      ])
        set(k, mode(k));
      toast(
        T("Datos tomados de la referencia ", "Data taken from model ") +
          sel.value.replace("|", " ") +
          ". " +
          T("Revisa los campos resaltados.", "Check highlighted fields."),
      );
      form.dispatchEvent(new Event("change", { bubbles: true }));
    };
    const oldBefore = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      delete d.baseModelo;
      return oldBefore ? oldBefore(d, rec, ctx) : d;
    };
  })();
}

export {
  TESS,
  MOTO_MARCAS,
  ocrCanvas,
  prepCanvas,
  readMatricula,
  parseMatricula,
  installMotosLecturaMatricula,
};
