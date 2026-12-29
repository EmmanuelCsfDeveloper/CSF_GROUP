import { ROUTES } from "../../app/routes.js";
import { bySede, load } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  addD,
  curYM,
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
import { depEliminar } from "./eliminacion.js";
import { depCalc, depDevolver, depFicha, depLbl, depPill } from "./gestion.js";
import { openForm } from "../../ui/form.js";
import { csvExport } from "../../ui/list.js";

async function viewDepositos(el) {
  el.innerHTML = '<div class="spin"></div>';
  const rs = bySede(await load("depositos"));
  const st = S.params.dep || (S.params.dep = { tab: "act", q: "" });
  const td = today();
  const can = lvl("depositos") >= 2;
  const ym = curYM();
  const all = rs.map((r) => ({ r, c: depCalc(r.data) }));
  const act = all.filter((x) => x.c.saldo > 0.5);
  const progs = [];
  for (const x of act) for (const p of x.c.prog) progs.push({ x, p });
  progs.sort((a, b) => String(a.p.fecha).localeCompare(String(b.p.fecha)));
  const venc = progs.filter((z) => z.p.fecha < td),
    hoy = progs.filter((z) => z.p.fecha === td),
    sem = progs.filter((z) => z.p.fecha > td && z.p.fecha <= addD(td, 7));
  const devMes = all.reduce(
      (s, x) =>
        s +
        (x.r.data.devoluciones || [])
          .filter((v) => String(v.fecha).startsWith(ym))
          .reduce((a, v) => a + num(v.valor), 0),
      0,
    ),
    aplMes = all.reduce(
      (s, x) =>
        s +
        (x.r.data.aplicaciones || [])
          .filter((v) => String(v.fecha).startsWith(ym))
          .reduce((a, v) => a + num(v.valor), 0),
      0,
    );
  const q = norm(st.q);
  const pool =
    st.tab === "act"
      ? act
      : st.tab === "cerr"
        ? all.filter((x) => x.c.saldo <= 0.5)
        : all;
  const rows = (st.tab === "prog" ? [] : pool)
    .filter(
      (x) =>
        !q ||
        norm(
          [
            x.r.data.cliente,
            x.r.data.doc,
            x.r.data.placa,
            x.r.data.contrato,
            x.r.data.cel,
          ].join(" "),
        ).includes(q),
    )
    .sort((a, b) =>
      String(b.r.data.fecha).localeCompare(String(a.r.data.fecha)),
    );
  let h = `<div class="ctw"><div class="hero"><h2>${T("Depósitos de clientes", "Customer deposits")}</h2><p>${T("Control de cada garantía en dinero: devoluciones totales o parciales, saldos programados por días hábiles y valores aplicados por daños, multas u otros cargos.", "Full control of deposits, partial and scheduled refunds and applied amounts.")}</p><div class="hact">${can ? `<button class="btn pri" data-new>${ic("plus", 16)} ${T("Nuevo depósito", "New deposit")}</button>` : ""}<span style="flex:1"></span><span class="small" style="color:#c9c9cf;align-self:center">${T("Retenido en total", "Total held")} <b style="color:#fff">${money(act.reduce((s, x) => s + x.c.saldo, 0))}</b></span></div></div>
   <div class="kp">${[
     [T("Depósitos con saldo", "With balance"), act.length, "#955b00", "act"],
     [
       T("Devoluciones vencidas", "Overdue refunds"),
       venc.length,
       "#d3121b",
       "prog",
     ],
     [T("Devolver hoy", "Refund today"), hoy.length, "#0b0b0b", "prog"],
     [T("Próximos 7 días", "Next 7 days"), sem.length, "#2463ce", "prog"],
     [
       T("Devuelto este mes", "Refunded this month"),
       money(devMes),
       "#147645",
       "todos",
     ],
     [
       T("Aplicado este mes", "Applied this month"),
       money(aplMes),
       "#d3121b",
       "todos",
     ],
   ]
     .map(
       ([l, n, c, tb]) =>
         `<div data-goto="${tb}"><div class="n" style="color:${n && n !== "$0" ? c : "#737373"};font-size:${String(n).length > 8 ? "19px" : "26px"}">${n}</div><div class="l"><span class="dot" style="background:${c}"></span>${l}</div></div>`,
     )
     .join("")}</div>
   <div class="nav">${[
     ["act", T("Con saldo retenido", "With balance") + ` (${act.length})`],
     [
       "prog",
       T("Devoluciones programadas", "Scheduled refunds") +
         ` (${progs.length})`,
     ],
     ["cerr", T("Cerrados", "Closed")],
     ["todos", T("Todos", "All") + ` (${all.length})`],
   ]
     .map(
       ([k, l]) =>
         `<button data-tab="${k}" class="${st.tab === k ? "on" : ""}">${l}</button>`,
     )
     .join("")}</div>`;
  if (st.tab === "prog") {
    h += progs.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha programada", "Date")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Moto / contrato", "Bike / contract")}</th><th class="num">${T("Valor a devolver", "Amount")}</th><th class="num">${T("Saldo retenido", "Balance")}</th><th>${T("Estado", "Status")}</th><th></th></tr></thead><tbody>${progs
          .map((z) => {
            const d = z.x.r.data;
            return `<tr data-dp="${z.x.r.id}"><td class="nw b">${fd(z.p.fecha)}</td><td><b>${esc(d.cliente)}</b><div class="small muted">${esc(d.cel || "")}</div></td><td>${d.placa ? plateH(d.placa) : ""} <span class="small muted">${esc(d.contrato || "")}</span></td><td class="num b">${money(z.p.valor)}</td><td class="num">${money(z.x.c.saldo)}</td><td>${z.p.fecha < td ? `<span class="pill red">${T("Vencida", "Overdue")} · ${diffD(z.p.fecha, td)} ${T("día(s)", "day(s)")}</span>` : z.p.fecha === td ? `<span class="pill amber">${T("Hoy", "Today")}</span>` : `<span class="pill blue">${T("en", "in")} ${diffD(td, z.p.fecha)} ${T("día(s)", "day(s)")}</span>`}</td><td>${can ? `<button class="btn sm pri" data-qdev="${z.x.r.id}">${T("Devolver", "Refund")}</button>` : ""}</td></tr>`;
          })
          .join("")}</tbody></table></div>`
      : `<div class="card empty"><h3>${T("No hay devoluciones programadas", "No scheduled refunds")}</h3></div>`;
  } else {
    h +=
      `<div class="toolbar"><div class="search">${ic("search")}<input data-q placeholder="${T("Cliente, documento, placa, contrato…", "Search…")}" value="${esc(st.q)}"></div><div class="sp"></div><button class="btn sm" data-csv>${ic("dl", 15)} CSV</button></div>` +
      (rows.length
        ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Moto / contrato", "Bike / contract")}</th><th class="num">${T("Depósito", "Deposit")}</th><th class="num">${T("Devuelto", "Refunded")}</th><th class="num">${T("Aplicado", "Applied")}</th><th class="num">${T("Saldo", "Balance")}</th><th>${T("Próxima devolución", "Next refund")}</th><th>${T("Estado", "Status")}</th></tr></thead><tbody>${rows
            .map((x) => {
              const d = x.r.data,
                c = x.c;
              const pv = num(d.valor)
                  ? Math.round((c.dev / num(d.valor)) * 100)
                  : 0,
                pa = num(d.valor)
                  ? Math.round((c.apl / num(d.valor)) * 100)
                  : 0;
              return `<tr data-dp="${x.r.id}"><td class="nw">${fd(d.fecha)}<div class="small muted">${esc(tr(d.tipo || ""))}</div></td><td><b>${esc(d.cliente)}</b><div class="small muted">${esc(d.doc || "")}</div></td><td>${d.placa ? plateH(d.placa) : esc(d.moto || "")}<div class="small muted">${esc(d.contrato || "")}</div></td><td class="num b">${money(d.valor)}</td><td class="num" style="color:var(--green)">${c.dev ? money(c.dev) : "—"}</td><td class="num r">${c.apl ? money(c.apl) : "—"}</td><td class="num"><b>${money(c.saldo)}</b><div style="height:5px;background:#eee;border-radius:3px;overflow:hidden;display:flex;margin-top:3px;min-width:80px"><i style="width:${pv}%;background:#147645"></i><i style="width:${pa}%;background:#d3121b"></i></div></td><td class="nw small">${c.next ? `<b class="${c.next.fecha < td ? "r" : ""}">${fd(c.next.fecha)}</b> · ${money(c.next.valor)}` : "—"}</td><td class="nw">${depPill(c.est)}${isSuper() ? ` <button class="btn sm ghost" data-ddep="${x.r.id}" title="${T("Eliminar depósito", "Delete deposit")}" style="color:var(--red);padding:2px 6px">${ic("trash", 13)}</button>` : ""}</td></tr>`;
            })
            .join(
              "",
            )}</tbody><tfoot><tr><td colspan="3">${rows.length} ${T("depósitos", "deposits")}</td><td class="num">${money(rows.reduce((s, x) => s + num(x.r.data.valor), 0))}</td><td class="num">${money(rows.reduce((s, x) => s + x.c.dev, 0))}</td><td class="num">${money(rows.reduce((s, x) => s + x.c.apl, 0))}</td><td class="num">${money(rows.reduce((s, x) => s + x.c.saldo, 0))}</td><td colspan="2"></td></tr></tfoot></table></div>`
        : `<div class="card empty"><h3>${T("No hay depósitos en esta vista", "No deposits")}</h3></div>`);
  }
  el.innerHTML = h + "</div>";
  const qi = $("[data-q]", el);
  if (qi)
    qi.oninput = debounce(() => {
      st.q = qi.value;
      viewDepositos(el).then(() => {
        const n = $("[data-q]", el);
        if (n) {
          n.focus();
          n.setSelectionRange(n.value.length, n.value.length);
        }
      });
    }, 300);
  el.onclick = (e) => {
    const q2 = (s) => e.target.closest(s);
    const dd0 = q2("[data-ddep]");
    if (dd0) {
      e.stopPropagation();
      return depEliminar(
        (S.cache.depositos || []).find((x) => x.id === dd0.dataset.ddep),
      );
    }
    const qd = q2("[data-qdev]");
    if (qd) {
      e.stopPropagation();
      const r = (S.cache.depositos || []).find((x) => x.id === qd.dataset.qdev);
      return depDevolver(r);
    }
    const tb = q2("[data-tab]") || q2("[data-goto]");
    if (tb) {
      st.tab = tb.dataset.tab || tb.dataset.goto;
      return viewDepositos(el);
    }
    if (q2("[data-new]")) return openForm("depositos", null);
    if (q2("[data-csv]"))
      return csvExport(
        "depositos",
        [
          { k: "fecha", l: ["Fecha", "Date"] },
          { k: "cliente", l: ["Cliente", "Customer"] },
          { k: "doc", l: ["Documento", "ID"] },
          { k: "placa", l: ["Placa", "Plate"] },
          { k: "contrato", l: ["Contrato", "Contract"] },
          { k: "valor", l: ["Depósito", "Deposit"] },
          {
            k: "_d",
            l: ["Devuelto", "Refunded"],
            csv: (r) => depCalc(r.data).dev,
          },
          {
            k: "_a",
            l: ["Aplicado", "Applied"],
            csv: (r) => depCalc(r.data).apl,
          },
          {
            k: "_s",
            l: ["Saldo", "Balance"],
            csv: (r) => depCalc(r.data).saldo,
          },
          {
            k: "_e",
            l: ["Estado", "Status"],
            csv: (r) => depLbl(depCalc(r.data).est),
          },
          {
            k: "_n",
            l: ["Próxima devolución", "Next refund"],
            csv: (r) => {
              const n = depCalc(r.data).next;
              return n ? n.fecha + " " + n.valor : "";
            },
          },
        ],
        rows.map((x) => x.r),
      );
    const tr2 = q2("tr[data-dp]");
    if (tr2) return depFicha(tr2.dataset.dp);
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installDepositosVista() {
  (function () {
    ROUTES.depositos.fn = viewDepositos;
    const M = MODS.depositos;
    const oa = M.afterSave;
    M.afterSave = async (row, prev, d) => {
      if (oa) await oa(row, prev, d);
    };
  })();
}

export { viewDepositos, installDepositosVista };
