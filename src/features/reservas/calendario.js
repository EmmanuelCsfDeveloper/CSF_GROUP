import { render } from "../../app/shell.js";
import { loadMotos, saveRec } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  $$,
  DOW,
  addD,
  curYM,
  errMsg,
  esc,
  fd,
  fdl,
  iso,
  monthName,
  pd,
  plateH,
  toast,
  today,
} from "../../core/utils.js";
import { pypFor } from "../motos/pico-y-placa.js";
import { resSec } from "./clasificacion-dia.js";
import { pintarDia, primeraPagina } from "./dia.js";
import { RES_BG, resEstLbl } from "./modulo.js";
import { motoKey } from "./selector-motos.js";
import { resKmModal } from "./tarjetas.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { confirmBox } from "../../ui/modal.js";

/* El detalle va debajo del mes: si quedó casi fuera de la pantalla, se acerca */
function mostrarDia(panel) {
  if (panel.getBoundingClientRect().top > window.innerHeight - 260)
    panel.scrollIntoView({
      block: panel.offsetHeight > window.innerHeight * 0.7 ? "start" : "end",
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
}

function calView(el, st, sede, act, motos) {
  const [y, mo] = st.ym.split("-").map(Number);
  const first = new Date(y, mo - 1, 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  /* Solo las semanas del mes: una fila de días ajenos aleja el detalle del día */
  const celdas =
    Math.ceil((((first.getDay() + 6) % 7) + new Date(y, mo, 0).getDate()) / 7) *
    7;
  let h = `<div class="re-top"><button type="button" class="btn sm" data-ym="-1" aria-label="${T("Mes anterior", "Previous month")}">‹</button><h3>${monthName(st.ym)}</h3><button type="button" class="btn sm" data-ym="1" aria-label="${T("Mes siguiente", "Next month")}">›</button><button type="button" class="btn sm ghost" data-ym="0">${T("Hoy", "Today")}</button></div><div class="cal re-cal">${DOW()
    .map((d) => `<div class="dow">${d}</div>`)
    .join("")}`;
  for (let i = 0; i < celdas; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const ds = iso(d);
    const secs = act.map((r) => resSec(r, ds));
    const on = secs.filter((x) => x && x !== "fin").length;
    const pk = secs.filter((x) => x === "sal").length,
      rt = secs.filter((x) => x === "reg").length;
    const txt = [
      fdl(ds),
      `${on} ${on === 1 ? T("reserva activa", "active booking") : T("reservas activas", "active bookings")}`,
      pk && `${pk} ${T("por entregar", "to deliver")}`,
      rt && `${rt} ${T("por regresar", "to return")}`,
    ]
      .filter(Boolean)
      .join(", ");
    h += `<div class="day ${d.getMonth() !== mo - 1 ? "out" : ""} ${ds === today() ? "today" : ""} ${ds === st.day ? "sel" : ""}" data-day="${ds}" title="${txt}"><button type="button" class="dn" aria-label="${txt}" aria-pressed="${ds === st.day}">${d.getDate()}</button>${on ? `<span class="tot"><b>${on}</b> ${on === 1 ? T("activa", "active") : T("activas", "active")}</span>` : ""}${pk || rt ? `<div class="mv">${pk ? `<div class="ev blue">↑ ${pk} <span class="lbl">${pk === 1 ? T("sale", "out") : T("salen", "out")}</span></div>` : ""}${rt ? `<div class="ev green">↓ ${rt} <span class="lbl">${rt === 1 ? T("regresa", "in") : T("regresan", "in")}</span></div>` : ""}</div>` : ""}</div>`;
  }
  el.innerHTML = h + '</div><section class="card re-dia" data-dayp></section>';
  const panel = $("[data-dayp]", el);
  const dayPanel = () => pintarDia(panel, st, sede, act, motos);
  dayPanel();
  const elegir = (ds) => {
    st.day = ds;
    primeraPagina();
    if (!$(`[data-day="${ds}"]`, el)) {
      st.ym = ds.slice(0, 7);
      calView(el, st, sede, act, motos);
      return;
    }
    $$(".day", el).forEach((x) => {
      const on = x.dataset.day === ds;
      x.classList.toggle("sel", on);
      $(".dn", x).setAttribute("aria-pressed", on);
    });
    dayPanel();
  };
  el.onclick = (e) => {
    const y2 = e.target.closest("[data-ym]");
    if (y2) {
      const v = +y2.dataset.ym;
      if (!v) {
        st.ym = curYM();
        st.day = today();
      } else {
        const d = new Date(y, mo - 1 + v, 1);
        st.ym = iso(d).slice(0, 7);
      }
      calView(el, st, sede, act, motos);
      return;
    }
    const dd = e.target.closest("[data-day]");
    if (dd) {
      elegir(dd.dataset.day);
      mostrarDia(panel);
      return;
    }
    const paso = e.target.closest("[data-dd]");
    if (paso) {
      const v = paso.dataset.dd;
      const antes = panel.getBoundingClientRect().top;
      elegir(addD(st.day, +v));
      /* Al pasar de mes el calendario puede cambiar de alto: los botones no se mueven */
      const p = $("[data-dayp]", el);
      const vista = el.closest("#view");
      if (vista) vista.scrollTop += p.getBoundingClientRect().top - antes;
      $(`[data-dd="${v}"]`, p).focus({ preventScroll: true });
      return;
    }
    const tab = e.target.closest("[data-dt]");
    if (tab) {
      st.dt = tab.dataset.dt;
      primeraPagina();
      dayPanel();
      $(`[data-dt="${st.dt}"]`, panel).focus({ preventScroll: true });
      return;
    }
    const np = e.target.closest("[data-np]");
    if (np) {
      openForm("reservas", null, {
        sede,
        preset: {
          placa: np.dataset.np,
          fRec: st.day,
          fDev: addD(st.day, 1),
        },
      });
      return;
    }
    const qb = e.target.closest("[data-qe],[data-qf]");
    if (qb) {
      e.stopPropagation();
      const id = qb.dataset.qe || qb.dataset.qf;
      const r0 = S.cache.reservas.find((x) => x.id === id);
      if (!r0) return;
      const ne = qb.dataset.qe ? "Entregada" : "Finalizada";
      (async () => {
        let kx = null;
        if (ne === "Finalizada") {
          kx = await resKmModal(r0);
          if (!kx) return;
        } else if (
          !(await confirmBox(
            T(
              `¿Confirmar la entrega de la moto <b>${esc(r0.data.placa)}</b> a <b>${esc(r0.data.cliente)}</b>?`,
              `Confirm delivery?`,
            ),
          ))
        )
          return;
        try {
          await saveRec(
            "reservas",
            r0,
            Object.assign(
              {},
              r0.data,
              { estado: ne },
              ne === "Entregada"
                ? {
                    entregadaAt: new Date().toISOString(),
                    entregadaPor: S.me.email,
                  }
                : {
                    recibidaAt: new Date().toISOString(),
                    recibidaPor: S.me.email,
                    kmRetorno: kx.km,
                    kmRetornoPor: S.me.email,
                  },
              kx && kx.nota ? { obsRecibo: kx.nota } : {},
            ),
            r0.sede,
            r0.ref,
          );
          if (kx) loadMotos(true);
          toast(
            ne === "Entregada"
              ? T("Moto entregada al cliente", "Bike delivered")
              : T("Reserva finalizada", "Booking finished"),
          );
          render();
        } catch (err) {
          toast(errMsg(err), 1);
        }
      })();
      return;
    }
    const r = e.target.closest("[data-rid]");
    if (r) {
      showDetail(
        "reservas",
        S.cache.reservas.find((x) => x.id === r.dataset.rid),
      );
      return;
    }
    if (e.target.closest("[data-newd]"))
      openForm("reservas", null, { sede, preset: { fRec: st.day } });
  };
}

function ganttView(el, st, sede, motos, act) {
  const N = window.innerWidth < 700 ? 10 : 21;
  const days = [...Array(N)].map((_, i) => addD(st.gStart, i));
  let h = `<div class="toolbar"><button class="btn sm" data-g="-7">‹ 7</button><input type="date" class="inp" data-gs value="${st.gStart}"><button class="btn sm" data-g="7">7 ›</button><button class="btn sm ghost" data-g="0">${T("Hoy", "Today")}</button><span class="small muted">${T("Toca una celda libre para reservar. Rayado = pico y placa.", "Tap a free cell to book. Hatched = plate restriction.")}</span><div class="sp"></div><span class="small" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">${[
    ["Confirmada", T("Por entregar", "To deliver")],
    ["Entregada", T("Con el cliente", "With customer")],
    ["Finalizada", T("Finalizada", "Finished")],
  ]
    .map(
      ([e, l]) =>
        `<span><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${RES_BG[e]};vertical-align:-2px"></span> ${l}</span>`,
    )
    .join(
      "",
    )}</span></div><div class="gantt"><table><thead><tr><th class="m">${T("Moto", "Bike")}</th>${days
    .map((d) => {
      const x = pd(d);
      return `<th class="${x.getDay() === 0 || x.getDay() === 6 ? "we" : ""}">${DOW()[(x.getDay() + 6) % 7]}<br>${x.getDate()}</th>`;
    })
    .join("")}</tr></thead><tbody>`;
  let gk = null;
  for (const m of motos) {
    const k = motoKey(m);
    if (k !== gk) {
      gk = k;
      const n = motos.filter((x) => motoKey(x) === k).length;
      h += `<tr><td colspan="${N + 1}" style="background:#f3f3f3;font:700 12px var(--fd);letter-spacing:.4px;text-transform:uppercase;padding:5px 10px;text-align:left">${esc(((m.marca || "") + " " + (m.modelo || "")).trim() || T("Sin referencia", "No model"))} <span style="font-weight:500;color:#6b6b6b;text-transform:none">· ${n}</span></td></tr>`;
    }
    h += `<tr><td class="m">${plateH(m.placa)} <span class="small muted">${esc((m.modelo || "").slice(0, 18))}</span></td>`;
    for (const d of days) {
      const rs = act
        .filter(
          (r) =>
            r.data.placa === m.placa && r.data.fRec <= d && r.data.fDev >= d,
        )
        .sort((a, b) =>
          String(a.data.fRec + (a.data.hRec || "")).localeCompare(
            String(b.data.fRec + (b.data.hRec || "")),
          ),
        );
      const r = rs[0];
      const pyp = pypFor(m.placa, d, sede);
      const off = !["Disponible", "En venta"].includes(m.estado);
      const nm = (x) => esc(String(x.data.cliente || "").split(" ")[0]);
      const tt = (x) =>
        `${esc(x.data.cliente)} · ${esc(resEstLbl(x.data.estado))}${x.data.walkin ? " · " + T("alquiler directo", "direct rental") : ""} · ${fd(x.data.fRec)} ${esc(x.data.hRec || "")} – ${fd(x.data.fDev)} ${esc(x.data.hDev || "")}`;
      if (rs.length > 1) {
        const a = rs[0],
          b = rs[rs.length - 1];
        h += `<td class="bk ${pyp ? "pyp" : ""} ${d === today() ? "today" : ""}" style="padding:0;position:relative;overflow:visible" title="${tt(a)}&#10;${tt(b)}"><div style="display:flex;height:100%;min-height:26px"><span data-rid="${a.id}" style="flex:0 0 50%;background:${RES_BG[a.data.estado] || "#2463ce"};border-right:2px solid #fff;cursor:pointer" title="${T("Devuelve", "Returns")}: ${tt(a)}"></span><span data-rid="${b.id}" style="flex:0 0 50%;background:${RES_BG[b.data.estado] || "#2463ce"};cursor:pointer;position:relative" title="${T("Recoge", "Picks up")}: ${tt(b)}">${b.data.fRec === d ? `<b style="position:absolute;left:3px;top:50%;transform:translateY(-50%);color:#fff;font-size:11px;white-space:nowrap;z-index:3;pointer-events:none">${nm(b)}</b>` : ""}</span></div></td>`;
        continue;
      }
      const late = r && r.data.estado === "Confirmada" && r.data.fRec < today();
      if (r)
        h += `<td class="bk ${r.data.fDev === d ? "ret" : ""} ${pyp ? "pyp" : ""} ${d === today() ? "today" : ""}" style="background:${late ? `repeating-linear-gradient(-45deg,${RES_BG[r.data.estado] || "#2463ce"} 0 7px,#8fb0ec 7px 12px)` : RES_BG[r.data.estado] || "#2463ce"};color:#fff" data-rid="${r.id}" title="${late ? T("⚠ Recogida atrasada: no se ha marcado entregada · ", "⚠ Late pickup · ") : ""}${esc(r.data.cliente)} · ${esc(resEstLbl(r.data.estado))}${r.data.walkin ? " · " + T("alquiler directo", "direct rental") : ""} · ${fd(r.data.fRec)}–${fd(r.data.fDev)}">${r.data.fRec === d || d === days[0] ? esc(String(r.data.cliente).split(" ")[0]) : ""}</td>`;
      else
        h += `<td class="${off ? "off" : "c"} ${pyp ? "pyp" : ""} ${d === today() ? "today" : ""}" ${off ? `title="${esc(tr(m.estado))}"` : `data-free="${m.placa}|${d}"`}>${off ? "·" : ""}</td>`;
    }
    h += "</tr>";
  }
  h += "</tbody></table></div>";
  if (!motos.length)
    h += `<div class="card empty">${T("No hay motos registradas en esta sede.", "No bikes registered at this location.")}</div>`;
  el.innerHTML = h;
  el.onclick = (e) => {
    const g = e.target.closest("[data-g]");
    if (g) {
      const v = +g.dataset.g;
      st.gStart = v ? addD(st.gStart, v) : today();
      ganttView(el, st, sede, motos, act);
      return;
    }
    const r = e.target.closest("[data-rid]");
    if (r) {
      showDetail(
        "reservas",
        S.cache.reservas.find((x) => x.id === r.dataset.rid),
      );
      return;
    }
    const f = e.target.closest("[data-free]");
    if (f && lvl("reservas") >= 2) {
      const [p, d] = f.dataset.free.split("|");
      openForm("reservas", null, {
        sede,
        preset: { placa: p, fRec: d, fDev: addD(d, 1) },
      });
    }
  };
  el.onchange = (e) => {
    if (e.target.matches("[data-gs]")) {
      st.gStart = e.target.value || today();
      ganttView(el, st, sede, motos, act);
    }
  };
}

export { calView, ganttView, mostrarDia };
