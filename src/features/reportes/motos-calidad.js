import { ROUTES } from "../../app/routes.js";
import { render } from "../../app/shell.js";
import { load, motoBy, saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  debounce,
  diffD,
  esc,
  fd,
  fmtN,
  money,
  norm,
  num,
  plateH,
  toast,
  unaVez,
} from "../../core/utils.js";
import { rmTot, setRmIngMoto, setViewRepMotos, viewRepMotos } from "./motos.js";
import { openForm } from "../../ui/form.js";
import { confirmBox, modal } from "../../ui/modal.js";
import { MS_KEYS } from "../../ui/multi-select.js";

let RM_FIX = null;

function rmPlateFix() {
  const motos = (S.cache.motos || [])
    .map((m) => String(m.data.placa || "").toUpperCase())
    .filter(Boolean);
  const set = new Set(motos);
  const out = {};
  const cache = {};
  const sug = (p) => {
    if (cache[p] !== undefined) return cache[p];
    let r = null;
    const c = motos.filter((m) => m.length === p.length + 1 && m.startsWith(p));
    if (c.length === 1) r = c[0];
    else {
      const near = motos.filter(
        (m) =>
          m.length === p.length &&
          [...m].filter((ch, i) => ch !== p[i]).length === 1,
      );
      if (near.length === 1) r = near[0];
    }
    return (cache[p] = r);
  };
  for (const i of S.cache.ingresos || []) {
    const p = String(i.data.placa || "")
      .toUpperCase()
      .replace(/\s/g, "");
    if (!p || set.has(p)) continue;
    const s = sug(p);
    out[i.id] = { orig: p, sug: s };
  }
  return out;
}

const rmPlaca = (r) => {
  if (RM_FIX === null && S.cache.ingresos && S.cache.motos)
    RM_FIX = rmPlateFix();
  const p = String(r.data.placa || "")
    .toUpperCase()
    .replace(/\s/g, "");
  if (RM_FIX && RM_FIX[r.id] && RM_FIX[r.id].sug) return RM_FIX[r.id].sug;
  return p;
};

const rmDiasC = (d) => {
  const c = num(d.cantidad);
  if (c > 0 && c <= 120) return c;
  const p = num(d.precio),
    b = num(d.sinIva) || rmTot(d) / (1 + num(d.ivaPct) / 100);
  if (p > 0 && b > 0) {
    const x = Math.round((b / p) * 2) / 2;
    if (x > 0 && x <= 120) return x;
  }
  if (d.fSalida && d.fRetorno) return Math.max(1, diffD(d.fSalida, d.fRetorno));
  const mo =
    typeof motoBy === "function"
      ? motoBy(String(d.placa || "").toUpperCase())
      : null;
  const tf = mo ? num(mo.diaria_ref || mo.diaria) : 0;
  if (tf && b > 0) {
    const x = Math.max(1, Math.round(b / tf));
    if (x <= 120) return x;
  }
  return 0;
};

function rmCalidad() {
  const ing = (S.cache.ingresos || []).filter((r) =>
    ["Alquiler", "Horas extra"].includes(r.data.concepto),
  );
  const fix = RM_FIX || {};
  const sinPl = ing.filter((r) => !String(r.data.placa || "").trim());
  const malPl = Object.entries(fix).filter(([id]) =>
    ing.some((r) => r.id === id),
  );
  const conSug = malPl.filter(([, v]) => v.sug);
  const diasMal = ing.filter(
    (r) =>
      r.data.concepto === "Alquiler" &&
      (num(r.data.cantidad) > 120 || num(r.data.cantidad) <= 0),
  );
  return { ing, sinPl, malPl, conSug, diasMal };
}

