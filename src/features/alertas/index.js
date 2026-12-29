import { render } from "../../app/shell.js";
import { pedir } from "../../core/consultas.js";
import { adelantarMods, bySede, load } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SS } from "../../core/storage.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  addD,
  curYM,
  diffD,
  errMsg,
  esc,
  fd,
  iso,
  money,
  num,
  pd,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { danoTotal } from "../../domain/estados.js";
import { nextDue } from "../../domain/pagos.js";
import { cajaSaldo } from "../caja/modulo.js";
import { cvFicha } from "../compraventa/vista.js";
import { ctEst } from "../contratos/documentos.js";
import { ctFicha } from "../contratos/ficha.js";
import { LINE_COMING, PARTE_FIN, lineEst, parteNext } from "../danos/partes.js";
import { depCalc, depFicha } from "../depositos/gestion.js";
import { motoProfile } from "../motos/hoja-de-vida.js";
import { pypDates } from "../motos/pico-y-placa.js";
import { pgNomina, pgQ } from "../pagos/calculo.js";
import { pgDues } from "../pagos/vista.js";
import { espEstado } from "../reservas/lista-espera.js";
import { taskOcc } from "../tareas/index.js";
import { showDetail } from "../../ui/detail.js";
import { modal } from "../../ui/modal.js";

/* ================= ALERTS ================= */
const cycleKey = () => {
  const n = new Date();
  if (n.getHours() < 12) {
    const y = new Date(n);
    y.setDate(n.getDate() - 1);
    return iso(y);
  }
  return iso(n);
};

async function loadAcks() {
  if (!S.me) return;
  const { data, error } = await pedir("acks", S.me.email);
  if (error) return;
  S.acks = {};
  for (const r of data || []) S.acks[r.data.key + "|" + r.data.cycle] = r;
}

const MODS_ALERTAS =
  "motos pagos prestamos danos cajas caja depositos contratos reservas partes multas cventa control tareas".split(
    " ",
  );

let _alertBusy = false;

