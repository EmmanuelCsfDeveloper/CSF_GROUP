import { render } from "../../app/shell.js";
import { pedir } from "../../core/consultas.js";
import { adelantarMods, bySede, load } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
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
  fd,
  money,
  num,
  pd,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { danoTotal } from "../../domain/estados.js";
import { nextDue } from "../../domain/pagos.js";
import { agrupar } from "./agrupar.js";
import {
  alDia,
  cycleKey,
  filas,
  franja,
  grupoResumido,
  hastaCuando,
  recibida,
} from "./piezas.js";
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
async function loadAcks() {
  if (!S.me) return;
  const { data, error } = await pedir("acks", S.me.email);
  if (error) return;
  S.acks = {};
  for (const r of data || []) S.acks[r.data.key + "|" + r.data.cycle] = r;
}

/* Las que esperan un "recibida"; las informativas (sev low) no lo piden. */
const porConfirmar = () =>
  S.alerts.filter((a) => a.sev !== "low" && !recibida(a));

const MODS_ALERTAS =
  "motos pagos prestamos danos cajas caja depositos contratos reservas partes multas cventa control tareas".split(
    " ",
  );

let _trabajo = null;
let _otraVez = false;

/* La promesa termina cuando S.alerts está al día. Si algo cambia a mitad del cálculo (otra sede,
   un registro nuevo), se repite antes de terminar. */
function computeAlerts() {
  if (!S.me) return Promise.resolve();
  if (_trabajo) {
    _otraVez = true;
    return _trabajo;
  }
  _trabajo = (async () => {
    do {
      _otraVez = false;
      await calcular();
    } while (_otraVez);
  })().finally(() => {
    _trabajo = null;
  });
  return _trabajo;
}

/* Lo que no se pudo revisar: sin esto, un módulo que no cargó parecería "todo al día". */
const alertasIncompletas = () =>
  S.alertsErr || MODS_ALERTAS.some((m) => S.loadErr[m]);

async function calcular() {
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
              tipo: lab,
              placa: d.placa,
              nota: [d.marca, d.modelo].filter(Boolean).join(" "),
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
              tipo: T("Impuesto vehicular", "Vehicle tax"),
              placa: d.placa,
              nota: [d.marca, d.modelo, yr].filter(Boolean).join(" "),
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
              tipo: pgQ(d)
                ? T("Pago quincenal", "Bi-weekly payment")
                : T("Pago mensual", "Monthly payment"),
              quien: d.empresa,
              nota: `${pgQ(d) ? z.lbl + " · " : ""}${d.detalle || tr(d.concepto)}${d.referencia ? " · Ref. " + d.referencia : ""}${z.dueOrig ? ` · ${T("se adelanta porque el", "moved because")} ${fd(z.dueOrig)} ${pd(z.dueOrig).getDay() === 0 ? T("es domingo", "is Sunday") : T("es festivo", "is a holiday")}` : ""}`,
              valor: num(z.valor),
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
            tipo: lab,
            quien: r.data.responsable,
            nota: `${T("Cuota", "Installment")} ${n.n} · ${T("saldo", "balance")} ${money(n.saldo)}`,
            valor: num(n.valor),
            tel: r.data.cel,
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
            tipo: T("Caja menor baja", "Low petty cash"),
            quien: d.nombre,
            nota: `${T("Queda el", "Remaining")} ${Math.round(pct)} % ${T("de", "of")} ${money(d.capital)} · ${T("conviene reponerla", "time to replenish")}`,
            valor: s,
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
              tipo: T("Devolución de depósito", "Deposit refund"),
              quien: r.data.cliente,
              placa: r.data.placa,
              valor: num(p.valor),
              tel: r.data.cel,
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
            tipo: T("Regresa hoy", "Due today"),
            quien: r.data.cliente,
            placa: r.data.placa,
            nota: [r.data.numero, r.data.hRetorno].filter(Boolean).join(" · "),
            tel: r.data.cel,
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
            tipo: T("Contrato atrasado", "Overdue contract"),
            quien: r.data.cliente,
            placa: r.data.placa,
            nota: [r.data.numero, r.data.hRetorno].filter(Boolean).join(" · "),
            tel: r.data.cel,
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
              tipo: T(
                "Lista de espera: moto disponible",
                "Waitlist: bike available",
              ),
              quien: d.cliente,
              nota: `${fd(d.fRec)} → ${fd(d.fDev)} · ${T("libre", "free")}: ${es.libres
                .slice(0, 3)
                .map((m) => m.placa)
                .join(", ")}`,
              tel: d.cel,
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
              tipo: T("Lista de espera vencida", "Expired waitlist"),
              quien: d.cliente,
              nota: T(
                "Su fecha de recogida ya pasó: ciérrala o reprográmala",
                "Pickup date has passed: close or reschedule",
              ),
              tel: d.cel,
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
              tipo: T(
                "Pico y placa en reserva",
                "Plate restriction on booking",
              ),
              quien: d.cliente,
              placa: d.placa,
              nota: `${T("Recoge", "Pickup")} ${d.hRec || ""}`,
              tel: d.cel,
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
            tipo: T("Partes con entrega vencida", "Overdue part delivery"),
            quien: d.nOrden || d.proveedor,
            placa: d.placa,
            nota: (d.lineas || [])
              .filter(
                (l) =>
                  LINE_COMING.includes(lineEst(l, d)) &&
                  l.fEstimada &&
                  l.fEstimada < td,
              )
              .map((x) => x.parte)
              .slice(0, 4)
              .join(", "),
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
              tipo: T("Cuota de fotomulta por cobrar", "Fine installment due"),
              quien: d.cliente,
              placa: d.placa,
              nota: `${T("Cuota", "Installment")} ${nx.n}`,
              valor: num(nx.valor),
              tel: d.cel,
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
            tipo: T("Seguimiento de fotomulta", "Fine follow-up"),
            quien: d.cliente,
            placa: d.placa,
            nota: d.numero,
            valor: num(d.valorReal),
            tel: d.cel,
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
              tipo: T("Traspaso pendiente", "Transfer pending"),
              quien: vt.comprador,
              placa: r.data.placa,
              nota: `${T("Vendida el", "Sold on")} ${fd(vt.fecha)}`,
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
              tipo: T("Seguimiento a interesado", "Lead follow-up"),
              quien: l.nombre,
              placa: r.data.placa,
              nota: `${tr(l.estado)}${l.oferta ? ` · ${T("oferta", "offer")} ${money(l.oferta)}` : ""}`,
              tel: l.tel,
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
            tipo: T("Retorno de taller vencido", "Overdue shop return"),
            placa: d.placa,
            nota: d.taller,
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
              tipo: T("Tareas de hoy", "Today's tasks"),
              quien: r.data.titulo,
              nota: [r.data.hora, tr(r.data.tipo || "Tarea")]
                .filter(Boolean)
                .join(" · "),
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
    for (const a of A)
      a.title = [a.tipo, a.quien || a.placa].filter(Boolean).join(" · ");
    S.alerts = A;
    S.alertsErr = false;
    const pend = porConfirmar();
    const n = $("#bellN");
    n.textContent = pend.length;
    n.classList.toggle("hide", !pend.length);
    const navA = $('#nav a[data-r="alertas"] .cnt');
    if (navA) {
      navA.textContent = pend.length;
      navA.classList.toggle("hide", !pend.length);
    }
    document.dispatchEvent(new Event("csf:alertas"));
    maybeNoonPopup(pend);
  } catch (e) {
    /* Corre cada minuto en segundo plano: un dato dañado no debe llenar la pantalla de avisos */
    console.warn(e);
    S.alertsErr = true;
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
  /* Quien ya está en la pantalla de alertas no necesita la ventana encima */
  if (S.route !== "alertas") showAlertsModal();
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
  if (!rows.length) return true;
  const { data, error } = await SB.from("records").insert(rows).select();
  if (error) {
    toast(errMsg(error), 1);
    return false;
  }
  for (const r of data) S.acks[r.data.key + "|" + r.data.cycle] = r;
  computeAlerts();
  return true;
}