async function rmCalidadModal() {
  const Q = rmCalidad();
  const ingById = (id) => (S.cache.ingresos || []).find((r) => r.id === id);
  const m = modal(
    T("Calidad de los datos de ventas (motos)", "Sales data quality"),
    `<p class="small muted" style="margin-top:0">${T("Registros importados o digitados con errores que afectan el reporte. El reporte ya los interpreta de forma segura; aquí puedes revisarlos y corregirlos.", "Records with errors that affect the report.")}</p>
   <div class="kv" style="margin-bottom:10px"><div><label>${T("Ventas de alquiler sin placa", "Rental sales without plate")}</label><span><b>${Q.sinPl.length}</b> ${T("(no se pueden asignar a una moto)", "(cannot be assigned)")}</span></div><div><label>${T("Placas mal escritas", "Misspelled plates")}</label><span><b>${Q.malPl.length}</b> · ${Q.conSug.length} ${T("con corrección sugerida", "with suggested fix")}</span></div><div><label>${T("Días cobrados inválidos (importación)", "Invalid days charged")}</label><span><b>${Q.diasMal.length}</b> ${T("· el reporte los calcula con valor ÷ tarifa", "· estimated as value ÷ rate")}</span></div></div>
   ${
     Q.malPl.length
       ? `<h3 style="margin:10px 0 6px">${T("Placas mal escritas", "Misspelled plates")}</h3><div class="tbl-wrap"><table class="tbl" style="font-size:12.5px"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Placa registrada", "Recorded plate")}</th><th>${T("Corrección sugerida", "Suggested")}</th><th class="num">${T("Total", "Total")}</th><th></th></tr></thead><tbody>${Q.malPl
           .map(([id, v]) => {
             const r = ingById(id);
             return r
               ? `<tr data-qi="${r.id}" style="cursor:pointer" title="${T("Abrir para corregir", "Open to fix")}"><td>${fd(r.data.fecha)}</td><td>${esc(r.data.cliente || "")}</td><td class="r b">${esc(v.orig)}</td><td>${v.sug ? plateH(v.sug) : '<span class="muted">—</span>'}</td><td class="num">${money(rmTot(r.data))}</td><td><button class="btn sm">${T("Corregir", "Fix")} ›</button></td></tr>`
               : "";
           })
           .join(
             "",
           )}</tbody></table></div>${isSuper() && Q.conSug.length ? `<button class="btn pri" data-fixpl style="margin-top:8px">${T("Aplicar las", "Apply the")} ${Q.conSug.length} ${T("correcciones sugeridas", "suggested fixes")}</button> <span class="small muted">${T("La placa original queda guardada en cada registro.", "Original plate is kept.")}</span>` : ""}`
       : ""
   }
   ${
     Q.diasMal.length
       ? `<h3 style="margin:14px 0 6px">${T("Días cobrados inválidos", "Invalid days charged")}</h3><div class="tbl-wrap" style="max-height:260px"><table class="tbl" style="font-size:12.5px"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Placa", "Plate")}</th><th class="num">${T("Cantidad registrada", "Recorded qty")}</th><th class="num">${T("Días interpretados", "Interpreted days")}</th><th class="num">${T("Total", "Total")}</th><th></th></tr></thead><tbody>${Q.diasMal
           .slice(0, 200)
           .map(
             (r) =>
               `<tr data-qi="${r.id}" style="cursor:pointer" title="${T("Abrir para corregir", "Open to fix")}"><td>${fd(r.data.fecha)}</td><td>${esc(r.data.cliente || "")}</td><td>${esc(r.data.placa || "—")}</td><td class="num r">${esc(String(r.data.cantidad ?? ""))}</td><td class="num b">${fmtN(rmDiasC(r.data))}</td><td class="num">${money(rmTot(r.data))}</td><td><button class="btn sm">${T("Corregir", "Fix")} ›</button></td></tr>`,
           )
           .join("")}</tbody></table></div>`
       : ""
   }
   ${Q.sinPl.length ? `<h3 style="margin:14px 0 6px">${T("Ventas de alquiler sin placa", "Rental sales without plate")} <span class="small muted" style="font-weight:500">· ${Q.sinPl.length}</span></h3><div class="toolbar" style="margin-bottom:6px"><div class="search">${ic("search")}<input data-qsp placeholder="${T("Buscar cliente, ID de venta, fecha (aaaa-mm)…", "Search…")}"></div><span class="small muted">${T("Se muestran las 300 más recientes que coinciden", "Showing latest 300 matches")}</span></div><div class="tbl-wrap" style="max-height:300px"><table class="tbl" style="font-size:12.5px"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("ID venta", "Sale ID")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Referencia moto", "Bike ref")}</th><th class="num">${T("Total", "Total")}</th><th></th></tr></thead><tbody data-qspb></tbody></table></div>` : ""}`,
    { size: "lg" },
  );
  m.querySelector(".modal").style.maxWidth = "1150px";
  const spRows = (q) => {
    const qq = norm(q || "");
    return Q.sinPl
      .filter(
        (r) =>
          !qq ||
          norm(
            [
              r.data.cliente,
              r.data.idVenta,
              r.data.fecha,
              r.data.ref,
              r.data.doc,
            ].join(" "),
          ).includes(qq),
      )
      .sort((a, b) => String(b.data.fecha).localeCompare(String(a.data.fecha)))
      .slice(0, 300)
      .map(
        (r) =>
          `<tr data-qi="${r.id}" style="cursor:pointer"><td>${fd(r.data.fecha)}</td><td>${esc(r.data.idVenta || "")}</td><td>${esc(r.data.cliente || "")}</td><td class="small">${esc(r.data.ref || "—")}</td><td class="num">${money(rmTot(r.data))}</td><td><button class="btn sm">${T("Agregar placa", "Add plate")} ›</button></td></tr>`,
      )
      .join("");
  };
  const spb = $("[data-qspb]", m);
  if (spb) {
    spb.innerHTML = spRows("");
    $("[data-qsp]", m).oninput = debounce((e) => {
      spb.innerHTML = spRows(e.target.value);
    }, 250);
  }
  m.addEventListener("click", (e) => {
    const tr = e.target.closest("tr[data-qi]");
    if (!tr) return;
    const r = ingById(tr.dataset.qi);
    if (!r) return;
    m.remove();
    openForm("ingresos", r);
    let seen = false;
    const iv = setInterval(() => {
      const open = document.querySelector(".ov [data-save]");
      if (open) seen = true;
      if (seen && !open) {
        clearInterval(iv);
        RM_FIX = null;
        setTimeout(() => rmCalidadModal(), 250);
      }
    }, 400);
    setTimeout(() => {
      if (!seen) clearInterval(iv);
    }, 8000);
  });
  const fb = $("[data-fixpl]", m);
  if (fb)
    fb.onclick = unaVez(async () => {
      if (
        !(await confirmBox(
          T(
            `¿Corregir la placa de ${Q.conSug.length} registros de venta con la sugerencia?`,
            "Apply fixes?",
          ),
        ))
      )
        return;
      fb.disabled = true;
      let n = 0;
      for (const [id, v] of Q.conSug) {
        const r = ingById(id);
        if (!r) continue;
        try {
          await saveRec(
            "ingresos",
            r,
            Object.assign({}, r.data, {
              placa: v.sug,
              placaOrig: v.orig,
            }),
            r.sede,
            v.sug,
          );
          n++;
        } catch (_) {}
      }
      m.remove();
      RM_FIX = null;
      toast(`${n} ${T("placas corregidas", "plates fixed")}`);
      render();
    });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installReportesMotosCalidad() {
  (function () {
    const R2 = {};
    for (const [k, v] of Object.entries(ROUTES)) {
      R2[k] = v;
      if (k === "reportes")
        R2.repmotos = {
          t: ["Reporte motos", "Fleet report"],
          icon: "chart",
          g: v.g,
          fn: viewRepMotos,
          mods: ["motos", "ingresos", "reservas"],
          show: () => isSuper() || lvl("reportes") >= 1,
        };
    }
    if (!R2.repmotos)
      R2.repmotos = {
        t: ["Reporte motos", "Fleet report"],
        icon: "chart",
        g: 3,
        fn: viewRepMotos,
        mods: ["motos", "ingresos", "reservas"],
        show: () => isSuper() || lvl("reportes") >= 1,
      };
    for (const k of Object.keys(ROUTES)) delete ROUTES[k];
    Object.assign(ROUTES, R2);
  })();

  /* ===== Reporte motos v2: KPIs con detalle, estado multi, calidad de datos ===== */
  MS_KEYS.push("rmest");

  setRmIngMoto((P) =>
    (S.cache.ingresos || []).filter(
      (r) =>
        rmPlaca(r) === P &&
        !["Venta moto", "Comisión venta moto"].includes(r.data.concepto),
    ),
  );

  (function () {
    const orig = viewRepMotos;
    setViewRepMotos(async function (el) {
      await Promise.all([load("motos"), load("ingresos").catch(() => [])]);
      RM_FIX = rmPlateFix();
      await orig(el);
      const st = S.params.rmot;
      // filtro por indicador
      const kp = $(".kp", el);
      if (kp) {
        const keys = ["all", "alq", "dias", "diasc", "ing", "sin"];
        [...kp.children].forEach((c, i) => {
          c.dataset.rmk = keys[i];
          c.title = T("Ver el detalle", "See details");
          if (st.kf === keys[i]) c.style.outline = "2px solid #0b0b0b";
        });
      }
      const Q = rmCalidad();
      const bar = document.createElement("div");
      bar.className = "card pad";
      bar.style.cssText =
        "margin-bottom:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-left:4px solid #955b00";
      bar.innerHTML = `<b>${T("Calidad de datos", "Data quality")}</b><span class="small">${Q.sinPl.length} ${T("ventas sin placa", "sales without plate")} · ${Q.malPl.length} ${T("placas mal escritas", "misspelled plates")} (${Q.conSug.length} ${T("asignadas por sugerencia", "auto-matched")}) · ${Q.diasMal.length} ${T("con días cobrados inválidos", "with invalid days")}</span><button class="btn sm" data-rmq2 style="margin-left:auto">${T("Revisar y corregir", "Review & fix")}</button>`;
      const hero = $(".hero", el);
      if (hero && (Q.sinPl.length || Q.malPl.length || Q.diasMal.length))
        hero.after(bar);
      if (st.kf && st.kf !== "all") {
        const lbl = {
          alq: T(
            "Motos con alquileres en el periodo",
            "Bikes rented in period",
          ),
          dias: T("Ordenadas por días alquilados", "Sorted by days rented"),
          diasc: T("Ordenadas por días cobrados", "Sorted by days charged"),
          ing: T("Motos con ingresos en el periodo", "Bikes with income"),
          sin: T(
            "Motos sin movimiento en el periodo",
            "Bikes with no movement",
          ),
        }[st.kf];
        const tb = $(".tbl-wrap", el);
        if (tb) {
          const chip = document.createElement("div");
          chip.style.cssText = "margin:0 0 8px";
          chip.innerHTML = `<span class="pill dark" style="font-size:12.5px">${esc(lbl)} · <button type="button" class="lk" data-rmkx style="color:#fff">${T("quitar", "clear")} ✕</button></span>`;
          tb.before(chip);
          setTimeout(
            () => chip.scrollIntoView({ behavior: "smooth", block: "start" }),
            60,
          );
        }
      }
      const oc = el.onclick;
      el.onclick = (e) => {
        const k = e.target.closest("[data-rmk]");
        if (k) {
          st.kf = k.dataset.rmk === "all" ? "" : k.dataset.rmk;
          const ord = {
            alq: "alq",
            dias: "dias",
            diasc: "diasc",
            ing: "ing",
            sin: "idle",
          }[st.kf];
          if (ord) st.ord = ord;
          return viewRepMotos(el);
        }
        if (e.target.closest("[data-rmkx]")) {
          st.kf = "";
          return viewRepMotos(el);
        }
        if (e.target.closest("[data-rmq2]")) return rmCalidadModal();
        return oc && oc(e);
      };
    });
    if (ROUTES.repmotos) ROUTES.repmotos.fn = viewRepMotos;
  })();
}

export {
  RM_FIX,
  rmPlateFix,
  rmPlaca,
  rmDiasC,
  rmCalidad,
  rmCalidadModal,
  installReportesMotosCalidad,
};
