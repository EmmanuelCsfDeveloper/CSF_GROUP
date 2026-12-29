import { load, loadMotos, saveRec, loadOrThrow } from "../../core/data.js";
import { L, T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper } from "../../core/permissions.js";
import { S, SEDES } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import { $, errMsg, esc, norm, num, toast } from "../../core/utils.js";
import { computeAlerts } from "../alertas/index.js";
import { PARSERS, xd } from "./lectores.js";

function isGastoBase(r) {
  let ok = 0;
  for (let i = 0; i < Math.min(r.length, 15); i++) {
    const row = r[i] || [];
    if (
      xd(row[0]) &&
      typeof row[1] === "string" &&
      typeof row[2] === "string" &&
      (typeof row[4] === "number" || typeof row[5] === "number")
    )
      ok++;
  }
  return ok >= 5;
}

const DEDUP = {
  motos: (d) => d.placa,
  hv: (d) => [d.placa, d.fecha, d.tipo, d.desc, d.conIva].join("|"),
  gastos: (d) => [d.fecha, d.proveedor, d.nfactura, d.conIva].join("|"),
  ingresos: (d) =>
    [
      d.fecha,
      norm(d.idVenta || ""),
      norm(d.cliente || ""),
      Math.round(num(d.total)),
      norm(d.concepto || ""),
      Math.round(num(d.cantidad || 1) * 100),
    ].join("|"),
  reservas: (d) => [d.placa, d.fRec, norm(d.cliente)].join("|"),
  multas: (d) => d.numero,
  depositos: (d) => [d.cliente, d.contrato, d.valor, d.fRenta].join("|"),
  control: (d) => [d.placa, d.fRegistro, d.detalle].join("|"),
  pagos: (d) => d.referencia,
  compras: (d) => [d.empresa, d.referencia, d.fPedido, d.precioCsf].join("|"),
  prestamos: (d) => norm(d.responsable) + "|" + d.total,
  inasistencias: (d) => [norm(d.empleado), d.fDesde, d.tipo].join("|"),
};

const IMP_ORDER = [
  "motos",
  "hv",
  "impuestos",
  "gastos",
  "ingresos",
  "reservas",
  "multas",
  "depositos",
  "control",
  "pagos",
  "compras",
  "prestamos",
  "inasistencias",
];

