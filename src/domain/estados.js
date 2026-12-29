import { load, loadMotos, saveRec } from "../core/data.js";
import { T } from "../core/i18n.js";
import { lvl } from "../core/permissions.js";
import { diffD, fd, money, num, plateN, today } from "../core/utils.js";
import { TOL, dueBadge, nextDue, schedule, sumL } from "./pagos.js";

const CTRL_COL = {
  "Pendiente por enviar": "red",
  "Cita programada": "blue",
  "En taller": "amber",
  "Lista para recoger": "green",
  Culminada: "",
};

const MULTA_COL = {
  Registrada: "red",
  Contactado: "amber",
  "Pagada por cliente": "blue",
  Reportada: "blue",
  Cerrada: "green",
};

function multaStage(d) {
  if (d.clientePago === "Sí" && d.reportada === "Sí" && d.bajada === "Sí")
    return "Cerrada";
  if (d.reportada === "Sí") return "Reportada";
  if (d.clientePago === "Sí") return "Pagada por cliente";
  if ((d.respuesta && d.respuesta !== "Sin contactar") || d.fContacto)
    return "Contactado";
  return "Registrada";
}

const DANO_COL = {
  Activo: "amber",
  Pagado: "green",
  "En mora": "red",
  "Cobro jurídico": "red",
  Condonado: "blue",
  "Incobrable / castigado": "",
  Cancelado: "",
};

function danoTotal(d) {
  return Math.max(
    0,
    sumL(d.items) -
      num(d.descuento) -
      num(d.depositoAplicado) -
      num(d.seguroCubre),
  );
}

function danoEstado(d) {
  if (d.estadoManual) return d.estadoManual;
  const tot = danoTotal(d),
    p = sumL(d.pagos);
  if (tot > 0 && p >= tot - TOL) return "Pagado";
  const n = nextDue(d, tot);
  if (n && n.fecha && diffD(today(), n.fecha) < 0) return "En mora";
  return "Activo";
}

function planHtml(el, d, total) {
  const paid = sumL(d.pagos),
    saldo = total - paid,
    sch = schedule(d);
  let acc = 0;
  const ini = num(d.cuotaInicial);
  const paidC = Math.max(0, paid - ini);
  let h = `<div class="sec"><h3>${T("Estado de cuenta", "Account status")}</h3><div class="grid g3"><div class="card kpi"><div class="l">${T("Total", "Total")}</div><div class="v">${money(total)}</div></div><div class="card kpi"><div class="l">${T("Pagado", "Paid")}</div><div class="v">${money(paid)}</div></div><div class="card kpi ${saldo > 0 ? "hot" : ""}"><div class="l">${T("Saldo", "Balance")}</div><div class="v">${money(saldo)}</div></div></div>${ini ? `<p class="small muted" style="margin:8px 0 0">${T("Incluye cuota inicial de", "Includes initial payment of")} ${money(ini)}</p>` : ""}<div class="bar ${saldo <= TOL ? "ok" : ""}" style="margin-top:10px"><i style="width:${total ? Math.min(100, (paid / total) * 100) : 0}%"></i></div></div>`;
  if (sch.length) {
    h += `<div class="sec"><h3>${T("Plan de cuotas", "Installment plan")}</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>${T("Fecha", "Date")}</th><th class="num">${T("Valor", "Amount")}</th><th>${T("Estado", "Status")}</th></tr></thead><tbody>`;
    for (const c of sch) {
      acc += c.valor;
      const st =
        acc <= paidC + 0.5 || saldo <= TOL
          ? `<span class="pill green">${T("Pagada", "Paid")}</span>`
          : acc - c.valor < paidC
            ? `<span class="pill blue">${T("Abono parcial", "Partial")}</span>`
            : dueBadge(c.fecha);
      h += `<tr style="cursor:default"><td>${c.n}</td><td>${fd(c.fecha)}</td><td class="num">${money(c.valor)}</td><td>${st}</td></tr>`;
    }
    h += "</tbody></table></div></div>";
  }
  el.innerHTML = h;
}

async function setMotoEstado(placa, estado) {
  if (lvl("motos") < 2) return;
  const all = await load("motos");
  const r = all.find((x) => x.data.placa === plateN(placa));
  if (!r || r.data.estado === estado) return;
  try {
    await saveRec(
      "motos",
      r,
      Object.assign({}, r.data, { estado }),
      r.sede,
      r.ref,
    );
    await loadMotos(true);
  } catch (e) {}
}

export {
  CTRL_COL,
  MULTA_COL,
  multaStage,
  DANO_COL,
  danoTotal,
  danoEstado,
  planHtml,
  setMotoEstado,
};