/* ---------- Ventana del mediodía y de la campana ---------- */
function showAlertsModal() {
  const body = document.createElement("div");
  const draw = () => {
    const p = porConfirmar();
    body.innerHTML = p.length
      ? `${franja(p, {})}<p class="small muted" style="margin:8px 0">${T("Confírmalas y no volverán a avisar hasta", "Acknowledge them and they stay quiet until")} ${hastaCuando()}.</p>${
          p.length > 8
            ? agrupar(p, "asunto").map(grupoResumido).join("")
            : filas(p, { tipo: true })
        }`
      : alDia();
  };
  draw();
  const m = modal(T("Alertas del día", "Today’s alerts"), body, {
    foot: `<button class="btn" data-all>${T("Confirmar todas", "Acknowledge all")}</button><button class="btn pri" data-abrir>${T("Abrir alertas", "Open alerts")}</button>`,
  });
  m.dataset.noon = 1;
  const abrir = (filtro) => {
    m.remove();
    S.params.alr = {
      ...S.params.alr,
      ver: "pend",
      b: "",
      c: "",
      t: "",
      q: "",
      ...filtro,
    };
    if (S.route === "alertas") render();
    else location.hash = "#alertas";
  };
  body.onclick = async (e) => {
    const b = (k) => e.target.closest(`[data-${k}]`)?.dataset;
    let x;
    if ((x = b("ack"))) {
      await ackAlert([x.ack]);
      draw();
    } else if ((x = b("ackg"))) {
      await ackAlert(
        porConfirmar()
          .filter((a) => a.tipo === x.ackg)
          .map((a) => a.key),
      );
      draw();
    } else if ((x = b("alt"))) abrir({ t: x.alt });
    else if ((x = b("alb"))) abrir({ b: x.alb });
    else if ((x = b("go"))) {
      const al = S.alerts.find((y) => y.key === x.go);
      m.remove();
      al && al.go();
    }
  };
  $("[data-abrir]", m).onclick = () => abrir({});
  $("[data-all]", m).onclick = unaVez(async () => {
    if (!(await ackAlert(porConfirmar().map((a) => a.key)))) return;
    m.remove();
    toast(T("Alertas confirmadas", "Alerts acknowledged"));
  });
}

export {
  loadAcks,
  alertasIncompletas,
  computeAlerts,
  maybeNoonPopup,
  ackAlert,
  showAlertsModal,
};