async function viewImportar(el) {
  if (!isSuper()) {
    el.innerHTML = `<div class="notice red">${T("Solo el super administrador puede importar.", "Only the super admin can import.")}</div>`;
    return;
  }
  const st = S.params.imp || (S.params.imp = { files: [] });
  let h = `<div class="page-h"><div><p>${T("Sube tus libros de Excel tal como los usas hoy. El sistema reconoce cada formato, te muestra cuántos registros encontró y evita duplicados si importas el mismo archivo dos veces. Carga primero el inventario de motos.", "Upload your Excel workbooks as you use them today. The system recognizes each format, shows how many records it found and skips duplicates if you import the same file twice. Load the motorcycle inventory first.")}</p></div></div>
  <div class="notice">${ic("shield")}<div>${T("No se importan contraseñas, números de tarjetas, salarios ni datos de cuentas bancarias del personal, aunque estén en los archivos. Los daños de motos tienen formatos libres por hoja: regístralos en el módulo “Daños”.", "Passwords, card numbers, salaries and staff bank data are never imported, even if present. Damage sheets use free layouts: enter them in the “Damages” module.")}</div></div>
  <label class="drop" style="display:block;padding:26px;margin-bottom:16px">${ic("upload", 22)}<br><b>${T("Selecciona uno o varios archivos de Excel", "Choose one or more Excel files")}</b><br><span class="small">.xlsx · .xlsm · .xls</span><input type="file" multiple hidden accept=".xlsx,.xlsm,.xls" data-files></label><div data-list></div><div data-log class="small" style="margin-top:12px"></div>`;
  el.innerHTML = h;
  const list = $("[data-list]", el),
    log = $("[data-log]", el);
  const drawList = () => {
    if (!st.files.length) {
      list.innerHTML = "";
      return;
    }
    list.innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Archivo", "File")}</th><th>${T("Tipo detectado", "Detected type")}</th><th>${T("Registros", "Records")}</th><th>${T("Sede", "Location")}</th></tr></thead><tbody>${st.files
      .map(
        (f, i) =>
          `<tr style="cursor:default"><td class="small">${esc(f.name)}</td><td>${f.parsers.length ? f.parsers.map((p) => `<span class="pill dark">${esc(L(p.l))}</span>`).join(" ") : `<span class="pill red">${T("No reconocido", "Not recognized")}</span>`}</td><td class="small">${
            Object.entries(f.counts || {})
              .map(([k, v]) => `${k}: <b>${v}</b>`)
              .join(" · ") || "—"
          }</td><td><select data-sd="${i}" class="inp">${Object.entries(SEDES)
            .map(
              ([k, v]) =>
                `<option value="${k}" ${f.sede === k ? "selected" : ""}>${v}</option>`,
            )
            .join("")}</select></td></tr>`,
      )
      .join(
        "",
      )}</tbody></table></div><div style="display:flex;gap:8px;margin-top:12px;justify-content:flex-end"><button class="btn" data-clear>${T("Limpiar", "Clear")}</button><button class="btn pri" data-go>${ic("upload", 16)} ${T("Importar todo", "Import all")}</button></div>`;
  };
  const ensureX = () =>
    new Promise((res, rej) => {
      if (window.XLSX) return res();
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
      s.onload = res;
      s.onerror = () => rej(new Error("No se pudo cargar el lector de Excel"));
      document.head.appendChild(s);
    });
  const reparse = (f) => {
    f.out = {};
    f.counts = {};
    f.parsers = f.parsers.filter((p) => {
      try {
        const o = p.parse(f.wb, f.sede);
        return Object.values(o).some((v) => v.length);
      } catch (_) {
        return false;
      }
    });
    for (const p of f.parsers) {
      const o = p.parse(f.wb, f.sede);
      for (const [k, v] of Object.entries(o)) {
        f.out[k] = (f.out[k] || []).concat(v);
        f.counts[k] = (f.counts[k] || 0) + v.length;
      }
    }
  };
  $("[data-files]", el).onchange = async (e) => {
    const fs = [...e.target.files];
    if (!fs.length) return;
    log.innerHTML = T("Leyendo archivos…", "Reading files…");
    try {
      await ensureX();
      await loadMotos();
    } catch (err) {
      log.innerHTML = `<span class="r">${esc(err.message)}</span>`;
      return;
    }
    for (const file of fs) {
      try {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array", cellDates: true });
        const cache = {};
        wb._rows = (n) =>
          cache[n] ||
          (cache[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], {
            header: 1,
            raw: true,
            defval: null,
            blankrows: true,
          }));
        const parsers = PARSERS.filter((p) => {
          try {
            return p.detect(wb);
          } catch (_) {
            return false;
          }
        });
        const f = {
          name: file.name,
          wb,
          parsers: parsers.filter(
            (p, _, a) =>
              !(p.id === "gastos" && a.some((x) => x.id === "ingresos")),
          ),
          sede: /BOG/i.test(file.name) ? "BOG" : "MED",
        };
        reparse(f);
        st.files.push(f);
      } catch (err) {
        log.innerHTML += `<div class="r">${esc(file.name)}: ${esc(err.message)}</div>`;
      }
    }
    log.innerHTML = "";
    drawList();
    e.target.value = "";
  };
  list.onchange = (e) => {
    const s = e.target.closest("[data-sd]");
    if (s) {
      const f = st.files[+s.dataset.sd];
      f.sede = s.value;
      reparse(f);
      drawList();
    }
  };
  list.onclick = async (e) => {
    if (e.target.closest("[data-clear]")) {
      st.files = [];
      drawList();
      log.innerHTML = "";
      return;
    }
    if (!e.target.closest("[data-go]")) return;
    const btn = e.target.closest("[data-go]");
    btn.disabled = true;
    const all = {};
    for (const f of st.files)
      for (const [k, v] of Object.entries(f.out || {}))
        all[k] = (all[k] || []).concat(v);
    const say = (t) => {
      log.innerHTML += `<div>${t}</div>`;
      log.scrollIntoView({ block: "end" });
    };
    try {
      for (const mod of IMP_ORDER) {
        const rows = all[mod];
        if (!rows || !rows.length) continue;
        if (mod === "impuestos") {
          const ms = await loadOrThrow("motos");
          let n = 0;
          for (const x of rows) {
            const r = ms.find((m) => m.data.placa === x.ref);
            if (!r) continue;
            const d = Object.assign({}, r.data);
            let ch = false;
            if (x.data.impAnio && num(d.impAnio) < x.data.impAnio) {
              d.impAnio = x.data.impAnio;
              ch = true;
            }
            if (x.data.impValor && !d.impValor) {
              d.impValor = x.data.impValor;
              ch = true;
            }
            if (x.data.fPago && !d.transito) {
              d.transito = "Gobernación de Antioquia";
              ch = true;
            }
            if (ch) {
              await saveRec("motos", r, d, r.sede, r.ref);
              n++;
            }
          }
          say(
            `✓ ${T("Impuestos actualizados en", "Taxes updated on")} <b>${n}</b> ${T("motos", "bikes")}`,
          );
          continue;
        }
        if (mod === "hv") {
          const ms = await load("motos", true);
          const plates = new Set(ms.map((m) => m.data.placa));
          const miss = rows.filter((x) => !plates.has(x.ref));
          if (miss.length)
            say(
              `<span class="muted">${miss.length} ${T("registros de hoja de vida sin moto en inventario (se importan igual).", "service records without a bike in inventory (imported anyway).")}</span>`,
            );
        }
        const exist = await loadOrThrow(mod);
        const keyF = DEDUP[mod];
        const have = new Set(exist.map((r) => keyF(r.data)));
        const fresh = [];
        for (const x of rows) {
          const k = keyF(x.data);
          if (have.has(k)) continue;
          have.add(k);
          fresh.push(x);
        }
        say(
          `${esc(mod)}: ${rows.length} ${T("encontrados", "found")}, <b>${fresh.length}</b> ${T("nuevos", "new")}…`,
        );
        for (let i = 0; i < fresh.length; i += 400) {
          const chunk = fresh.slice(i, i + 400);
          const { data, error } = await SB.from("records")
            .insert(
              chunk.map((x) => ({
                module: mod,
                sede: x.sede || null,
                ref: x.ref || null,
                data: x.data,
              })),
            )
            .select("id,ref,data");
          if (error) throw error;
          if (mod === "motos") {
            const priv = [];
            data.forEach((row, j) => {
              if (chunk[j].priv)
                priv.push({
                  module: "motos_priv",
                  ref: row.id,
                  data: chunk[j].priv,
                });
            });
            if (priv.length) {
              const { error: e2 } = await SB.from("records").insert(priv);
              if (e2) throw e2;
            }
          }
        }
        if (mod === "motos") await loadMotos(true);
        delete S.cache[mod];
        say(`✓ ${esc(mod)} ${T("listo", "done")}`);
      }
      say(`<b>${T("Importación terminada.", "Import finished.")}</b>`);
      toast(T("Importación terminada", "Import finished"));
      st.files = [];
      drawList();
      computeAlerts();
    } catch (err) {
      say(`<span class="r">${esc(errMsg(err))}</span>`);
      btn.disabled = false;
    }
  };
  drawList();
}

export { isGastoBase, DEDUP, IMP_ORDER, viewImportar };
