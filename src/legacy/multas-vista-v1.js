import { bySede, load, loadMotos, loadStaff } from "../core/data.js";
import { T, tr } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { lvl } from "../core/permissions.js";
import { S } from "../core/state.js";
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
  sedeN,
  today,
} from "../core/utils.js";
import { dueBadge } from "../domain/pagos.js";
import { mAcu, mAcuHtml, mAcuSaldo } from "../features/multas/acuerdos-pago.js";
import {
  MG,
  mCobro,
  mMotivo,
  mProv,
  mVal,
  multaGrupo,
} from "../features/multas/datos.js";
import { multaBulk } from "../features/multas/gestion.js";
import { viewMultas } from "../features/multas/vista.js";
import { showDetail } from "../ui/detail.js";
import { openForm } from "../ui/form.js";
import { csvExport } from "../ui/list.js";
import { msIs, msOpt } from "../ui/multi-select.js";

async function viewMultasV1(el) {
  el.innerHTML = '<div class="spin"></div>';
  await Promise.all([load("multas"), loadMotos(), loadStaff()]);
  const st =
    S.params.mt ||
    (S.params.mt = {
      tab: "cobro",
      q: "",
      sel: [],
      sub: "",
      mot: "",
      y: "",
      sort: "fd",
    });
  st.sel = st.sel || [];
  const all = bySede(S.cache.multas || []);
  const can2 = lvl("multas") >= 2;
  const td = today();
  const cnt = (g) => all.filter((r) => multaGrupo(r.data) === g);
  const sum = (arr, f) => arr.reduce((s, r) => s + f(r.data), 0);
  const noPay = all.filter((r) => r.data.clientePago !== "Sí"),
    paid = all.filter((r) => r.data.clientePago === "Sí");
  const asum = all.filter(
    (r) =>
      r.data.clientePago !== "Sí" &&
      (r.data.reportada === "Sí" || r.data.bajada === "Sí"),
  );
  let h = `<div class="page-h"><div><p>${T("Seguimiento completo de cada fotomulta: cobro al cliente, reporte al proveedor de pago y baja del sistema. Selecciona varias multas para actualizarlas al tiempo.", "Full tracking of each traffic fine: collection, report to the payment provider and removal from the system. Select several fines to update them at once.")}</p></div>${can2 ? `<button class="btn pri" data-new>${ic("plus", 16)} ${T("Nueva fotomulta", "New fine")}</button>` : ""}</div>
  <div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("Total de fotomultas", "Total fines")}</div><div class="v">${all.length}</div><div class="s">${T("Valor", "Value")} ${money(sum(all, mVal))}</div></div><div class="card kpi ${noPay.filter((r) => r.data.bajada !== "Sí").length ? "hot" : ""}"><div class="l">${T("Por cobrar a clientes", "To collect")}</div><div class="v">${money(
    sum(
      noPay.filter((r) => r.data.bajada !== "Sí"),
      mCobro,
    ),
  )}</div><div class="s">${noPay.filter((r) => r.data.bajada !== "Sí").length} ${T("multas abiertas sin pago", "open unpaid fines")}${all.filter((r) => mAcu(r.data) && r.data.clientePago !== "Sí").length ? ` · ${all.filter((r) => mAcu(r.data) && r.data.clientePago !== "Sí").length} ${T("en acuerdo", "in agreement")} (${T("saldo", "balance")} ${money(all.filter((r) => mAcu(r.data) && r.data.clientePago !== "Sí").reduce((s, r) => s + mAcuSaldo(r.data), 0))})` : ""}</div></div><div class="card kpi"><div class="l">${T("Recaudado de clientes", "Collected")}</div><div class="v">${money(sum(paid, mCobro))}</div><div class="s">${paid.length} ${T("pagadas por el cliente", "paid by customer")} · ${Math.round((paid.length / (all.length || 1)) * 100)}%</div></div><div class="card kpi"><div class="l">${T("Asumido por la empresa", "Absorbed by company")}</div><div class="v">${money(sum(asum, mProv))}</div><div class="s">${asum.length} ${T("reportadas/bajadas sin pago del cliente", "reported/removed without customer payment")} · ${all.filter((r) => mMotivo(r.data) === "Se niega a pagar").length} ${T("se niegan", "refuse")}</div></div></div>`;
  const TABS = [
    ...Object.entries(MG).map(([k, v]) => [
      k,
      T(v[0], v[1]),
      cnt(k).length,
      v[2],
    ]),
    ["all", T("Base general", "All fines"), all.length, ""],
  ];
  h += `<div class="tabs">${TABS.map((t) => `<button data-tab="${t[0]}" class="${st.tab === t[0] ? "on" : ""}">${t[1]} <span class="pill ${st.tab === t[0] ? t[3] : ""}" style="padding:0 7px">${t[2]}</span></button>`).join("")}</div>`;
  let rows = st.tab === "all" ? all : cnt(st.tab);
  if (st.tab === "baj" && st.sub)
    rows = rows.filter((r) =>
      st.sub === "p"
        ? r.data.clientePago === "Sí"
        : r.data.clientePago !== "Sí",
    );
  if (st.mot) rows = rows.filter((r) => msIs(st.mot, mMotivo(r.data)));
  if (st.acu) rows = rows.filter((r) => mAcu(r.data));
  if (st.y)
    rows = rows.filter((r) => String(r.data.fMulta || "").startsWith(st.y));
  const q = norm(st.q);
  if (q) rows = rows.filter((r) => norm(JSON.stringify(r.data)).includes(q));
  const sorts = {
    fd: (a, b) => String(b.data.fMulta).localeCompare(String(a.data.fMulta)),
    fa: (a, b) => String(a.data.fMulta).localeCompare(String(b.data.fMulta)),
    v: (a, b) => mVal(b.data) - mVal(a.data),
    p: (a, b) => String(a.data.placa).localeCompare(b.data.placa),
    c: (a, b) =>
      String(a.data.cliente || "").localeCompare(b.data.cliente || ""),
  };
  rows.sort(sorts[st.sort] || sorts.fd);
  const years = [
    ...new Set(
      all
        .map((r) => String(r.data.fMulta || "").slice(0, 4))
        .filter((x) => /^\d{4}$/.test(x)),
    ),
  ]
    .sort()
    .reverse();
  const motivos = [...new Set(all.map((r) => mMotivo(r.data)).filter(Boolean))];
  st.sel = st.sel.filter((id) => rows.some((r) => r.id === id));
  const tabDesc = {
    cobro: T(
      "Aún no las paga el cliente ni se han reportado. Contacta al cliente y registra su respuesta.",
      "Not yet paid by the customer nor reported. Contact the customer and log the response.",
    ),
    porRep: T(
      "El cliente ya pagó: falta reportarlas al proveedor para pagarlas y bajarlas del sistema.",
      "Customer paid: report them to the provider for payment and removal.",
    ),
    repP: T(
      "Pagadas por el cliente y ya reportadas al proveedor; pendientes de que bajen del sistema.",
      "Paid by customer and reported; waiting to be removed from the system.",
    ),
    repN: T(
      "Reportadas para pago y baja, pero el cliente no las pagó. Revisa la situación de cada cliente.",
      "Reported for payment and removal, but not paid by the customer. Review each customer case.",
    ),
    baj: T(
      "Ya no aparecen en el sistema de tránsito. Filtra entre las que pagó el cliente y las que asumió la empresa.",
      "Removed from the transit system. Filter by paid by customer or absorbed by the company.",
    ),
    all: T("Todas las fotomultas registradas.", "All recorded fines."),
  };
  h += `<p class="small muted" style="margin:-6px 0 10px">${tabDesc[st.tab]}</p>
  <div class="toolbar"><div class="search">${ic("search")}<input data-q placeholder="${T("Placa, N.º multa, cliente, cédula, contrato…", "Plate, fine no., customer, ID, contract…")}" value="${esc(st.q)}"></div>
  ${st.tab === "baj" ? `<div class="seg"><button data-sub="" class="${!st.sub ? "on" : ""}">${T("Todas", "All")}</button><button data-sub="p" class="${st.sub === "p" ? "on" : ""}">${T("Pagó el cliente", "Customer paid")}</button><button data-sub="n" class="${st.sub === "n" ? "on" : ""}">${T("Asumidas por la empresa", "Absorbed")}</button></div>` : ""}
  ${["cobro", "repN", "baj", "all"].includes(st.tab) ? `<select data-mot><option value="">${T("Toda situación del cliente", "Any customer situation")}</option>${msOpt(st.mot)}${motivos.map((x) => `<option ${st.mot === x ? "selected" : ""} value="${esc(x)}">${esc(tr(x))}</option>`).join("")}</select>` : ""}
  <button class="btn sm ${st.acu ? "dark" : ""}" data-acu>${T("Con acuerdo de pago", "With agreement")} (${all.filter((r) => mAcu(r.data) && (st.tab === "all" || multaGrupo(r.data) === st.tab)).length})</button><select data-y><option value="">${T("Todos los años", "All years")}</option>${years.map((y) => `<option ${st.y === y ? "selected" : ""}>${y}</option>`).join("")}</select>
  <select data-sort><option value="fd" ${st.sort === "fd" ? "selected" : ""}>${T("Más recientes", "Newest")}</option><option value="fa" ${st.sort === "fa" ? "selected" : ""}>${T("Más antiguas", "Oldest")}</option><option value="v" ${st.sort === "v" ? "selected" : ""}>${T("Mayor valor", "Highest value")}</option><option value="p" ${st.sort === "p" ? "selected" : ""}>${T("Placa", "Plate")}</option><option value="c" ${st.sort === "c" ? "selected" : ""}>${T("Cliente", "Customer")}</option></select>
  <div class="sp"></div><span class="small muted">${rows.length} ${T("multas", "fines")} · ${money(rows.reduce((s, r) => s + mVal(r.data), 0))}</span><button class="btn sm" data-csv>${ic("dl", 15)} CSV</button></div>`;
  h += "<div data-bbar></div>";
  if (!rows.length)
    h += `<div class="card empty"><h3>${T("Sin fotomultas en esta pestaña", "No fines in this tab")}</h3></div>`;
  else {
    const lim = st.lim || 200;
    h += `<div class="tbl-wrap"><table class="tbl"><thead><tr>${can2 ? `<th style="width:34px"><input type="checkbox" data-all style="width:17px;height:17px;accent-color:var(--red)" ${rows.slice(0, lim).every((r) => st.sel.includes(r.id)) ? "checked" : ""}></th>` : ""}<th>${T("Fecha", "Date")}</th><th>${T("Placa", "Plate")}</th><th>${T("N.º multa / infracción", "Fine no. / violation")}</th><th>${T("Cliente", "Customer")}</th><th class="num">${T("Tarifa", "Fine")}</th><th class="num">${T("Cobro", "Charged")}</th><th>${T("Pago del cliente", "Customer payment")}</th><th>${T("Proveedor", "Provider")}</th><th>${T("Sistema", "System")}</th><th>${T("Seguimiento", "Follow-up")}</th></tr></thead><tbody>${rows
      .slice(0, lim)
      .map((r) => {
        const d = r.data;
        const sel = st.sel.includes(r.id);
        const mot = mMotivo(d);
        const ult = (d.gestiones || []).slice(-1)[0];
        return `<tr data-id="${r.id}" style="${sel ? "background:#fff7e6" : ""}">${can2 ? `<td><input type="checkbox" data-ck="${r.id}" ${sel ? "checked" : ""} style="width:17px;height:17px;accent-color:var(--red)"></td>` : ""}<td class="nw">${fd(d.fMulta)}<div class="small muted">${d.fMulta ? diffD(d.fMulta, td) + " " + T("días", "days") : ""}</div></td><td>${plateH(d.placa)}<div class="small muted">${esc(sedeN(r.sede))}</div></td><td class="small"><b>${esc(d.numero || "")}</b><div class="muted">${esc([d.ciudad, d.infraccion].filter(Boolean).join(" · "))}</div></td><td>${esc(d.cliente || "—")}<div class="small muted">${esc([d.cel, d.contrato ? T("Contrato ", "Contract ") + d.contrato : ""].filter(Boolean).join(" · "))}</div></td><td class="num">${money(d.valorReal)}</td><td class="num">${d.valorCobro && num(d.valorCobro) !== num(d.valorReal) ? money(d.valorCobro) : '<span class="muted">=</span>'}</td>
      <td>${mAcu(d) ? mAcuHtml(d, true) : d.clientePago === "Sí" ? `<span class="pill green">${T("Pagó", "Paid")}${d.fPagoCliente ? " " + fd(d.fPagoCliente) : ""}</span>` : `<span class="pill ${mot === "Se niega a pagar" ? "red" : "amber"}">${esc(tr(mot || T("Sin pago", "Unpaid")))}</span>`}</td><td>${d.reportada === "Sí" ? `<span class="pill blue">${T("Reportada", "Reported")}${d.fReporte ? " " + fd(d.fReporte) : ""}</span>` : `<span class="pill">${T("Sin reportar", "Not reported")}</span>`}</td><td>${d.bajada === "Sí" ? `<span class="pill green">${T("Bajada", "Removed")}${d.fBajada ? " " + fd(d.fBajada) : ""}</span>` : `<span class="pill">${T("Activa", "Active")}</span>`}</td><td class="small">${d.proxContacto && d.clientePago !== "Sí" ? dueBadge(d.proxContacto) : ""}${ult ? `<div class="muted">${fd(ult.fecha)} · ${esc(String(ult.detalle || "").slice(0, 40))}</div>` : ""}</td></tr>`;
      })
      .join(
        "",
      )}</tbody><tfoot><tr>${can2 ? "<td></td>" : ""}<td colspan="4">${T("Total", "Total")} (${rows.length})</td><td class="num">${money(rows.reduce((s, r) => s + mVal(r.data), 0))}</td><td class="num">${money(rows.reduce((s, r) => s + mCobro(r.data), 0))}</td><td colspan="4"></td></tr></tfoot></table></div>${rows.length > lim ? `<div style="text-align:center;margin-top:10px"><button class="btn" data-more>${T("Mostrar más", "Show more")} (${rows.length - lim})</button></div>` : ""}`;
  }
  el.innerHTML = h;
  const rer = () => viewMultas(el);
  const drawBar = () => {
    const b = $("[data-bbar]", el);
    if (!b) return;
    b.innerHTML =
      can2 && st.sel.length
        ? `<div class="card pad" style="position:sticky;top:0;z-index:5;margin-bottom:10px;background:var(--black);color:#fff;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-color:#000"><b>${st.sel.length} ${T("seleccionada(s)", "selected")}</b><span class="small" style="opacity:.8">${money(rows.filter((r) => st.sel.includes(r.id)).reduce((s, r) => s + mVal(r.data), 0))}</span><div style="flex:1"></div><button class="btn sm" data-bq="pago">${T("Marcar pagadas por cliente", "Mark paid by customer")}</button><button class="btn sm" data-bq="rep">${T("Marcar reportadas", "Mark reported")}</button><button class="btn sm" data-bq="baj">${T("Marcar bajadas", "Mark removed")}</button><button class="btn sm pri" data-bulk>${ic("edit", 14)} ${T("Edición agrupada", "Bulk edit")}</button><button class="btn sm ghost" data-clr style="color:#fff">${T("Quitar selección", "Clear")}</button></div>`
        : "";
    const a = $("[data-all]", el);
    if (a)
      a.checked = rows
        .slice(0, st.lim || 200)
        .every((r) => st.sel.includes(r.id));
  };
  const markRow = (id, on) => {
    const tr = el.querySelector(`tr[data-id="${id}"]`);
    if (tr) {
      tr.style.background = on ? "#fff7e6" : "";
      const c = tr.querySelector("[data-ck]");
      if (c) c.checked = on;
    }
  };
  drawBar();
  const qi = $("[data-q]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    rer().then(() => {
      const n = $("[data-q]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 300);
  el.onchange = (e) => {
    const t = e.target;
    if (t.matches("[data-ck]")) {
      if (t.checked) st.sel.push(t.dataset.ck);
      else st.sel = st.sel.filter((x) => x !== t.dataset.ck);
      markRow(t.dataset.ck, t.checked);
      return drawBar();
    }
    if (t.matches("[data-all]")) {
      const ids = rows.slice(0, st.lim || 200).map((r) => r.id);
      st.sel = t.checked
        ? [...new Set(st.sel.concat(ids))]
        : st.sel.filter((x) => !ids.includes(x));
      ids.forEach((id) => markRow(id, t.checked));
      return drawBar();
    }
    if (t.matches("[data-mot]")) {
      st.mot = t.value;
      rer();
    }
    if (t.matches("[data-y]")) {
      st.y = t.value;
      rer();
    }
    if (t.matches("[data-sort]")) {
      st.sort = t.value;
      rer();
    }
  };
  el.onclick = (e) => {
    if (e.target.closest("input[type=checkbox]")) return;
    const tb = e.target.closest("[data-tab]");
    if (tb) {
      st.tab = tb.dataset.tab;
      st.sel = [];
      st.sub = "";
      st.mot = "";
      st.lim = 0;
      return rer();
    }
    const sb = e.target.closest("[data-sub]");
    if (sb) {
      st.sub = sb.dataset.sub;
      return rer();
    }
    if (e.target.closest("[data-acu]")) {
      st.acu = !st.acu;
      st.sel = [];
      return rer();
    }
    if (e.target.closest("[data-new]")) return openForm("multas", null);
    if (e.target.closest("[data-more]")) {
      st.lim = (st.lim || 200) + 300;
      return rer();
    }
    if (e.target.closest("[data-clr]")) {
      const old = st.sel;
      st.sel = [];
      old.forEach((id) => markRow(id, false));
      return drawBar();
    }
    const bq = e.target.closest("[data-bq]");
    if (bq)
      return multaBulk(
        rows.filter((r) => st.sel.includes(r.id)),
        bq.dataset.bq,
        () => {
          st.sel = [];
          rer();
        },
      );
    if (e.target.closest("[data-bulk]"))
      return multaBulk(
        rows.filter((r) => st.sel.includes(r.id)),
        "",
        () => {
          st.sel = [];
          rer();
        },
      );
    if (e.target.closest("[data-csv]"))
      return csvExport(
        "fotomultas_" + st.tab,
        [
          { k: "fMulta", l: ["Fecha", "Date"] },
          { k: "placa", l: ["Placa", "Plate"] },
          { k: "numero", l: ["N.º multa", "Fine no."] },
          { k: "ciudad", l: ["Ciudad", "City"] },
          { k: "infraccion", l: ["Infracción", "Violation"] },
          { k: "cliente", l: ["Cliente", "Customer"] },
          { k: "doc", l: ["Documento", "ID"] },
          { k: "cel", l: ["Teléfono", "Phone"] },
          { k: "contrato", l: ["Contrato", "Contract"] },
          { k: "valorReal", l: ["Tarifa", "Fine"] },
          { k: "valorCobro", l: ["Cobro cliente", "Charged"] },
          { k: "clientePago", l: ["Pagó cliente", "Customer paid"] },
          {
            k: "fPagoCliente",
            l: ["Fecha pago cliente", "Customer paid on"],
          },
          {
            k: "mot",
            l: ["Situación cliente", "Customer situation"],
            csv: (r) => mMotivo(r.data),
          },
          { k: "reportada", l: ["Reportada", "Reported"] },
          { k: "fReporte", l: ["Fecha reporte", "Reported on"] },
          {
            k: "valorProveedor",
            l: ["Pagado proveedor", "Paid to provider"],
          },
          { k: "bajada", l: ["Bajada", "Removed"] },
          { k: "fBajada", l: ["Fecha bajada", "Removed on"] },
          { k: "notas", l: ["Notas", "Notes"] },
        ],
        st.sel.length ? rows.filter((r) => st.sel.includes(r.id)) : rows,
      );
    const tr2 = e.target.closest("tr[data-id]");
    if (tr2)
      showDetail(
        "multas",
        all.find((r) => r.id === tr2.dataset.id),
      );
  };
}

export { viewMultasV1 };
