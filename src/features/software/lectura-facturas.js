import { norm } from "../../core/utils.js";
import { TESS, prepCanvas } from "../motos/lectura-matricula.js";
import { swItems } from "./datos.js";
import { PDFJS, PDFJS_W, loadScript } from "../../services/lectura-facturas.js";

/* ===== CSF Software · cargar factura de compra desde PDF o foto ===== */
async function swDocLines(file, onp) {
  const lines = [];
  const isPdf = /pdf$/i.test(file.type) || /\.pdf$/i.test(file.name);
  if (isPdf) {
    await loadScript(PDFJS);
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_W;
    const pdf = await pdfjsLib.getDocument({
      data: await file.arrayBuffer(),
    }).promise;
    let txt = 0;
    for (let i = 1; i <= Math.min(pdf.numPages, 6); i++) {
      const pg = await pdf.getPage(i);
      const tc = await pg.getTextContent();
      const rows = {};
      for (const it of tc.items) {
        if (!String(it.str).trim()) continue;
        const y = Math.round(it.transform[5] / 3);
        (rows[y] = rows[y] || []).push(it);
      }
      Object.keys(rows)
        .map(Number)
        .sort((a, b) => b - a)
        .forEach((y) => {
          const L = rows[y].sort((a, b) => a.transform[4] - b.transform[4]);
          let s = "",
            px = null;
          for (const it of L) {
            const x = it.transform[4];
            if (px !== null && x - px > 12) s += "  ";
            else if (s && !s.endsWith(" ")) s += " ";
            s += it.str;
            px = x + (it.width || 0);
          }
          lines.push(s.trim());
          txt += s.length;
        });
    }
    if (txt > 40) return lines;
    for (let i = 1; i <= Math.min(pdf.numPages, 3); i++) {
      const pg = await pdf.getPage(i);
      const vp = pg.getViewport({ scale: 2.2 });
      const cv = document.createElement("canvas");
      cv.width = vp.width;
      cv.height = vp.height;
      await pg.render({
        canvasContext: cv.getContext("2d"),
        viewport: vp,
      }).promise;
      await loadScript(TESS);
      const r = await Tesseract.recognize(cv, "eng", {
        logger: (m) => {
          if (onp && m.status === "recognizing text")
            onp(Math.round(m.progress * 100));
        },
      });
      lines.push(...String(r.data.text || "").split("\n"));
    }
    return lines;
  }
  const img = await new Promise((res, rej) => {
    const u = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = u;
  });
  await loadScript(TESS);
  const r = await Tesseract.recognize(prepCanvas(img), "eng", {
    logger: (m) => {
      if (onp && m.status === "recognizing text")
        onp(Math.round(m.progress * 100));
    },
  });
  return String(r.data.text || "").split("\n");
}

function swNum(s) {
  s = String(s || "").replace(/[^\d.,\-]/g, "");
  if (!s) return NaN;
  const lc = s.lastIndexOf(","),
    ld = s.lastIndexOf(".");
  if (lc > -1 && ld > -1) {
    s = lc > ld ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lc > -1) {
    s = /,\d{1,2}$/.test(s)
      ? s.replace(/\./g, "").replace(",", ".")
      : s.replace(/,/g, "");
  } else if (ld > -1) {
    if (
      /\.\d{3}$/.test(s) &&
      (s.match(/\./g) || []).length >= 1 &&
      !/^\d{1,3}\.\d{3}\.\d/.test(s) &&
      s.split(".")[0].length <= 3 &&
      (s.match(/\./g) || []).length > 1
    )
      s = s.replace(/\./g, "");
  }
  return parseFloat(s);
}

