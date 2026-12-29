import { render } from "../../app/shell.js";
import {
  bySede,
  load,
  loadMotos,
  loadStaff,
  saveRec,
} from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  debounce,
  errMsg,
  esc,
  fd,
  money,
  norm,
  num,
  plateH,
  toast,
  today,
} from "../../core/utils.js";
import { dueBadge, statusPill, sumL } from "../../domain/pagos.js";
import {
  LINE_COL,
  LINE_COMING,
  LINE_EST,
  PARTE_COL,
  PARTE_FIN,
  lineEst,
  parteAuto,
  parteNext,
  parteTotal,
} from "./partes.js";
import { viewDanosRes } from "./responsabilidades.js";
import { rcPrompt } from "../revcore/datos.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { csvExport, listView } from "../../ui/list.js";
import { closeDrawer } from "../../ui/modal.js";
import { msOpt } from "../../ui/multi-select.js";

async function danoPartesSec(rec, el) {
  await load("partes");
  const ps = (S.cache.partes || []).filter((p) => p.data.danoId === rec.id);
  const box = document.createElement("div");
  box.className = "sec";
  box.innerHTML = `<h3>${ic("box")} ${T("Partes ordenadas para este daño", "Parts ordered for this damage")}<span class="sp"></span>${lvl("danos") >= 2 ? `<button class="btn sm dark" data-op>${ic("plus", 14)} ${T("Ordenar partes", "Order parts")}</button>` : ""}</h3>${
    ps.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Solicitada", "Ordered")}</th><th>${T("Partes", "Parts")}</th><th>${T("Proveedor", "Supplier")}</th><th class="num">${T("Total", "Total")}</th><th class="num">${T("Saldo", "Balance")}</th><th>${T("Entrega", "Delivery")}</th><th>${T("Estado", "Status")}</th></tr></thead><tbody>${ps
          .map((p) => {
            const x = p.data;
            return `<tr data-pid="${p.id}"><td class="nw">${fd(x.fSolicitud)}</td><td>${esc((x.lineas || []).map((l) => (num(l.cant) > 1 ? l.cant + "× " : "") + l.parte).join(", "))}</td><td class="small">${esc(x.proveedor || "")}</td><td class="num">${money(parteTotal(x))}</td><td class="num">${money(parteTotal(x) - sumL(x.anticipos))}</td><td>${PARTE_FIN.includes(x.estado) ? fd(x.fRecibida) : x.fEstimada ? dueBadge(x.fEstimada) : ""}</td><td>${statusPill(x.estado, PARTE_COL)}</td></tr>`;
          })
          .join("")}</tbody></table></div>`
      : `<p class="muted small" style="margin:0">${T("Aún no hay partes ordenadas para este daño.", "No parts ordered for this damage yet.")}</p>`
  }`;
  el.appendChild(box);
  box.onclick = (e) => {
    const tr = e.target.closest("tr[data-pid]");
    if (tr) {
      S._afterDrawer = null;
      return showDetail(
        "partes",
        S.cache.partes.find((x) => x.id === tr.dataset.pid),
      );
    }
    if (e.target.closest("[data-op]")) {
      const d = rec.data;
      const lineas = (d.items || [])
        .filter((x) => !x.tipo || x.tipo === "Repuesto")
        .map((x) => ({ parte: x.parte, cant: 1, valorUnit: x.valor }));
      closeDrawer();
      openForm("partes", null, {
        sede: rec.sede,
        preset: {
          danoId: rec.id,
          placa: d.placa,
          lineas,
          quienPaga: "Cliente responsable",
        },
        onSaved: () => {
          render();
          showDetail(
            "danos",
            (S.cache.danos || []).find((x) => x.id === rec.id) || rec,
          );
        },
      });
    }
  };
}

async function viewDanosTabs(el) {
  const st = S.params.dtab || (S.params.dtab = { t: "d" });
  await Promise.all([load("danos"), load("partes"), loadMotos(), loadStaff()]);
  const pend = (S.cache.partes || []).filter(
    (p) =>
      !PARTE_FIN.includes(p.data.estado) &&
      (S.sede === "ALL" || p.sede === S.sede),
  );
  const venc = pend.filter(
    (p) => parteNext(p.data) && parteNext(p.data) < today(),
  );
  el.innerHTML = `<div class="seg" style="margin-bottom:16px"><button data-dt="d" class="${st.t === "d" ? "on" : ""}">${T("Responsabilidades por daños", "Damage liabilities")}</button><button data-dt="p" class="${st.t === "p" ? "on" : ""}">${T("Partes ordenadas", "Parts ordered")}${pend.length ? ` <span class="pill ${venc.length ? "red" : "amber"}" style="margin-left:4px">${pend.length}</span>` : ""}</button></div>${st.t === "d" ? "" : `<div class="page-h" style="margin-bottom:12px"><div><p>${st.t === "d" ? T("Responsables, conceptos a cobrar, seguro, liquidación, acuerdo de pago, cuotas, pagos y gestión de cobro. Los cobros próximos generan alertas.", "Responsible parties, charges, insurance, settlement, payment agreement, installments, payments and collection follow-up. Upcoming collections trigger alerts.") : T("Control de las partes pedidas a talleres y concesionarios oficiales: cuándo se pidieron, estado, tiempo de entrega, anticipos y saldo, quién paga y quién es el responsable de la orden.", "Control of parts ordered from official shops and dealers: order date, status, lead time, deposits and balance, who pays and who owns the order.")}</p></div></div>`}<div data-dx></div>`;
  el.onclick = (e) => {
    const b = e.target.closest("[data-dt]");
    if (b && b.parentNode.parentNode === el) {
      st.t = b.dataset.dt;
      viewDanosTabs(el);
    }
  };
  el.onchange = null;
  const dx = $("[data-dx]", el);
  if (st.t === "p") return partesView(dx);
  else viewDanosRes(dx);
}

function partesView(el) {
  const st = S.params.pv || (S.params.pv = { v: "p", est: "", q: "" });
  const all = bySede(S.cache.partes || []);
  const can2 = lvl("danos") >= 2;
  const td = today();
  const L = [];
  for (const r of all)
    (r.data.lineas || []).forEach((l, i) =>
      L.push({ r, l, i, e: lineEst(l, r.data) }),
    );
  const U = (x) => num(x.l.cant) || 1;
  const sumU = (arr) => arr.reduce((s, x) => s + U(x), 0);
  const coming = L.filter((x) => LINE_COMING.includes(x.e)),
    here = L.filter((x) => x.e === "En sede / taller"),
    done = L.filter((x) =>
      ["Facturada y entregada", "Instalada"].includes(x.e),
    ),
    toOrder = L.filter((x) => x.e === "Por solicitar"),
    late = coming.filter((x) => x.l.fEstimada && x.l.fEstimada < td);
  const nextD = coming
    .map((x) => x.l.fEstimada)
    .filter(Boolean)
    .sort()[0];
  const val = L.filter((x) => x.e !== "No se necesita / cancelada").reduce(
      (s, x) => s + U(x) * num(x.l.valorUnit),
      0,
    ),
    pag = all.reduce((s, r) => s + sumL(r.data.anticipos), 0);
  const card = (k, lab, n, u, cls, sub) =>
    `<div class="card kpi ${cls || ""}" style="cursor:pointer;${st.est === k ? "outline:2px solid var(--black);outline-offset:-1px" : ""}" data-fe="${k}"><div class="l">${lab}</div><div class="v">${n}</div><div class="s">${u} ${T("unidades", "units")}${sub ? " · " + sub : ""}</div></div>`;
  let h = `<div class="grid g4" style="margin-bottom:10px">${card("coming", T("Por llegar", "On the way"), coming.length, sumU(coming), late.length ? "hot" : "", nextD ? T("próxima", "next") + " " + fd(nextD) : "")}${card("here", T("En sede / taller (sin facturar)", "At shop (not invoiced)"), here.length, sumU(here), "")}${card("done", T("Facturadas y entregadas", "Invoiced & delivered"), done.length, sumU(done), "")}${card("order", T("Por solicitar", "To order"), toOrder.length, sumU(toOrder), toOrder.length ? "hot" : "")}</div>`;
  h += `<div class="small muted" style="margin-bottom:12px">${all.length} ${T("órdenes", "orders")} · ${L.length} ${T("partes", "parts")} (${sumU(L)} ${T("unidades", "units")})${late.length ? ` · <b class="r">${late.length} ${T("con fecha estimada vencida", "past their ETA")}</b>` : ""}${val ? ` · ${T("Valor ordenado", "Ordered value")} ${money(val)} · ${T("Pagado", "Paid")} ${money(pag)} · ${T("Saldo", "Balance")} ${money(val - pag)}` : ""}</div>`;
  h += `<div class="toolbar"><div class="seg"><button data-v="p" class="${st.v === "p" ? "on" : ""}">${T("Por parte", "By part")}</button><button data-v="o" class="${st.v === "o" ? "on" : ""}">${T("Por orden", "By order")}</button></div>${st.v === "p" ? `<div class="search">${ic("search")}<input data-q placeholder="${T("Referencia, descripción, factura, orden…", "Part no., description, invoice, order…")}" value="${esc(st.q)}"></div><select data-est><option value="">${T("Todos los estados", "All statuses")}</option>${msOpt(st.est)}${LINE_EST.map((e) => `<option value="${e}" ${st.est === e ? "selected" : ""}>${tr(e)} (${L.filter((x) => x.e === e).length})</option>`).join("")}</select>` : ""}<div class="sp"></div>${st.v === "p" ? `<button class="btn sm" data-csv>${ic("dl", 15)} CSV</button>` : ""}${can2 ? `<button class="btn pri" data-newo>${ic("plus", 16)} ${T("Nueva orden", "New order")}</button>` : ""}</div><div data-pb></div>`;
  el.innerHTML = h;
  const pb = $("[data-pb]", el);
  if (st.v === "o") {
    listView("partes", pb, { above: () => "" });
    pb.querySelector(".toolbar [data-new]")?.remove();
  } else {
    const grp = {
      coming: LINE_COMING,
      here: ["En sede / taller"],
      done: ["Facturada y entregada", "Instalada"],
      order: ["Por solicitar"],
    };
    const q = norm(st.q);
    let rows = L.filter(
      (x) =>
        (!st.est ||
          String(st.est)
            .split("||")
            .some((k) => (grp[k] ? grp[k].includes(x.e) : x.e === k))) &&
        (!q ||
          norm(
            [
              x.l.referencia,
              x.l.parte,
              x.l.factura,
              x.l.pedidoImp,
              x.r.data.nOrden,
              x.r.data.proveedor,
              x.r.data.placa,
              x.l.nota,
            ].join(" "),
          ).includes(q)),
    );
    const ord = {
      "Por solicitar": 0,
      "En tránsito": 1,
      "En desempaque": 2,
      "En importación": 3,
      Solicitada: 4,
      "En sede / taller": 5,
      "Facturada y entregada": 6,
      Instalada: 7,
      "No se necesita / cancelada": 8,
    };
    rows.sort(
      (a, b) =>
        ord[a.e] - ord[b.e] ||
        String(a.l.fEstimada || "9").localeCompare(
          String(b.l.fEstimada || "9"),
        ) ||
        String(a.l.parte).localeCompare(b.l.parte),
    );
    pb.innerHTML = rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Referencia", "Part no.")}</th><th>${T("Descripción", "Description")}</th><th class="num">${T("Cant.", "Qty")}</th><th>${T("Estado", "Status")}</th><th>${T("Llegada aprox.", "ETA")}</th><th>${T("Factura", "Invoice")}</th><th>${T("Orden", "Order")}</th><th>${T("Pedido imp.", "Import ID")}</th><th>${T("Moto", "Bike")}</th></tr></thead><tbody>${rows.map((x) => `<tr data-rid="${x.r.id}" data-li="${x.i}"><td class="small nw"><b>${esc(x.l.referencia || "")}</b></td><td>${esc(x.l.parte || "")}${x.l.nota ? `<div class="small muted">${esc(x.l.nota)}</div>` : ""}</td><td class="num">${U(x)}</td><td>${can2 ? `<select class="inp" data-ls style="padding:4px 6px;font-size:12.5px;font-weight:600">${LINE_EST.map((e) => `<option ${e === x.e ? "selected" : ""} value="${e}">${tr(e)}</option>`).join("")}</select>` : statusPill(x.e, LINE_COL)}</td><td class="nw">${LINE_COMING.includes(x.e) && x.l.fEstimada ? dueBadge(x.l.fEstimada) : x.l.fEstimada ? `<span class="small muted">${fd(x.l.fEstimada)}</span>` : ""}</td><td class="small nw">${esc(x.l.factura || "")}</td><td class="small nw">${esc(x.r.data.nOrden || "")}</td><td class="small">${esc(x.l.pedidoImp || "")}</td><td>${x.r.data.placa ? plateH(x.r.data.placa) : ""}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="card empty">${T("Sin partes con este filtro.", "No parts with this filter.")}</div>`;
    pb.onchange = async (e) => {
      const s2 = e.target.closest("[data-ls]");
      if (!s2) return;
      const tr2 = s2.closest("tr");
      const r = all.find((x) => x.id === tr2.dataset.rid);
      const i = +tr2.dataset.li;
      const l = Object.assign({}, r.data.lineas[i]);
      const prev = lineEst(l, r.data);
      l.estado = s2.value;
      if (l.estado === "Facturada y entregada" && !l.factura) {
        const fa = await rcPrompt(T("Factura de la parte", "Part invoice"), [
          {
            k: "f",
            l: T("N.º de factura (opcional)", "Invoice no. (optional)"),
          },
        ]);
        if (fa && fa.f) l.factura = fa.f;
      }
      l.hist = (l.hist || []).concat({
        f: td,
        de: prev,
        a: l.estado,
        por: S.me.email,
      });
      const lineas = r.data.lineas.slice();
      lineas[i] = l;
      const nd = Object.assign({}, r.data, { lineas });
      nd.estado = parteAuto(nd);
      if (["Recibida", "Instalada"].includes(nd.estado) && !nd.fRecibida)
        nd.fRecibida = td;
      try {
        await saveRec("partes", r, nd, r.sede, r.ref);
        toast(`${l.parte}: ${tr(l.estado)}`);
        partesView(el);
      } catch (err) {
        toast(errMsg(err), 1);
      }
    };
    pb.onclick = (e) => {
      if (e.target.closest("select")) return;
      const tr2 = e.target.closest("tr[data-rid]");
      if (tr2)
        showDetail(
          "partes",
          all.find((x) => x.id === tr2.dataset.rid),
        );
    };
  }
  const qi = $("[data-q]", el);
  if (qi)
    qi.oninput = debounce(() => {
      st.q = qi.value;
      partesView(el);
      const n = $("[data-q]", el);
      if (n) {
        n.focus();
        n.setSelectionRange(n.value.length, n.value.length);
      }
    }, 300);
  const se = $("[data-est]", el);
  if (se)
    se.onchange = () => {
      st.est = se.value;
      partesView(el);
    };
  el.querySelectorAll("[data-v],[data-fe],[data-newo],[data-csv]").forEach(
    (b) =>
      (b.onclick = () => {
        if (b.dataset.v) {
          st.v = b.dataset.v;
          return partesView(el);
        }
        if (b.dataset.fe) {
          st.v = "p";
          st.est = st.est === b.dataset.fe ? "" : b.dataset.fe;
          return partesView(el);
        }
        if (b.hasAttribute("data-newo"))
          return openForm("partes", null, {
            preset: { lineas: [{ estado: "Solicitada", cant: 1 }] },
          });
        if (b.hasAttribute("data-csv"))
          csvExport(
            "partes_ordenadas",
            [
              { k: "ref", l: ["Referencia", "Part no."] },
              { k: "parte", l: ["Descripción", "Description"] },
              { k: "cant", l: ["Cantidad", "Qty"] },
              { k: "estado", l: ["Estado", "Status"] },
              { k: "fEstimada", l: ["Llegada aprox.", "ETA"] },
              { k: "factura", l: ["Factura", "Invoice"] },
              { k: "orden", l: ["Orden", "Order"] },
              { k: "imp", l: ["Pedido importación", "Import ID"] },
              { k: "proveedor", l: ["Proveedor", "Supplier"] },
              { k: "placa", l: ["Placa", "Plate"] },
              { k: "valor", l: ["Valor unitario", "Unit price"] },
              { k: "nota", l: ["Nota", "Note"] },
            ],
            L.map((x) => ({
              data: {
                ref: x.l.referencia,
                parte: x.l.parte,
                cant: U(x),
                estado: x.e,
                fEstimada: x.l.fEstimada || "",
                factura: x.l.factura || "",
                orden: x.r.data.nOrden || "",
                imp: x.l.pedidoImp || "",
                proveedor: x.r.data.proveedor || "",
                placa: x.r.data.placa || "",
                valor: x.l.valorUnit || "",
                nota: x.l.nota || "",
              },
            })),
          );
      }),
  );
}

export { danoPartesSec, viewDanosTabs, partesView };