async function computeAlerts() {
  if (!S.me || _alertBusy) return;
  _alertBusy = true;
  try {
    const A = [];
    const td = today(),
      yr = new Date().getFullYear();
    const dl = (dt) => diffD(td, dt);
    adelantarMods(MODS_ALERTAS);
    if (lvl("motos") >= 1) {
      const ms = bySede(await load("motos"));
      const cfgImp = S.cfg.impVence || {};
      for (const r of ms) {
        const d = r.data;
        if (d.estado === "Vendida") continue;
        const fueraServ = ["Accidentada", "Dañada"].includes(d.estado);
        for (const [k, lab] of [
          ["soat", "SOAT"],
          ["tecno", T("Técnico-mecánica", "Inspection")],
          ["seguroVence", T("Seguro", "Insurance")],
        ]) {
          if (!d[k]) continue;
          if (fueraServ && k !== "seguroVence") continue;
          const n = dl(d[k]);
          if (n <= 8)
            A.push({
              key: `${k}:${d.placa}:${d[k]}`,
              sev: n <= 2 ? "high" : "med",
              icon: "shield",
              title: `${lab} · ${d.placa}`,
              detail: `${d.marca || ""} ${d.modelo || ""} — ${n < 0 ? T("vencido desde el ", "expired on ") + fd(d[k]) : n === 0 ? T("vence hoy", "expires today") : T("vence el ", "expires on ") + fd(d[k]) + ` (${n} ${T("días", "days")})`}`,
              go: () => motoProfile(r),
              due: d[k],
            });
        }
        const iv =
          d.impVence ||
          (cfgImp[r.sede] ? `${yr}-${cfgImp[r.sede].slice(5)}` : "");
        if (
          !fueraServ &&
          num(d.impAnio) !== yr &&
          iv &&
          String(iv).startsWith(String(yr))
        ) {
          const n = dl(iv);
          if (n <= 8)
            A.push({
              key: `imp:${d.placa}:${yr}`,
              sev: n <= 2 ? "high" : "med",
              icon: "cash",
              title: `${T("Impuesto vehicular", "Vehicle tax")} ${yr} · ${d.placa}`,
              detail: `${T("Fecha límite", "Deadline")} ${fd(iv)} ${n < 0 ? "(" + T("vencido", "overdue") + ")" : `(${n} ${T("días", "days")})`}`,
              go: () => motoProfile(r),
              due: iv,
            });
        }
      }
    }
    if (lvl("pagos") >= 1) {
      const ps = await load("pagos");
      const ym = curYM();
      for (const r of ps) {
        const d = r.data;
        if (d.activo === "No" || !num(d.dia)) continue;
        for (const z of pgDues(d, ym)) {
          if (d.paid && d.paid[z.k]) continue;
          if (r.created_at && z.due < String(r.created_at).slice(0, 10))
            continue;
          const due = z.due;
          const n = dl(due);
          const av = pgNomina(d) ? 0 : num(d.avisar) || 3;
          if (n <= av)
            A.push({
              key: `pago:${r.id}:${z.k}`,
              sev: n <= 1 ? "high" : "med",
              icon: "repeat",
              title: `${pgQ(d) ? T("Pago quincenal", "Bi-weekly payment") : T("Pago mensual", "Monthly payment")} · ${d.empresa}`,
              detail: `${pgQ(d) ? z.lbl + " · " : ""}${d.detalle || tr(d.concepto)} — ${money(z.valor)}${d.referencia ? " · Ref. " + d.referencia : ""} · ${n < 0 ? T("vencido el ", "overdue since ") + fd(due) : n === 0 ? T("se paga HOY", "pay TODAY") : T("vence el ", "due ") + fd(due)}${z.dueOrig ? ` (${T("se adelanta porque el", "moved because")} ${fd(z.dueOrig)} ${pd(z.dueOrig).getDay() === 0 ? T("es domingo", "is Sunday") : T("es festivo", "is a holiday")})` : ""}`,
              go: () => {
                location.hash = "#pagos";
              },
              due,
            });
        }
      }
    }
    for (const [mod, totF, lab] of [
      [
        "danos",
        (d) => (d.estadoManual ? 0 : danoTotal(d)),
        T("Cobro de daño", "Damage installment"),
      ],
      [
        "prestamos",
        (d) => num(d.total),
        T("Cuota de préstamo", "Loan installment"),
      ],
    ]) {
      if (lvl(mod) < 1) continue;
      const rs = bySede(await load(mod));
      for (const r of rs) {
        const n = nextDue(r.data, totF(r.data));
        if (!n || !n.fecha) continue;
        const k = dl(n.fecha);
        if (k <= 3)
          A.push({
            key: `${mod}:${r.id}:${n.n}`,
            sev: k < 0 ? "high" : "med",
            icon: "hand",
            title: `${lab} · ${r.data.responsable}`,
            detail: `${T("Cuota", "Installment")} ${n.n} ${money(n.valor)} — ${k < 0 ? T("vencida desde el ", "overdue since ") + fd(n.fecha) : T("vence el ", "due ") + fd(n.fecha)} · ${T("Saldo", "Balance")} ${money(n.saldo)}`,
            go: () => showDetail(mod, r),
            due: n.fecha,
          });
      }
    }
    if (lvl("caja") >= 1) {
      const cs = await load("cajas");
      await load("caja");
      for (const c of cs) {
        const d = c.data;
        if (d.activa === "No" || !num(d.capital)) continue;
        if (S.sede !== "ALL" && c.sede !== S.sede) continue;
        const s = cajaSaldo(c.id);
        const pct = (s / num(d.capital)) * 100;
        if (pct <= num(d.umbral || 20))
          A.push({
            key: `caja:${c.id}:${td.slice(0, 7)}:${Math.max(0, Math.floor(pct / 10))}`,
            sev: s <= 0 ? "high" : "med",
            icon: "cash",
            title: `${T("Caja menor baja", "Low petty cash")} · ${d.nombre}`,
            detail: `${T("Saldo", "Balance")} ${money(s)} ${T("de", "of")} ${money(d.capital)} (${Math.round(pct)}%) — ${T("conviene reponerla", "time to replenish")}`,
            go: () => {
              S.params.cj = Object.assign(S.params.cj || { month: curYM() }, {
                sel: c.id,
              });
              if (location.hash === "#caja") render();
              else location.hash = "#caja";
            },
            due: td,
          });
      }
    }
    if (lvl("depositos") >= 1) {
      const ds = bySede(await load("depositos"));
      for (const r of ds) {
        const c = depCalc(r.data);
        for (const p of c.prog)
          if (p.fecha <= td)
            A.push({
              key: `depd:${r.id}:${p.id}:${p.fecha}`,
              sev: p.fecha < td ? "high" : "med",
              icon: "money",
              title: `${p.fecha < td ? T("Devolución de depósito vencida", "Overdue deposit refund") : T("Devolver depósito hoy", "Refund deposit today")} · ${r.data.cliente}`,
              detail: `${money(p.valor)} ${T("programado para el", "scheduled on")} ${fd(p.fecha)}${r.data.cel ? " · " + r.data.cel : ""}${r.data.placa ? " · " + r.data.placa : ""}`,
              go: () => {
                location.hash = "#depositos";
                setTimeout(() => depFicha(r.id), 400);
              },
              due: p.fecha,
            });
      }
    }
    if (lvl("contratos") >= 1) {
      const cs = bySede(await load("contratos"));
      for (const r of cs) {
        const e = ctEst(r);
        if (e.k === "Abierto" && r.data.fRetorno === td)
          A.push({
            key: `cth:${r.id}:${td}`,
            sev: "low",
            icon: "clock",
            title: `${T("Regresa hoy", "Due today")} · ${r.data.numero} · ${r.data.placa}`,
            detail: `${r.data.cliente} — ${r.data.hRetorno || ""}${r.data.cel ? " · " + T("envíale un recordatorio por WhatsApp desde el contrato", "send a WhatsApp reminder") : ""}`,
            go: () => {
              location.hash = "#contratos";
              setTimeout(() => ctFicha(r.id), 400);
            },
            due: td,
          });
        if (e.k === "Vencido")
          A.push({
            key: `ctv:${r.id}:${td}`,
            sev: "high",
            icon: "alert",
            title: `${T("Contrato atrasado", "Overdue contract")} · ${r.data.numero} · ${r.data.placa}`,
            detail: `${r.data.cliente}${r.data.cel ? " · " + r.data.cel : ""} — ${T("debía regresar el", "was due")} ${fd(r.data.fRetorno)} ${r.data.hRetorno || ""}`,
            go: () => {
              location.hash = "#contratos";
              setTimeout(() => ctFicha(r.id), 400);
            },
            due: r.data.fRetorno,
          });
      }
    }
    if (lvl("reservas") >= 1) {
      const rs = bySede(await load("reservas"));
      const tm = addD(td, 1);
      if (S.motos && S.motos.length)
        for (const r of rs.filter((x) => x.data.estado === "Lista de espera")) {
          const es = espEstado(r);
          const d = r.data;
          if (es.k === "disp")
            A.push({
              key: `esp:${r.id}:${es.libres.map((m) => m.placa).join(",")}`,
              sev: "high",
              icon: "bell",
              title: `${T("Lista de espera: moto disponible", "Waitlist: bike available")} · ${d.cliente}`,
              detail: `${fd(d.fRec)} → ${fd(d.fDev)} — ${T("libre", "free")}: ${es.libres
                .slice(0, 3)
                .map((m) => m.placa)
                .join(", ")}${d.cel ? " · " + d.cel : ""}`,
              go: () => {
                S.params.res = Object.assign(S.params.res || {}, {
                  mode: "wait",
                });
                location.hash = "#reservas";
                render();
              },
              due: d.fRec,
            });
          else if (es.k === "venc")
            A.push({
              key: `espv:${r.id}`,
              sev: "low",
              icon: "clock",
              title: `${T("Lista de espera vencida", "Expired waitlist")} · ${d.cliente}`,
              detail: `${T("Su fecha de recogida", "Pickup date")} (${fd(d.fRec)}) ${T("ya pasó: ciérrala o reprográmala", "has passed: close or reschedule")}`,
              go: () => {
                S.params.res = Object.assign(S.params.res || {}, {
                  mode: "wait",
                });
                location.hash = "#reservas";
                render();
              },
              due: d.fRec,
            });
        }
      for (const r of rs) {
        const d = r.data;
        if (d.estado !== "Confirmada") continue;
        if (d.fRec === td || d.fRec === tm) {
          const p = pypDates(d.placa, d.fRec, d.fRec, r.sede);
          if (p.length)
            A.push({
              key: `pyp:${r.id}`,
              sev: "med",
              icon: "alert",
              title: `${T("Pico y placa en reserva", "Plate restriction on booking")} · ${d.placa}`,
              detail: `${d.cliente} — ${T("recoge el", "pickup")} ${fd(d.fRec)} ${d.hRec || ""}`,
              go: () => showDetail("reservas", r),
              due: d.fRec,
            });
        }
      }
    }
    if (lvl("danos") >= 1) {
      const ps = bySede(await load("partes"));
      for (const r of ps) {
        const d = r.data;
        const nx = parteNext(d);
        if (PARTE_FIN.includes(d.estado) || !nx) continue;
        const k = diffD(td, nx);
        if (k < 0)
          A.push({
            key: `parte:${r.id}:${nx}`,
            sev: "med",
            icon: "box",
            title: `${T("Partes con entrega vencida", "Overdue part delivery")} · ${d.nOrden || d.placa || ""}`,
            detail: `${(d.lineas || [])
              .filter(
                (l) =>
                  LINE_COMING.includes(lineEst(l, d)) &&
                  l.fEstimada &&
                  l.fEstimada < td,
              )
              .map((x) => x.parte)
              .slice(0, 4)
              .join(
                ", ",
              )} — ${d.nOrden || d.proveedor || ""} · ${T("esperada el", "expected")} ${fd(nx)}`,
            go: () => {
              S.params.dtab = { t: "p" };
              location.hash = "#danos";
              render();
            },
            due: nx,
          });
      }
    }
    if (lvl("multas") >= 1) {
      const ms = bySede(await load("multas"));
      for (const r of ms) {
        const d = r.data;
        if (d.acuerdo === "Sí" && d.clientePago !== "Sí" && d.bajada !== "Sí") {
          const nx = nextDue(d, num(d.valorCobro || d.valorReal));
          if (nx && nx.fecha <= td) {
            A.push({
              key: `mulq:${r.id}:${nx.fecha}`,
              sev: "med",
              icon: "ticket",
              title: `${T("Cuota de fotomulta por cobrar", "Fine installment due")} · ${d.placa}`,
              detail: `${d.cliente || ""}${d.cel ? " · " + d.cel : ""} — ${T("cuota", "installment")} ${nx.n} · ${money(nx.valor)}`,
              go: () => {
                location.hash = "#multas";
                setTimeout(() => showDetail("multas", r), 400);
              },
              due: nx.fecha,
            });
            continue;
          }
        }
        if (
          d.proxContacto &&
          d.proxContacto <= td &&
          d.clientePago !== "Sí" &&
          d.bajada !== "Sí"
        )
          A.push({
            key: `mul:${r.id}:${d.proxContacto}`,
            sev: "med",
            icon: "ticket",
            title: `${T("Seguimiento de fotomulta", "Fine follow-up")} · ${d.placa}`,
            detail: `${d.cliente || ""}${d.cel ? " · " + d.cel : ""} — ${d.numero || ""} · ${money(d.valorReal)}`,
            go: () => {
              location.hash = "#multas";
              setTimeout(() => showDetail("multas", r), 400);
            },
            due: d.proxContacto,
          });
      }
    }
    if (lvl("compraventa") >= 1) {
      const cv = bySede(await load("cventa"));
      for (const r of cv) {
        if (["Vendida", "Retirada"].includes(r.data.estado)) {
          const vt = r.data.venta;
          if (
            vt &&
            (vt.traspaso || "Pendiente") !== "Realizado" &&
            vt.fecha &&
            diffD(vt.fecha, td) > 15
          )
            A.push({
              key: `cvtr:${r.id}`,
              sev: "med",
              icon: "tag",
              title: `${T("Traspaso pendiente", "Transfer pending")} · ${r.data.placa}`,
              detail: `${vt.comprador} — ${T("vendida el", "sold on")} ${fd(vt.fecha)}`,
              go: () => {
                location.hash = "#compraventa";
                setTimeout(() => cvFicha(r.id), 400);
              },
              due: vt.fecha,
            });
          continue;
        }
        (r.data.interesados || []).forEach((l, i) => {
          if (
            l.prox &&
            l.prox <= td &&
            !["Comprador", "Descartado"].includes(l.estado)
          )
            A.push({
              key: `cvl:${r.id}:${i}:${l.prox}`,
              sev: "med",
              icon: "users",
              title: `${T("Seguimiento a interesado", "Lead follow-up")} · ${r.data.placa}`,
              detail: `${l.nombre}${l.tel ? " · " + l.tel : ""} — ${tr(l.estado)}${l.oferta ? " · " + T("oferta", "offer") + " " + money(l.oferta) : ""}`,
              go: () => {
                location.hash = "#compraventa";
                setTimeout(() => cvFicha(r.id), 400);
              },
              due: l.prox,
            });
        });
      }
    }
    if (lvl("control") >= 1) {
      const cs = bySede(await load("control"));
      for (const r of cs) {
        const d = r.data;
        if (d.estado === "Culminada") continue;
        if (d.fEstRetorno && dl(d.fEstRetorno) < 0)
          A.push({
            key: `ctrl:${r.id}:${d.fEstRetorno}`,
            sev: "med",
            icon: "wrench",
            title: `${T("Retorno vencido", "Overdue return")} · ${d.placa}`,
            detail: `${d.taller || ""} — ${T("esperada el", "expected")} ${fd(d.fEstRetorno)}`,
            go: () => showDetail("control", r),
            due: d.fEstRetorno,
          });
      }
    }
    if (lvl("tareas") >= 1) {
      const ts = await load("tareas");
      for (const r of ts) {
        for (const oc of taskOcc(r, td, td)) {
          if (
            !oc.done &&
            (!r.data.assignee ||
              r.data.assignee === S.me.email ||
              r.created_by === S.me.email)
          )
            A.push({
              key: `task:${r.id}:${td}`,
              sev: "low",
              icon: "check",
              title: `${T("Hoy", "Today")}: ${r.data.titulo}`,
              detail: `${r.data.hora || ""} ${tr(r.data.tipo || "Tarea")}`,
              go: () => {
                location.hash = "#tareas";
              },
              due: td,
            });
        }
      }
    }
    const ord = { high: 0, med: 1, low: 2 };
    A.sort(
      (a, b) =>
        ord[a.sev] - ord[b.sev] || String(a.due).localeCompare(String(b.due)),
    );
    S.alerts = A;
    const cyc = cycleKey();
    const pend = A.filter((a) => a.sev !== "low" && !S.acks[a.key + "|" + cyc]);
    const n = $("#bellN");
    n.textContent = pend.length;
    n.classList.toggle("hide", !pend.length);
    const navA = $('#nav a[data-r="alertas"] .cnt');
    if (navA) {
      navA.textContent = pend.length;
      navA.classList.toggle("hide", !pend.length);
    }
    maybeNoonPopup(pend);
  } catch (e) {
    /* Corre cada minuto en segundo plano: un dato dañado no debe llenar la pantalla de avisos */
    console.warn(e);
  } finally {
    _alertBusy = false;
  }
}