function swParseInvoice(lines) {
  const L = lines
    .map((x) =>
      String(x || "")
        .replace(/\s+/g, " ")
        .trim(),
    )
    .filter(Boolean);
  const all = L.join("\n");
  const out = { lineas: [] };
  const cur = /€|\bEUR\b/i.test(all)
    ? "EUR"
    : /£|\bGBP\b/i.test(all)
      ? "GBP"
      : /\bCOP\b|\bNIT\b/i.test(all)
        ? "COP"
        : /US\$|\bUSD\b|\$/.test(all)
          ? "USD"
          : "";
  if (cur) out.moneda = cur;
  const inv = all.match(
    /(?:invoice|factura|inv\.?|bill)\s*(?:no\.?|n[º°o]\.?|number|#|num\.?)?\s*[:#]?\s*([A-Z]{0,4}[-\/]?\d[\w\-\/]{2,})/i,
  );
  if (inv) out.factura = inv[1];
  const mon = {
    jan: 1,
    feb: 2,
    mar: 3,
    apr: 4,
    may: 5,
    jun: 6,
    jul: 7,
    aug: 8,
    sep: 9,
    oct: 10,
    nov: 11,
    dec: 12,
    ene: 1,
    abr: 4,
    ago: 8,
    dic: 12,
  };
  let fm = all.match(/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/);
  if (fm)
    out.fecha = `${fm[1]}-${String(fm[2]).padStart(2, "0")}-${String(fm[3]).padStart(2, "0")}`;
  else {
    fm = all.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);
    if (fm) {
      let a = +fm[1],
        b = +fm[2];
      if (cur === "USD" && a <= 12 && b > 12) [a, b] = [b, a];
      out.fecha = `${fm[3]}-${String(b).padStart(2, "0")}-${String(a).padStart(2, "0")}`;
    } else {
      fm =
        all.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/) ||
        all.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})/);
      if (fm) {
        const isD = /^\d/.test(fm[1]);
        const mm = mon[(isD ? fm[2] : fm[1]).toLowerCase()];
        const dd = isD ? fm[1] : fm[2];
        if (mm)
          out.fecha = `${fm[3]}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
      }
    }
  }
  const sup =
    L.slice(0, 12).find(
      (l) =>
        /\b(ltd|limited|llc|inc|corp|gmbh|s\.?a\.?s?|s\.?l\.?|b\.?v\.?|co\.|company|srl|spa|plc)\b/i.test(
          l,
        ) && !/invoice|factura|bill to|ship to|cliente|customer/i.test(l),
    ) ||
    L.find(
      (l) =>
        /^[A-Za-z][A-Za-z&.\- ]{3,40}$/.test(l) &&
        !/invoice|factura|page|date|fecha/i.test(l),
    );
  if (sup) out.proveedor = sup.replace(/\s{2,}.*/, "").slice(0, 60);
  const amt = (re) => {
    const l = L.find((x) => re.test(x));
    if (!l) return 0;
    const ns = (l.match(/-?[\d][\d.,]*/g) || [])
      .map(swNum)
      .filter((n) => !isNaN(n));
    return ns.length ? ns[ns.length - 1] : 0;
  };
  out.envio = amt(
    /\b(shipping|freight|envío|envio|flete|delivery|postage|carriage)\b/i,
  );
  out.impuestos = amt(/\b(duty|duties|customs|arancel|aduana)\b/i);
  const skip =
    /\b(sub-?total|total|tax|vat|iva|shipping|freight|envío|envio|flete|discount total|balance|amount due|paid|payment|page|tel|phone|fax|www|@|bank|iban|swift)\b/i;
  for (const l of L) {
    if (skip.test(l)) continue;
    const nums = [
      ...l.matchAll(/(?<![A-Za-z0-9\-\/])-?\d[\d.,]*%?(?![A-Za-z\-\/])/g),
    ]
      .map((m) => ({
        s: m[0],
        i: m.index,
        pct: /%$/.test(m[0]),
        v: swNum(m[0]),
      }))
      .filter((n) => !isNaN(n.v));
    if (nums.length < 3) continue;
    const tail = nums.slice(-5);
    const t = tail[tail.length - 1];
    const disc = tail.find((n) => n.pct);
    let best = null;
    for (const pass of [1, 2]) {
      for (let a = 0; a < tail.length && !best; a++) {
        for (let b = 0; b < tail.length && !best; b++) {
          if (a === b) continue;
          const q = tail[a],
            p = tail[b];
          if (
            t === q ||
            t === p ||
            q.pct ||
            p.pct ||
            q.v <= 0 ||
            p.v <= 0 ||
            q.v > 100000 ||
            q.v !== Math.round(q.v) ||
            !(t.v > 0)
          )
            continue;
          const dv = disc ? disc.v : 0;
          const exp = q.v * p.v * (1 - dv / 100);
          if (pass === 1 && Math.abs(exp - t.v) / t.v < 0.02) {
            best = {
              qty: q.v,
              price: p.v,
              disc: dv,
              total: t.v,
              cut: Math.min(q.i, p.i, disc ? disc.i : 9e9),
            };
          } else if (pass === 2 && !disc && a < b) {
            const d2 = 1 - t.v / (q.v * p.v);
            const pr = Math.round(d2 * 1000) / 10;
            if (d2 > 0.005 && d2 < 0.6 && Math.abs(pr - d2 * 100) < 0.06)
              best = {
                qty: q.v,
                price: p.v,
                disc: pr,
                total: t.v,
                cut: Math.min(q.i, p.i),
              };
          }
        }
      }
      if (best) break;
    }
    if (!best) continue;
    let desc = l
      .slice(0, best.cut)
      .replace(/\s{2,}/g, " ")
      .trim();
    const ft = desc.split(" ")[0] || "";
    const sk =
      /\d/.test(ft) &&
      /^[A-Z0-9][A-Z0-9\-\/.]{2,}$/i.test(ft) &&
      ft.length <= 20
        ? [0, ft]
        : desc.match(
            /\b([A-Z0-9][A-Z0-9\-\/.]{2,}\d[A-Z0-9\-\/.]*|\d{3,}[A-Z0-9\-]*)\b/,
          );
    const sku = sk ? sk[1] : "";
    if (sku && desc.startsWith(sku)) desc = desc.slice(sku.length).trim();
    desc = desc.replace(/^[\-–:·|]+\s*/, "");
    if (desc.length < 2) continue;
    out.lineas.push({
      desc: desc.slice(0, 80),
      sku,
      qty: best.qty,
      price: best.price,
      disc: best.disc,
      total: best.total,
    });
  }
  return out;
}

function swMatchItem(desc, sku) {
  const its = swItems();
  if (sku) {
    const x = its.find((r) => norm(r.data.ref || "") === norm(sku));
    if (x) return x;
  }
  const A = norm(desc)
    .split(" ")
    .filter((t) => t.length > 2);
  if (!A.length) return null;
  let best = null,
    bs = 0;
  for (const r of its) {
    const B = norm([r.data.nombre, r.data.ref, r.data.marca].join(" ")).split(
      " ",
    );
    const s = A.filter((t) => B.includes(t)).length / A.length;
    if (s > bs) {
      bs = s;
      best = r;
    }
  }
  return bs >= 0.6 ? best : null;
}

export { swDocLines, swNum, swParseInvoice, swMatchItem };
