import { ROUTES } from "../../app/routes.js";
import { bySede, load, loadMotos, motoBy } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  debounce,
  diffD,
  esc,
  fd,
  money,
  norm,
  num,
  plateH,
  today,
} from "../../core/utils.js";
import { INF_CAT, infLbl } from "../../domain/catalogos.js";
import { mAcuHtml } from "./acuerdos-pago.js";
import {
  INF_GCOL,
  INF_GEST,
  infClosed,
  infCobrar,
  infGPill,
  infGest,
  infTram,
} from "./infracciones.js";
import { espWa } from "../reservas/lista-espera.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { csvExport } from "../../ui/list.js";
import { MS_KEYS, msIs, msOpt } from "../../ui/multi-select.js";

async function viewMultas(el) {
  const all0 = bySede(await load("multas"));
  await loadMotos();
  const st =
    S.params.inf ||
    (S.params.inf = {
      tab: "cobrar",
      g: "",
      sub: "",
      cierre: "",
      vista: "lista",
      q: "",
      mciu: "",
      msede: "",
      memp: "",
      minf: "",
      d1: "",
      d2: "",
    });
  const td = today();
  const can = lvl("multas") >= 2;
  const q = norm(st.q || ""),
    qd = String(st.q || "").replace(/\D/g, "");
  const base = all0.filter((r) => {
    const d = r.data;
    if (!msIs(st.mciu, d.ciudad || "")) return false;
    if (!msIs(st.msede, r.sede || "")) return false;
    if (!msIs(st.memp, d.empresa || "")) return false;
    if (!msIs(st.minf, d.infCod || "")) return false;
    if (st.d1 && String(d.fMulta) < st.d1) return false;
    if (st.d2 && String(d.fMulta) > st.d2) return false;
    if (q) {
      const hay = norm(
        [
          d.placa,
          d.numero,
          d.cliente,
          d.doc,
          d.cel,
          d.ciudad,
          d.contrato,
          infLbl(d),
          d.correo,
        ].join(" "),
      );
      if (!(
        hay.includes(q) ||
        (qd.length >= 4 &&
          String(d.doc || "")
            .replace(/\D/g, "")
            .includes(qd))
      ))
        return false;
    }
    return true;
  });
  const cob = base.filter((r) => infCobrar(r.data)),
    tram = base.filter((r) => infTram(r.data)),
    cerr = base.filter((r) => infClosed(r.data));
  const days = (r) =>
    Math.max(0, diffD(String(r.created_at || r.data.fMulta).slice(0, 10), td));
  const segV = cob.filter(
      (r) => r.data.proxContacto && r.data.proxContacto <= td,
    ),
    sin7 = cob.filter(
      (r) => infGest(r.data) === "Sin contactar" && days(r) > 7,
    ),
    porRep = tram.filter((r) => r.data.reportada !== "Sí");
  const tot = (a) =>
    a.reduce((s, r) => s + num(r.data.valorCobro || r.data.valorReal), 0);
  let rows =
    st.tab === "cobrar"
      ? cob.filter((r) => !st.g || infGest(r.data) === st.g)
      : st.tab === "tramite"
        ? tram.filter(
            (r) =>
              !st.sub ||
              (st.sub === "rep"
                ? r.data.reportada !== "Sí"
                : r.data.reportada === "Sí"),
          )
        : st.tab === "cerr"
          ? cerr.filter(
              (r) =>
                !st.cierre ||
                (st.cierre === "cli"
                  ? r.data.clientePago === "Sí"
                  : r.data.clientePago !== "Sí"),
            )
          : st.tab === "hoy"
            ? [...new Set([...segV, ...sin7, ...porRep])]
            : base;
  rows = rows
    .slice()
    .sort((a, b) => String(b.data.fMulta).localeCompare(String(a.data.fMulta)));
  const opt = (k, lst, ph) =>
    `<select data-${k}><option value="">${ph}</option>${msOpt(st[k])}${lst.map(([v, l]) => `<option value="${esc(v)}" ${st[k] === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  const ciuL = [...new Set(all0.map((r) => r.data.ciudad).filter(Boolean))]
      .sort()
      .map((c) => [c, c]),
    infL = [...new Set(all0.map((r) => r.data.infCod).filter(Boolean))].map(
      (c) => [c, (INF_CAT.find((x) => x[0] === c) || [c, c])[1]],
    );
  const gc = (g) => cob.filter((r) => infGest(r.data) === g).length;
  let h = `<div class="ctw"><div class="hero"><h2>${T("Infracciones de tránsito", "Traffic violations")}</h2><p>${T("Comparendos y fotomultas de la flota: cobro al cliente, trámite de pago con el proveedor y baja del sistema.", "Fines: customer collection, provider payment and removal.")}</p><div class="hact">${can ? `<button class="btn pri" data-new>${ic("plus", 16)} ${T("Nueva infracción", "New violation")}</button>` : ""}<span style="flex:1"></span><span class="small" style="color:#c9c9cf;align-self:center">${T("Por cobrar", "To collect")} <b style="color:#fff">${money(tot(cob))}</b> · ${cob.length}</span></div></div>
   ${
     segV.length || sin7.length || porRep.length
       ? `<div class="card pad" style="margin-bottom:12px;border-left:4px solid #d3121b;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><b style="font:800 14px var(--fd)">${T("Para hoy", "For today")}</b>${[
           [
             segV.length,
             T("seguimientos vencidos", "overdue follow-ups"),
             "#d3121b",
           ],
           [
             sin7.length,
             T("sin contactar hace más de 7 días", "not contacted > 7 days"),
             "#e08a00",
           ],
           [
             porRep.length,
             T("pagadas pendientes de reportar", "paid, to report"),
             "#2f6fdb",
           ],
         ]
           .filter((x) => x[0])
           .map(
             ([n, l, c]) =>
               `<span class="pill" style="background:${c}1a;color:${c};border-color:${c}55;cursor:pointer" data-hoy>${n} ${l}</span>`,
           )
           .join(
             "",
           )}<button class="btn sm dark" data-tab="hoy" style="margin-left:auto">${T("Ver todo lo de hoy", "See all")} ›</button></div>`
       : ""
   }
   <div class="nav">${[
     ["cobrar", T("Cobrar al cliente", "Collect"), cob.length],
     [
       "tramite",
       T("En trámite con el proveedor", "With provider"),
       tram.length,
     ],
     ["cerr", T("Cerradas", "Closed"), cerr.length],
     ["todas", T("Todas", "All"), base.length],
   ]
     .map(
       ([k, l, n]) =>
         `<button data-tab="${k}" class="${st.tab === k ? "on" : ""}">${l} <span class="muted" style="font-weight:600">${n}</span></button>`,
     )
     .join("")}</div>
   ${
     st.tab === "cobrar"
       ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${[
           ["", T("Todas", "All"), cob.length],
           ...INF_GEST.filter((g) => g !== "Asume la empresa").map((g) => [
             g,
             tr(g === "Acuerdo de pago" ? "Acuerdo" : g),
             gc(g),
           ]),
         ]
           .filter((x) => x[0] === "" || x[2])
           .map(
             ([g, l, n]) =>
               `<button class="btn sm ${st.g === g ? "dark" : ""}" data-g="${esc(g)}">${g ? `<span style="width:8px;height:8px;border-radius:50%;background:${INF_GCOL[g]};display:inline-block"></span>` : ""} ${esc(l)} <b>${n}</b></button>`,
           )
           .join("")}</div>`
       : ""
   }
   ${
     st.tab === "tramite"
       ? `<div style="display:flex;gap:6px;margin-bottom:10px">${[
           ["", T("Todas", "All"), tram.length],
           ["rep", T("Pagadas por reportar", "To report"), porRep.length],
           [
             "baja",
             T("Reportadas · pendientes de baja", "Reported · pending removal"),
             tram.length - porRep.length,
           ],
         ]
           .map(
             ([k, l, n]) =>
               `<button class="btn sm ${st.sub === k ? "dark" : ""}" data-sub="${k}">${l} <b>${n}</b></button>`,
           )
           .join("")}</div>`
       : ""
   }
   ${
     st.tab === "cerr"
       ? `<div style="display:flex;gap:6px;margin-bottom:10px">${[
           ["", T("Todas", "All"), cerr.length],
           [
             "cli",
             T("Pagó el cliente", "Customer paid"),
             cerr.filter((r) => r.data.clientePago === "Sí").length,
           ],
           [
             "emp",
             T("Asumió la empresa", "Company paid"),
             cerr.filter((r) => r.data.clientePago !== "Sí").length,
           ],
         ]
           .map(
             ([k, l, n]) =>
               `<button class="btn sm ${st.cierre === k ? "dark" : ""}" data-cierre="${k}">${l} <b>${n}</b></button>`,
           )
           .join("")}</div>`
       : ""
   }
   <div class="toolbar" style="flex-wrap:wrap"><div class="search">${ic("search")}<input data-q placeholder="${T("Placa, cliente, cédula, N.º comparendo, ciudad…", "Plate, customer, ID, ticket…")}" value="${esc(st.q)}"></div>${opt("mciu", ciuL, T("Toda ciudad / tránsito", "All cities"))}${opt(
     "msede",
     [
       ["MED", "Medellín"],
       ["BOG", "Bogotá"],
     ],
     T("Toda sede", "All locations"),
   )}${opt(
     "memp",
     [
       ["CSF Rentals", "CSF Rentals"],
       ["CSF Compraventa", "CSF Compraventa"],
       ["CSF Software", "CSF Software"],
     ],
     T("Toda empresa", "All companies"),
   )}${opt("minf", infL, T("Todo tipo de infracción", "All types"))}<span class="small muted">${T("Desde", "From")}</span><input type="date" data-d1 value="${esc(st.d1)}"><span class="small muted">${T("hasta", "to")}</span><input type="date" data-d2 value="${esc(st.d2)}">${st.q || st.mciu || st.msede || st.memp || st.minf || st.d1 || st.d2 ? `<button class="btn sm ghost" data-clr>${T("Quitar filtros", "Clear")}</button>` : ""}<div class="sp"></div><div class="seg">${[
     ["lista", T("Lista", "List")],
     ["cliente", T("Por cliente", "By customer")],
     ["placa", T("Por placa", "By plate")],
   ]
     .map(
       ([k, l]) =>
         `<button data-vista="${k}" class="${st.vista === k ? "on" : ""}">${l}</button>`,
     )
     .join(
       "",
     )}</div><button class="btn sm" data-csv>${ic("dl", 15)} CSV</button></div>`;
  if (st.vista === "cliente" || st.vista === "placa") {
    const G = {};
    for (const r of rows) {
      const d = r.data;
      const k =
        st.vista === "cliente"
          ? String(d.doc || "").replace(/\D/g, "") ||
            norm(d.cliente || "") ||
            "—"
          : d.placa || "—";
      (G[k] = G[k] || { k, items: [] }).items.push(r);
    }
    const L = Object.values(G).sort(
      (a, b) => b.items.length - a.items.length || tot(b.items) - tot(a.items),
    );
    const mx = Math.max(1, ...L.map((x) => x.items.length));
    h += L.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${st.vista === "cliente" ? T("Cliente", "Customer") : T("Placa", "Plate")}</th><th>${T("Infracciones", "Violations")}</th><th class="num">${T("Valor", "Amount")}</th><th class="num">${T("Por cobrar", "To collect")}</th><th>${st.vista === "cliente" ? T("Placas", "Plates") : T("Clientes", "Customers")}</th><th>${T("Última", "Last")}</th><th></th></tr></thead><tbody>${L.map(
          (g) => {
            const f = g.items[0].data;
            const pend = g.items.filter((r) => infCobrar(r.data));
            return `<tr data-grp="${esc(st.vista === "cliente" ? String(f.doc || "").replace(/\D/g, "") || f.cliente || "" : f.placa)}"><td>${st.vista === "cliente" ? `<b>${esc(f.cliente || "—")}</b><div class="small muted">${esc(f.doc || "")}${f.cel ? " · " + esc(f.cel) : ""}</div>` : `${plateH(f.placa)} <span class="small muted">${esc((motoBy(f.placa) || {}).modelo || "")}</span>`}</td><td><div style="display:flex;align-items:center;gap:8px"><b>${g.items.length}</b><div style="flex:1;min-width:80px;height:7px;background:#eee;border-radius:4px"><div style="height:7px;border-radius:4px;background:#c40000;width:${(g.items.length / mx) * 100}%"></div></div></div></td><td class="num">${money(tot(g.items))}</td><td class="num ${pend.length ? "r b" : ""}">${pend.length ? money(tot(pend)) + " · " + pend.length : "—"}</td><td class="small">${
              st.vista === "cliente"
                ? [...new Set(g.items.map((r) => r.data.placa))]
                    .slice(0, 5)
                    .map((p) => plateH(p))
                    .join(" ")
                : [
                    ...new Set(
                      g.items.map((r) => r.data.cliente).filter(Boolean),
                    ),
                  ]
                    .slice(0, 3)
                    .map(esc)
                    .join(", ")
            }</td><td class="nw small">${fd(
              g.items
                .map((r) => r.data.fMulta)
                .sort()
                .pop(),
            )}</td><td>${st.vista === "cliente" && f.cel && pend.length ? `<a class="btn sm" target="_blank" rel="noopener" href="${espWa(f.cel, `Hola ${String(f.cliente || "").split(" ")[0]}, te escribimos de CSF Rentals. Tienes ${pend.length} infracción(es) de tránsito pendientes de pago por ${money(tot(pend))}, generadas durante tus alquileres: ${pend.map((r) => `${r.data.placa} ${fd(r.data.fMulta)} (${infLbl(r.data)})`).join("; ")}. ¿Podemos ayudarte a gestionar el pago?`)}">WhatsApp</a>` : ""}</td></tr>`;
          },
        ).join("")}</tbody></table></div>`
      : `<div class="card empty"><h3>${T("Sin infracciones para mostrar", "Nothing to show")}</h3></div>`;
  } else {
    h += rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Placa", "Plate")}</th><th>${T("Infracción", "Violation")}</th><th>${T("Ciudad", "City")}</th><th>${T("Cliente", "Customer")}</th><th class="num">${T("Cobro", "Charge")}</th><th>${T("Gestión", "Status")}</th><th>${T("Proveedor", "Provider")}</th></tr></thead><tbody>${rows
          .slice(0, st.lim || 300)
          .map((r) => {
            const d = r.data;
            const g = infGest(d);
            return `<tr data-id="${r.id}"><td class="nw">${fd(d.fMulta)}<div class="small muted">${esc(d.numero || "")}</div></td><td>${plateH(d.placa)}<div class="small muted">${esc(d.empresa || "")}</div></td><td class="small">${esc(infLbl(d)) || `<span class="pill amber">${T("Sin tipo", "No type")}</span>`}</td><td class="small">${esc(d.ciudad || "—")}</td><td><b>${esc(d.cliente || "—")}</b><div class="small muted">${esc(d.doc || "")}</div></td><td class="num b">${money(d.valorCobro || d.valorReal)}</td><td>${infGPill(g)}${g === "Acuerdo de pago" ? `<div style="margin-top:4px">${mAcuHtml(d, true)}</div>` : ""}${infCobrar(d) && d.proxContacto ? `<div class="small ${d.proxContacto <= td ? "r b" : "muted"}">${T("Seguimiento", "Follow-up")} ${fd(d.proxContacto)}</div>` : ""}</td><td class="small">${d.bajada === "Sí" ? `<span class="pill green">✓ ${T("Bajada", "Removed")}</span>` : d.reportada === "Sí" ? `<span class="pill blue">${T("Reportada", "Reported")}</span>` : infTram(d) ? `<span class="pill amber">${T("Por reportar", "To report")}</span>` : "—"}</td></tr>`;
          })
          .join(
            "",
          )}</tbody><tfoot><tr><td colspan="5">${rows.length} ${T("infracciones", "violations")}</td><td class="num">${money(tot(rows))}</td><td colspan="2"></td></tr></tfoot></table></div>${rows.length > (st.lim || 300) ? `<div style="text-align:center;margin-top:8px"><button class="btn sm" data-more>${T("Ver más", "Load more")}</button></div>` : ""}`
      : `<div class="card empty"><h3>${T("Sin infracciones en esta vista", "Nothing here")}</h3></div>`;
  }
  el.innerHTML = h + "</div>";
  const re = () => viewMultas(el);
  const qi = $("[data-q]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    re().then(() => {
      const n = $("[data-q]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 300);
  el.onchange = (e) => {
    const t = e.target;
    for (const k of ["mciu", "msede", "memp", "minf"])
      if (t.matches(`[data-${k}]`)) {
        st[k] = t.value;
        return re();
      }
    if (t.matches("[data-d1]")) {
      st.d1 = t.value;
      return re();
    }
    if (t.matches("[data-d2]")) {
      st.d2 = t.value;
      return re();
    }
  };
  el.onclick = (e) => {
    const q2 = (s) => e.target.closest(s);
    if (q2("[data-new]")) return openForm("multas", null);
    const tb = q2("[data-tab]");
    if (tb) {
      st.tab = tb.dataset.tab;
      st.lim = 0;
      return re();
    }
    if (q2("[data-hoy]")) {
      st.tab = "hoy";
      return re();
    }
    const g = q2("[data-g]");
    if (g) {
      st.g = st.g === g.dataset.g ? "" : g.dataset.g;
      return re();
    }
    const sb = q2("[data-sub]");
    if (sb && st.tab === "tramite") {
      st.sub = sb.dataset.sub;
      return re();
    }
    const ci = q2("[data-cierre]");
    if (ci) {
      st.cierre = ci.dataset.cierre;
      return re();
    }
    const v = q2("[data-vista]");
    if (v) {
      st.vista = v.dataset.vista;
      return re();
    }
    if (q2("[data-clr]")) {
      Object.assign(st, {
        q: "",
        mciu: "",
        msede: "",
        memp: "",
        minf: "",
        d1: "",
        d2: "",
      });
      return re();
    }
    if (q2("[data-more]")) {
      st.lim = (st.lim || 300) + 300;
      return re();
    }
    const gr = q2("tr[data-grp]");
    if (gr && !q2("a")) {
      st.vista = "lista";
      st.q = gr.dataset.grp;
      st.tab = "todas";
      return re();
    }
    if (q2("[data-csv]"))
      return csvExport(
        "infracciones",
        [
          { k: "fMulta", l: ["Fecha", "Date"] },
          { k: "numero", l: ["N.º comparendo", "Ticket"] },
          { k: "placa", l: ["Placa", "Plate"] },
          {
            k: "_i",
            l: ["Infracción", "Violation"],
            csv: (r) => infLbl(r.data),
          },
          { k: "velLimite", l: ["Límite km/h", "Limit"] },
          { k: "velReg", l: ["Registrada km/h", "Recorded"] },
          { k: "ciudad", l: ["Ciudad", "City"] },
          { k: "depto", l: ["Departamento", "Dept."] },
          { k: "empresa", l: ["Empresa", "Company"] },
          { k: "cliente", l: ["Cliente", "Customer"] },
          { k: "doc", l: ["Documento", "ID"] },
          { k: "cel", l: ["Celular", "Phone"] },
          { k: "valorReal", l: ["Tarifa real", "Fine"] },
          { k: "valorCobro", l: ["Cobro", "Charge"] },
          {
            k: "_g",
            l: ["Gestión", "Status"],
            csv: (r) => infGest(r.data),
          },
          { k: "reportada", l: ["Reportada", "Reported"] },
          { k: "bajada", l: ["Bajada", "Removed"] },
        ],
        rows,
      );
    const trr = q2("tr[data-id]");
    if (trr)
      showDetail(
        "multas",
        all0.find((x) => x.id === trr.dataset.id),
      );
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMultasVista() {
  MS_KEYS.push("mciu", "msede", "memp", "minf");

  (function () {
    if (ROUTES.multas) ROUTES.multas.fn = viewMultas;
  })();
}

export { viewMultas, installMultasVista };
