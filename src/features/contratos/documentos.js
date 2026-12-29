import { listFiles, subirOAvisar } from "../../core/attachments.js";
import { load, saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { cliDoc, cliFind } from "../clientes/modulo.js";
import { ctDT, ctTot } from "./modulo.js";
import { MODLIST } from "../usuarios/index.js";

function ctEst(r) {
  const d = r.data;
  if (d.estado === "Anulado") return { k: "Anulado", c: "" };
  const t = ctTot(d);
  if (d.estado === "Cerrado")
    return t.saldo > 0.5
      ? { k: "Pago pendiente", c: "amber", cerrado: 1 }
      : { k: "Cerrado", c: "", cerrado: 1 };
  if (d.estado === "Recibido")
    return { k: "Por liquidar", c: "amber", pend: t.saldo > 0.5 };
  if (d.estado === "Pendiente de entrega")
    return { k: "Por entregar", c: "blue", pend: t.saldo > 0.5 };
  const ret = ctDT(d.fRetorno, d.hRetorno);
  if (ret && ret < new Date())
    return { k: "Vencido", c: "red", pend: t.saldo > 0.5 };
  return { k: "Abierto", c: "green", pend: t.saldo > 0.5 };
}

const ctL2 = (k) =>
  ({
    "Por entregar": T("Firmado · por entregar", "Signed · to deliver"),
    Abierto: T("En alquiler", "On rent"),
    Vencido: T("Atrasado", "Overdue"),
    "Por liquidar": T("Recibida · por liquidar", "Returned · to settle"),
    "Pago pendiente": T("Cerrado · saldo pendiente", "Closed · balance due"),
    Cerrado: T("Cerrado", "Closed"),
    Anulado: T("Anulado", "Void"),
  })[k] || k;

const CT_COLR = {
  "Por entregar": "#2463ce",
  Abierto: "#147645",
  Vencido: "#d3121b",
  "Por liquidar": "#955b00",
  "Pago pendiente": "#955b00",
  Cerrado: "#67676e",
  Anulado: "#bbb",
};

/* ---------- documentos del cliente ---------- */
async function cliDocs(cli) {
  if (!cli) return [];
  try {
    return (await listFiles("clientes/" + cli.id)).filter((f) =>
      /^\d+_doc-/.test(f.name),
    );
  } catch (_) {
    return [];
  }
}

async function cliEnsure(d) {
  await load("clientes").catch(() => []);
  let c = cliFind(d.cliente, d.doc, d.cel);
  if (!c) {
    c = await saveRec(
      "clientes",
      null,
      {
        nombre: d.cliente,
        tipoDoc: /^[A-Za-z]/.test(d.doc || "") ? "Pasaporte" : "CC",
        doc: d.doc,
        cel: d.cel,
        correo: d.correo,
        pais: d.pais,
        ciudad: d.ciudad,
        direccion: d.direccion,
        licencia: d.licencia,
        licVence: d.licVence,
        fechaNac: d.fechaNac,
        canal: "Contrato",
      },
      null,
      cliDoc(d.doc) || null,
    );
  } else {
    const add = {};
    for (const [k, v] of [
      ["cel", d.cel],
      ["correo", d.correo],
      ["direccion", d.direccion],
      ["ciudad", d.ciudad],
      ["licencia", d.licencia],
      ["licVence", d.licVence],
      ["fechaNac", d.fechaNac],
      ["pais", d.pais],
    ])
      if (v && !c.data[k]) add[k] = v;
    if (Object.keys(add).length)
      c = await saveRec(
        "clientes",
        c,
        Object.assign({}, c.data, add),
        c.sede,
        c.ref,
      );
  }
  return c;
}

async function cliUploadDocs(cli, files) {
  for (const [tag, f] of files) {
    if (!f) continue;
    const safe = (f.name || "doc.jpg")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\w.\-]+/g, "_");
    await subirOAvisar(
      `clientes/${cli.id}/${Date.now()}_doc-${tag}_${safe}`,
      f,
    );
  }
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installContratosDocumentos() {
  /* ======================================================================
   CONTRATOS v3 · espacio de trabajo integral + INSPECCIONES (tablet)
   ====================================================================== */
  MODLIST.push([
    "inspecciones",
    ["Inspecciones de motos (entrega y devolución)", "Bike inspections"],
  ]);

  MODS.inspecciones = {
    one: ["Inspección", "Inspection"],
    monthKey: "fecha",
    sort: "fecha",
    fields: [{ k: "placa", l: ["Placa", "Plate"] }],
    cols: [],
  };

  (function () {
    const css = document.createElement("style");
    css.textContent = `
.ctw{--b:#e7e7ea;--mut:#6b6b72}.ctw .hero{background:linear-gradient(120deg,#0b0b0b 0%,#1d1d22 70%,#3a0507 100%);color:#fff;border-radius:12px;padding:11px 16px;margin-bottom:10px;position:relative;overflow:hidden;display:grid;grid-template-columns:minmax(320px,1fr) fit-content(640px);gap:2px 20px;align-items:center}
.ctw .hero:after{content:"";position:absolute;right:-40px;top:-40px;width:180px;height:180px;border-radius:50%;background:rgba(211,18,27,.18)}.ctw .hero h2{font:800 20px/1.15 var(--fd);margin:0;align-self:end}.ctw .hero p{color:#c9c9cf;margin:0;font-size:12.5px;line-height:1.35;max-width:760px;grid-column:1;align-self:start}
.ctw .hact{display:flex;gap:8px 12px;flex-wrap:wrap;align-items:center;justify-content:flex-end;grid-area:1/2/span 2;max-width:640px;position:relative;z-index:1}.ctw .hact .btn{padding:6px 11px;font-size:13px}.ctw .hact>span[style="flex:1"]{display:none}.ctw .hact .btn{border:0}.ctw .hact .ghost2{background:rgba(255,255,255,.1);color:#fff}
.ctw .kp{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-bottom:10px}.ctw .kp>div{background:#fff;border:1px solid var(--b);border-radius:10px;padding:8px 11px;min-width:0;cursor:pointer;transition:.15s}.ctw .kp>div:hover{border-color:#bbb;transform:translateY(-1px)}
.ctw .kp .n{font:800 22px/1.1 var(--fd);overflow-wrap:anywhere}.ctw .kp .l{font-size:12px;line-height:1.3;color:var(--mut);margin-top:2px}.ctw .kp .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px}
.ctw .nav{display:flex;gap:4px;background:#f1f1f3;border-radius:10px;padding:3px;margin-bottom:10px;overflow-x:auto}.ctw .nav button{border:0;background:none;padding:7px 14px;border-radius:9px;font-weight:700;color:#55555c;cursor:pointer;white-space:nowrap}.ctw .nav button.on{background:#fff;color:#0b0b0b;box-shadow:0 1px 3px rgba(0,0,0,.08)}
.ctw .cols{display:grid;grid-template-columns:repeat(4,minmax(240px,1fr));gap:12px;align-items:start}.ctw .col{background:#f6f6f8;border-radius:14px;padding:10px}.ctw .col h3{margin:2px 4px 10px;font:800 13px var(--fd);text-transform:uppercase;letter-spacing:.5px;display:flex;justify-content:space-between}
.ctw .cc{background:#fff;border:1px solid var(--b);border-radius:12px;padding:11px 12px;margin-bottom:8px;cursor:pointer;border-left:4px solid #999;transition:.15s}.ctw .cc:hover{box-shadow:0 4px 14px rgba(0,0,0,.07)}.ctw .cc .t{display:flex;justify-content:space-between;gap:6px;align-items:center}.ctw .cc .nm{font-weight:700;font-size:14px;margin:6px 0 2px}.ctw .cc .mt{font-size:12px;color:var(--mut)}.ctw .cc .ac{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}
.ctw .ctrk .kpi,.ctw .ctrg{cursor:pointer;transition:.15s}.ctw .ctrk .kpi:hover{border-color:#bbb;transform:translateY(-1px);box-shadow:0 4px 14px rgba(0,0,0,.06)}.ctw .ctrg{border-radius:6px;padding:2px 4px;margin-left:-4px!important;margin-right:-4px!important}.ctw .ctrg:hover{background:#f6f6f8}
.ctw .empty2{color:var(--mut);font-size:12.5px;text-align:center;padding:16px 6px}
.stp{display:flex;gap:6px;margin-bottom:14px}.stp div{flex:1;padding:9px 10px;border-radius:10px;background:#f1f1f3;font-weight:700;font-size:12.5px;color:#6b6b6b;text-align:center;cursor:pointer}.stp div.on{background:#0b0b0b;color:#fff}.stp div.ok{background:#e9f7ef;color:#1a7f45}
.stpb{display:none}.stpb.on{display:block}.docs3{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.docs3 label.dz{border:1.5px dashed #bbb;border-radius:12px;padding:14px;text-align:center;cursor:pointer;font-size:12.5px;color:#555;background:#fafafa;display:block}.docs3 label.dz.ok{border-color:#147645;background:#eef9f2;color:#1a7f45}
.insp{max-width:900px;margin:0 auto}.insp .big .seg button{padding:10px 16px;font-size:15px}.insp .tbl td{padding:9px 8px}
@media(max-width:1100px){.ctw .kp{grid-template-columns:repeat(3,minmax(0,1fr))}.ctw .cols{grid-template-columns:repeat(2,minmax(240px,1fr))}}
@media(max-width:760px){.ctw .hero{display:block;padding:11px 14px}.ctw .hero p{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.ctw .hact{justify-content:flex-start;margin-top:8px;max-width:none}}
@media(max-width:640px){.ctw .kp{grid-template-columns:repeat(2,minmax(0,1fr))}.ctw .cols{grid-template-columns:1fr}.docs3{grid-template-columns:1fr}.stp div{font-size:11px;padding:8px 4px}}`;
    document.head.appendChild(css);
  })();
}

export {
  ctEst,
  ctL2,
  CT_COLR,
  cliDocs,
  cliEnsure,
  cliUploadDocs,
  installContratosDocumentos,
};
