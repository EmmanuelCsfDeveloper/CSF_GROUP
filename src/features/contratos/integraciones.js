import { perezosa } from "../../app/perezosas.js";
import { render } from "../../app/shell.js";
import { renderFiles } from "../../core/attachments.js";
import { load, saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  esc,
  fd,
  fmtN,
  money,
  norm,
  num,
  plateH,
  plateN,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { cliDoc } from "../clientes/modulo.js";
import { CT_COLR, ctEst, ctL2 } from "./documentos.js";
import { ctFicha } from "./ficha.js";
import { inFicha } from "./inspecciones.js";
import { ctTot } from "./modulo.js";
import { closeDrawer, confirmBox, modal } from "../../ui/modal.js";

const ctNuevo = perezosa(() => import("./nuevo.js"), "ctNuevo");

async function motosHistImport() {
  if (!isSuper()) return;
  const m = modal(
    T("Cargar ingresos históricos por moto", "Load historical income per bike"),
    `<p class="muted" style="margin-top:0">${T("Pega una línea por moto con la placa y el total de ingresos de alquiler acumulado hasta la fecha de corte (por ejemplo, el reporte de Rentall). Formato: <b>PLACA;VALOR</b> (también sirve tabulación o coma).", "One line per bike: PLATE;VALUE")}</p><form class="form" onsubmit="return false"><div class="f w2"><label>${T("Fecha de corte", "Cut-off date")}</label><input type="date" data-hf value="${today()}"></div><div class="f w4"><label>${T("Fuente", "Source")}</label><input data-hs value="Rentall"></div><div class="f w6"><label>${T("Datos", "Data")}</label><textarea data-ht rows="10" placeholder="CJS69H;26800000&#10;XJM77G;18450000"></textarea></div><div class="f w6"><label class="chk"><input type="checkbox" data-hrep checked> ${T("Reemplazar el valor histórico si la moto ya tenía uno", "Replace existing value")}</label></div></form><div data-hprev class="small"></div>`,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn" data-hpv>${T("Revisar", "Preview")}</button><button class="btn pri" data-hok>${T("Cargar", "Load")}</button>`,
    },
  );
  const parse = () => {
    const all = S.cache.motos || [];
    return $("[data-ht]", m)
      .value.split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [p, ...rest] = l.split(/[;\t]|,(?=\s*[\d$])/);
        const pl = plateN(p || "");
        const v = num(rest.join("").replace(/\$/g, ""));
        return {
          pl,
          v,
          rec: all.find((x) => plateN(x.data.placa) === pl),
        };
      });
  };
  const prev = () => {
    const L = parse();
    $("[data-hprev]", m).innerHTML =
      `<div style="margin-top:8px"><b>${L.filter((x) => x.rec && x.v).length}</b> ${T("motos listas", "bikes ready")} · ${
        L.filter((x) => !x.rec).length
          ? `<span class="r">${T("No encontradas", "Not found")}: ${L.filter(
              (x) => !x.rec,
            )
              .map((x) => esc(x.pl))
              .join(", ")}</span>`
          : ""
      } · ${T("Total", "Total")} <b>${money(L.filter((x) => x.rec).reduce((s, x) => s + x.v, 0))}</b></div>`;
    return L;
  };
  $("[data-hpv]", m).onclick = prev;
  $("[data-hok]", m).onclick = unaVez(async () => {
    const L = prev().filter((x) => x.rec && x.v);
    if (!L.length) return toast(T("No hay datos válidos", "No valid data"), 1);
    if (
      !(await confirmBox(
        T(
          `¿Cargar ingresos históricos de <b>${L.length}</b> moto(s)?`,
          `Load ${L.length}?`,
        ),
      ))
    )
      return;
    const rep = $("[data-hrep]", m).checked;
    let n = 0;
    for (const x of L) {
      if (!rep && num(x.rec.data.ingresoHist)) continue;
      await saveRec(
        "motos",
        x.rec,
        Object.assign({}, x.rec.data, {
          ingresoHist: x.v,
          ingresoHistHasta: $("[data-hf]", m).value,
          ingresoHistFuente: $("[data-hs]", m).value,
        }),
        x.rec.sede,
        x.rec.ref,
      )
        .then(() => n++)
        .catch(() => {});
    }
    m.remove();
    S._mres = null;
    toast(`${n} ${T("moto(s) actualizadas", "bike(s) updated")}`);
    render();
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installContratosIntegraciones() {
  /* ===== Reservas → crear contrato · Perfil del cliente · Ingresos históricos por moto ===== */
  (function () {
    const R = MODS.reservas;
    const od = R.detail;
    R.detail = async (rec, el, d, top) => {
      if (od) await od(rec, el, d, top);
      if (lvl("contratos") < 1) return;
      const box = document.createElement("div");
      box.className = "sec";
      if (d.contratoId) {
        await load("contratos");
        const c = (S.cache.contratos || []).find((x) => x.id === d.contratoId);
        box.innerHTML = `<h3>${T("Contrato de alquiler", "Rental contract")}</h3>${c ? `<button class="btn sm" data-oct>${esc(c.data.numero)} · ${ctL2(ctEst(c).k)} ›</button>` : ""}`;
        el.appendChild(box);
        const b = $("[data-oct]", box);
        if (b)
          b.onclick = () => {
            closeDrawer();
            setTimeout(() => ctFicha(c.id), 250);
          };
        return;
      }
      if (d.estado === "Confirmada" && lvl("contratos") >= 2) {
        box.innerHTML = `<h3>${T("Contrato de alquiler", "Rental contract")}</h3><button class="btn pri" data-nct>${ic("file", 15)} ${T("Crear contrato de esta reserva", "Create contract from booking")}</button>`;
        el.appendChild(box);
        $("[data-nct]", box).onclick = () => {
          closeDrawer();
          setTimeout(() => ctNuevo(rec.id), 250);
        };
      }
    };
  })();

  (function () {
    const C = MODS.clientes;
    const od = C.detail;
    C.detail = async (rec, el, d, top) => {
      if (od) await od(rec, el, d, top);
      const dd = cliDoc(d.doc),
        nn = norm(d.nombre || "");
      const extra = document.createElement("div");
      el.appendChild(extra);
      extra.innerHTML = `<div class="sec"><h3>${ic("file", 16)} ${T("Documentos personales", "Personal documents")}</h3><div class="small muted" style="margin-bottom:6px">${T("Documento de identidad (frente y reverso), licencia de conducción, pasaporte y otros soportes del cliente.", "ID, license and other documents.")}</div><div data-cdocs2></div></div>`;
      renderFiles($("[data-cdocs2]", extra), "clientes/" + rec.id, {
        canUpload: lvl("clientes") >= 2,
      });
      if (lvl("contratos") < 1 && lvl("inspecciones") < 1) return;
      await Promise.all([load("contratos"), load("inspecciones")]);
      const mine = (S.cache.contratos || [])
        .filter(
          (c) =>
            c.data.clienteId === rec.id ||
            (dd.length >= 5 && cliDoc(c.data.doc) === dd) ||
            (!dd && norm(c.data.cliente || "") === nn),
        )
        .sort((a, b) =>
          String(b.data.fSalida).localeCompare(String(a.data.fSalida)),
        );
      const ids = new Set(mine.map((c) => c.id));
      const ins = (S.cache.inspecciones || [])
        .filter((i) => ids.has(i.data.contratoId))
        .sort((a, b) =>
          String(b.data.fecha).localeCompare(String(a.data.fecha)),
        );
      const tt = mine.reduce((s, c) => s + ctTot(c.data).total, 0),
        sal = mine.reduce((s, c) => s + Math.max(0, ctTot(c.data).saldo), 0);
      const s2 = document.createElement("div");
      s2.innerHTML = `<div class="sec"><h3>${T("Contratos de alquiler", "Rental contracts")} (${mine.length})</h3>${
        mine.length
          ? `<div class="small" style="margin-bottom:6px">${T("Valor total contratado", "Total contracted")} <b>${money(tt)}</b>${sal > 0.5 ? ` · <span class="r">${T("Saldo pendiente", "Balance due")} ${money(sal)}</span>` : ""} · ${T("abiertos", "open")} ${mine.filter((c) => ["Pendiente de entrega", "Abierto", "Recibido"].includes(c.data.estado)).length}</div><div class="tbl-wrap"><table class="tbl" style="font-size:13px"><thead><tr><th>${T("Contrato", "Contract")}</th><th>${T("Moto", "Bike")}</th><th>${T("Fechas", "Dates")}</th><th>${T("Estado", "Status")}</th><th class="num">${T("Total", "Total")}</th><th class="num">${T("Saldo", "Balance")}</th></tr></thead><tbody>${mine
              .map((c) => {
                const e = ctEst(c),
                  t = ctTot(c.data);
                return `<tr data-cct="${c.id}"><td><b>${esc(c.data.numero)}</b></td><td>${plateH(c.data.placa)}</td><td class="small">${fd(c.data.fSalida)} → ${fd(c.data.fEntrada || c.data.fRetorno)}</td><td><span class="pill" style="background:${CT_COLR[e.k]}1a;color:${CT_COLR[e.k]}">${ctL2(e.k)}</span></td><td class="num">${money(t.total)}</td><td class="num ${t.saldo > 0.5 ? "r" : ""}">${money(t.saldo)}</td></tr>`;
              })
              .join("")}</tbody></table></div>`
          : `<p class="muted small">${T("Sin contratos registrados en el sistema.", "No contracts.")}</p>`
      }</div>
   <div class="sec"><h3>${T("Listas de chequeo (inspecciones)", "Checklists")} (${ins.length})</h3>${
     ins.length
       ? ins
           .map((i) => {
             const nv =
               Object.values(i.data.chk || {}).filter((v) => v.v === "mal")
                 .length + (i.data.danos || []).length;
             return `<div class="kc" data-cin="${i.id}" style="display:flex;gap:8px;align-items:center;cursor:pointer;flex-wrap:wrap"><span class="pill ${i.data.tipo === "Salida" ? "blue" : "amber"}">${i.data.tipo === "Salida" ? T("Entrega", "Delivery") : T("Devolución", "Return")}</span>${plateH(i.data.placa)} <span class="small">${fd(i.data.fecha)} ${esc(i.data.hora || "")} · km ${fmtN(i.data.km)} · ${esc(i.data.numero || "")}</span><span style="margin-left:auto">${nv ? `<span class="pill amber">${nv} ${T("novedad(es)", "issue(s)")}</span>` : `<span class="small" style="color:var(--green)">✓ OK</span>`}</span></div>`;
           })
           .join("")
       : `<p class="muted small">${T("Sin inspecciones.", "No inspections.")}</p>`
   }</div>`;
      el.appendChild(s2);
      s2.addEventListener("click", (e) => {
        const c = e.target.closest("[data-cct]");
        if (c) {
          closeDrawer();
          setTimeout(() => ctFicha(c.dataset.cct), 250);
          return;
        }
        const i = e.target.closest("[data-cin]");
        if (i) inFicha(i.dataset.cin);
      });
    };
  })();

  (function () {
    const M = MODS.motos;
    const i = M.fields.findIndex((f) => f.k === "semanal");
    if (i >= 0 && !M.fields.find((f) => f.k === "ingresoHist"))
      M.fields.splice(
        i + 1,
        0,
        {
          sec: [
            "Ingresos históricos (antes del sistema)",
            "Historical income (before the system)",
          ],
          k: "ingresoHist",
          l: [
            "Ingresos por alquiler acumulados antes del sistema",
            "Rental income before the system",
          ],
          t: "money",
          w: 2,
          hint: [
            "Se suma a los ingresos registrados en el sistema para ver la vida completa de la moto",
            "Added to system income",
          ],
        },
        {
          k: "ingresoHistHasta",
          l: ["Fecha de corte", "Cut-off date"],
          t: "date",
          w: 2,
        },
        {
          k: "ingresoHistFuente",
          l: ["Fuente", "Source"],
          w: 2,
          def: "Rentall",
        },
      );
  })();
}

export { motosHistImport, installContratosIntegraciones };
