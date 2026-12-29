import { render } from "../../app/shell.js";
import { loadMotos, saveRec } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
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
import { statusPill } from "../../domain/pagos.js";
import { pypFor } from "../motos/pico-y-placa.js";
import { resSec } from "./clasificacion-dia.js";
import { RES_BG, resEstLbl } from "./modulo.js";
import { resFold } from "./secciones-plegables.js";
import { motoKey } from "./selector-motos.js";
import { resKmModal } from "./tarjetas.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { confirmBox } from "../../ui/modal.js";

function calView(el, st, sede, act, motos) {
  const [y, mo] = st.ym.split("-").map(Number);
  const first = new Date(y, mo - 1, 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  let h = `<div class="grid" style="grid-template-columns:${window.innerWidth < 900 ? "1fr" : "minmax(0,2fr) minmax(280px,1fr)"};align-items:start"><div><div class="toolbar"><button class="btn sm" data-ym="-1">‹</button><h3 style="min-width:170px;text-align:center;text-transform:capitalize">${monthName(st.ym)}</h3><button class="btn sm" data-ym="1">›</button><button class="btn sm ghost" data-ym="0">${T("Hoy", "Today")}</button></div><div class="cal">${DOW()
    .map((d) => `<div class="dow">${d}</div>`)
    .join("")}`;
  for (let i = 0; i < 42; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const ds = iso(d);
    const secs = act.map((r) => resSec(r, ds));
    const on = act.filter((r, i) => secs[i] && secs[i] !== "fin");
    const pk = secs.filter((x) => x === "sal").length,
      rt = secs.filter((x) => x === "reg").length;
    h += `<div class="day ${d.getMonth() !== mo - 1 ? "out" : ""} ${ds === today() ? "today" : ""} ${ds === st.day ? "sel" : ""}" data-day="${ds}"><span class="dn">${d.getDate()}</span>${on.length ? `<div class="ev dark">${on.length} <span class="lbl">${T("reservas", "booked")}</span>${on.some((r) => r.data.estado === "Entregada") ? ` <span class="lbl" style="color:#8ee0b2">· ${on.filter((r) => r.data.estado === "Entregada").length} ${T("con cliente", "out")}</span>` : ""}</div>` : ""}${pk ? `<div class="ev blue">↑ ${pk} <span class="lbl">${T("salen", "out")}</span></div>` : ""}${rt ? `<div class="ev green">↓ ${rt} <span class="lbl">${T("regresan", "in")}</span></div>` : ""}</div>`;
  }
  h += `</div></div><div class="card pad" data-dayp></div></div>`;
  el.innerHTML = h;
  const dayPanel = () => {
    const ds = st.day;
    const by = (k) => act.filter((r) => resSec(r, ds) === k);
    const on = act.filter((r) => {
      const s = resSec(r, ds);
      return s && s !== "fin";
    });
    const busy = new Set(
      on
        .filter((r) => r.data.fDev > ds || r.data.fRec === ds)
        .map((r) => r.data.placa),
    );
    const free = motos.filter(
      (m) =>
        !busy.has(m.placa) && ["Disponible", "En venta"].includes(m.estado),
    );
    const item = (r) =>
      `<div class="kc" data-rid="${r.id}" style="border-left:4px solid ${RES_BG[r.data.estado] || "#2463ce"}"><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${plateH(r.data.placa)}<b>${esc(r.data.cliente)}</b> ${statusPill(resEstLbl(r.data.estado), { [resEstLbl("Confirmada")]: "blue", [resEstLbl("Entregada")]: "green" })}${r.data.walkin ? ` <span class="pill dark" title="${T("Registrado desde Ventas e ingresos", "From Sales & income")}">${T("Sin reserva previa", "No prior booking")}</span>` : ""}${lvl("reservas") >= 2 && r.data.estado === "Confirmada" && r.data.fRec <= today() ? `<button class="btn sm pri" data-qe="${r.id}" style="margin-left:auto;padding:3px 9px">${T("Entregar moto", "Deliver")}</button>` : ""}${lvl("reservas") >= 2 && r.data.estado === "Entregada" && r.data.fDev <= today() ? `<button class="btn sm" data-qf="${r.id}" style="margin-left:auto;padding:3px 9px">${T("Recibir / finalizar", "Receive / finish")}</button>` : ""}</div><div class="small muted">${fd(r.data.fRec)} ${esc(r.data.hRec || "")} → ${fd(r.data.fDev)} ${esc(r.data.hDev || "")} · ${esc(r.data.modelo || "")}</div>${r.data.estado === "Confirmada" && r.data.fRec < today() ? `<div class="small r">⚠ ${T("Entrega atrasada: debía salir el", "Delivery overdue: was due")} ${fd(r.data.fRec)}</div>` : ""}${r.data.estado === "Entregada" && r.data.fDev < today() ? `<div class="small r">⚠ ${T("Devolución atrasada: debía regresar el", "Return overdue: was due")} ${fd(r.data.fDev)}</div>` : ""}${r.data.novedades ? `<div class="small r">⚠ ${esc(r.data.novedades.split("\n")[0])}</div>` : ""}</div>`;
    $("[data-dayp]", el).innerHTML =
      `<h3 style="">${fdl(ds)}</h3><p class="small muted" style="margin:2px 0 12px">${on.length} ${T("reservas activas", "active bookings")} · ${free.length} ${T("motos libres", "bikes free")}</p>
    ${lvl("reservas") >= 2 ? `<button class="btn pri sm" data-newd style="margin-bottom:12px">${ic("plus", 14)} ${T("Reservar este día", "Book this day")}</button>` : ""}
    <div style="display:flex;justify-content:flex-end;gap:10px;margin:-4px 0 4px"><button type="button" class="lk small" data-foldall="1">${T("Expandir todo", "Expand all")}</button><button type="button" class="lk small" data-foldall="0">${T("Contraer todo", "Collapse all")}</button></div>
    ${resFold("sal", T("Por entregar", "To deliver"), "#2463ce", by("sal").length, by("sal").map(item).join("") || `<p class="small muted">—</p>`)}
    ${resFold("cur", T("Con el cliente", "With customer"), "#147645", by("cur").length, by("cur").map(item).join("") || `<p class="small muted">—</p>`)}
    ${resFold("reg", T("Regresan", "Returns"), "#111", by("reg").length, by("reg").map(item).join("") || `<p class="small muted">—</p>`)}${by("fin").length ? resFold("fin", T("Finalizadas", "Finished"), "#888", by("fin").length, by("fin").map(item).join("")) : ""}
    <div class="small b" style="margin:10px 0 6px">${T("Motos disponibles", "Available bikes")}</div><div style="display:flex;flex-wrap:wrap;gap:5px">${free.map((m) => `<span title="${esc(m.marca + " " + m.modelo)}${pypFor(m.placa, ds, sede) ? " · " + T("pico y placa", "restricted") : ""}" style="${pypFor(m.placa, ds, sede) ? "opacity:.45" : ""}">${plateH(m.placa)}</span>`).join("") || `<span class="small muted">—</span>`}</div>`;
  };
  dayPanel();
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
      st.day = dd.dataset.day;
      $$(".day", el).forEach((x) =>
        x.classList.toggle("sel", x.dataset.day === st.day),
      );
      dayPanel();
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

export { calView, ganttView };