function maybeNoonPopup(pend) {
  if (
    !pend.length ||
    document.querySelector("[data-noon]") ||
    document.querySelector(".ov,.drawer")
  )
    return;
  const shownKey = "csf_noon_" + S.me.email + "_" + cycleKey();
  if (SS.getItem(shownKey)) return;
  SS.setItem(shownKey, 1);
  showAlertsModal(true);
  try {
    if ("Notification" in window && Notification.permission === "granted")
      new Notification("CSF · " + T("Alertas pendientes", "Pending alerts"), {
        body: pend
          .slice(0, 3)
          .map((a) => a.title)
          .join("\n"),
      });
  } catch (e) {}
}

async function ackAlert(keys) {
  const cyc = cycleKey();
  const rows = keys
    .filter((k) => !S.acks[k + "|" + cyc])
    .map((k) => ({
      module: "ack",
      data: { key: k, cycle: cyc, at: new Date().toISOString() },
    }));
  if (!rows.length) return;
  const { data, error } = await SB.from("records").insert(rows).select();
  if (error) return toast(errMsg(error), 1);
  for (const r of data) S.acks[r.data.key + "|" + r.data.cycle] = r;
  computeAlerts();
}

function alertsHtml(list, withAck) {
  const cyc = cycleKey();
  return list
    .map((a) => {
      const acked = !!S.acks[a.key + "|" + cyc];
      return `<div class="alert-row ${a.sev}" style="${acked ? "opacity:.55" : ""}"><div class="ic">${ic(a.icon)}</div><div style="min-width:0"><div class="t">${esc(a.title)}</div><div class="d">${esc(a.detail)}</div></div><div class="acts"><button class="btn sm" data-go="${esc(a.key)}">${T("Ver", "View")}</button>${withAck && a.sev !== "low" ? (acked ? `<span class="pill green">${T("Revisada", "Reviewed")}</span>` : `<button class="btn sm dark" data-ack="${esc(a.key)}">${T("Confirmar recibido", "Acknowledge")}</button>`) : ""}</div></div>`;
    })
    .join("");
}

function showAlertsModal(noon) {
  const cyc = cycleKey();
  const pend = S.alerts.filter(
    (a) => a.sev !== "low" && !S.acks[a.key + "|" + cyc],
  );
  if (!pend.length && noon) return;
  const body = document.createElement("div");
  const draw = () => {
    const p = S.alerts.filter(
      (a) => a.sev !== "low" && !S.acks[a.key + "|" + cyc],
    );
    body.innerHTML = `<p class="muted" style="margin:0 0 12px">${T("Estas alertas aparecen todos los días a las 12:00 m. hasta que confirmes que las recibiste.", "These alerts show every day at 12:00 pm until you acknowledge them.")}</p><div class="card">${p.length ? alertsHtml(p, true) : `<div class="empty">${T("Todo revisado por hoy.", "All reviewed for today.")}</div>`}</div>`;
  };
  draw();
  const m = modal(`${T("Alertas del día", "Today’s alerts")}`, body, {
    foot: `<button class="btn" data-x>${T("Cerrar", "Close")}</button><button class="btn pri" data-all>${T("Confirmar todas", "Acknowledge all")}</button>`,
  });
  m.dataset.noon = 1;
  body.onclick = async (e) => {
    const a = e.target.closest("[data-ack]");
    if (a) {
      await ackAlert([a.dataset.ack]);
      draw();
      return;
    }
    const g = e.target.closest("[data-go]");
    if (g) {
      const al = S.alerts.find((x) => x.key === g.dataset.go);
      m.remove();
      al && al.go();
    }
  };
  $("[data-all]", m).onclick = unaVez(async () => {
    await ackAlert(S.alerts.filter((a) => a.sev !== "low").map((a) => a.key));
    m.remove();
    toast(T("Alertas confirmadas", "Alerts acknowledged"));
  });
}

function viewAlertas(el) {
  const A = S.alerts;
  el.innerHTML = `<div class="page-h"><div><p>${T("SOAT, técnico-mecánica, seguro e impuesto (8 días antes), pagos mensuales, cuotas de daños y préstamos, pico y placa en reservas y retornos de taller vencidos.", "SOAT, inspection, insurance and tax (8 days ahead), monthly payments, damage and loan installments, plate restrictions on bookings and overdue shop returns.")}</p></div><div style="display:flex;gap:8px;flex-wrap:wrap">${"Notification" in window && Notification.permission !== "granted" ? `<button class="btn" data-np>${ic("bolt", 16)} ${T("Activar notificaciones", "Enable notifications")}</button>` : ""}<button class="btn pri" data-all>${T("Confirmar todas", "Acknowledge all")}</button></div></div>
  <div class="card">${A.length ? alertsHtml(A, true) : `<div class="empty"><h3>${T("Sin alertas", "No alerts")}</h3>${T("Todo al día.", "All up to date.")}</div>`}</div>`;
  el.onclick = async (e) => {
    const a = e.target.closest("[data-ack]");
    if (a) {
      await ackAlert([a.dataset.ack]);
      viewAlertas(el);
      return;
    }
    const g = e.target.closest("[data-go]");
    if (g) {
      const al = A.find((x) => x.key === g.dataset.go);
      al && al.go();
      return;
    }
    if (e.target.closest("[data-all]")) {
      await ackAlert(A.filter((a) => a.sev !== "low").map((a) => a.key));
      viewAlertas(el);
    }
    if (e.target.closest("[data-np]")) {
      await Notification.requestPermission();
      viewAlertas(el);
    }
  };
}

export {
  cycleKey,
  loadAcks,
  _alertBusy,
  computeAlerts,
  maybeNoonPopup,
  ackAlert,
  alertsHtml,
  showAlertsModal,
  viewAlertas,
};
