import { render } from "../../app/shell.js";
import { load, saveRec, staffName } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { LOGO } from "../../core/logo.js";
import { S } from "../../core/state.js";
import {
  $,
  errMsg,
  esc,
  fd,
  fmtN,
  mIn,
  money,
  moneyFmt,
  num,
  r2,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { rcPrompt } from "../revcore/datos.js";
import { swAll, swCanCost, swItem, swMov } from "./datos.js";
import { confirmBox, modal } from "../../ui/modal.js";

/* ---------- VENTA ---------- */
async function swVenta(rec) {
  await load("software");
  const st = swMov();
  const d = rec
    ? rec.data
    : {
        kind: "venta",
        fecha: today(),
        lineas: [],
        pago: "Efectivo",
        ivaPct: "",
      };
  const lineH = (l) =>
    `<tr class="svl"><td style="min-width:260px"><div class="cb" data-src="swItems"><input class="cb-in" autocomplete="off" placeholder="${T("Buscar artículo…", "Search item…")}" value="${esc(l.item && swItem(l.item) ? swItem(l.item).data.nombre : "")}"><input type="hidden" data-c="item" value="${esc(l.item || "")}"></div></td><td class="small" data-o="disp"></td><td><input data-l="qty" inputmode="numeric" style="width:70px" value="${esc(l.qty ?? 1)}"></td><td><input data-l="pv" data-money style="width:130px" value="${mIn(l.precio)}"></td><td class="num b" data-o="sub"></td>${swCanCost() ? `<td class="num small" data-o="ut"></td>` : ""}<td><button type="button" class="btn sm ghost" data-del>✕</button></td></tr>`;
  const m = modal(
    T("Nueva venta · CSF Software", "New sale · CSF Software"),
    `<form class="form" onsubmit="return false"><div class="f w1"><label>${T("Fecha", "Date")}</label><input type="date" data-h="fecha" value="${esc(d.fecha)}"></div><div class="f w2"><label>${T("Cliente", "Customer")} *</label><input data-h="cliente" list="swcli" value="${esc(d.cliente || "")}"><datalist id="swcli">${[
      ...new Set(
        swAll()
          .filter((r) => r.data.kind === "venta")
          .map((r) => r.data.cliente)
          .filter(Boolean),
      ),
    ]
      .map((c) => `<option value="${esc(c)}">`)
      .join(
        "",
      )}</datalist></div><div class="f w1"><label>${T("Documento / NIT", "ID / Tax ID")}</label><input data-h="doc" value="${esc(d.doc || "")}"></div><div class="f w1"><label>${T("Celular", "Phone")}</label><input data-h="cel" value="${esc(d.cel || "")}"></div><div class="f w1"><label>${T("Correo", "Email")}</label><input data-h="correo" value="${esc(d.correo || "")}"></div>
   <div class="f w6"><div class="tbl-wrap"><table class="tbl" style="font-size:13px"><thead><tr><th>${T("Artículo", "Item")}</th><th>${T("Disponible", "Avail.")}</th><th>${T("Cant.", "Qty")}</th><th>${T("Precio unit.", "Unit price")}</th><th class="num">${T("Subtotal", "Subtotal")}</th>${swCanCost() ? `<th class="num">${T("Utilidad", "Profit")}</th>` : ""}<th></th></tr></thead><tbody data-lines>${(d.lineas.length ? d.lineas : [{}]).map(lineH).join("")}</tbody></table></div><button type="button" class="btn sm" data-addl style="margin-top:6px">${ic("plus", 14)} ${T("Agregar artículo", "Add item")}</button></div>
   <div class="f w1"><label>${T("Descuento total", "Total discount")}</label><input data-h="descuento" data-money value="${mIn(d.descuento)}"></div><div class="f w1"><label>${T("IVA % (si aplica)", "VAT %")}</label><input data-h="ivaPct" inputmode="decimal" value="${esc(d.ivaPct || "")}"></div><div class="f w1"><label>${T("Envío cobrado", "Shipping charged")}</label><input data-h="envio" data-money value="${mIn(d.envio)}"></div><div class="f w1"><label>${T("Forma de pago", "Payment")}</label><select data-h="pago">${["Efectivo", "Transferencia", "Bold", "Datáfono", "Crédito", "Otro"].map((x) => `<option ${d.pago === x ? "selected" : ""}>${x}</option>`).join("")}</select></div><div class="f w2"><label>${T("Factura / referencia", "Invoice / ref")}</label><input data-h="factura" value="${esc(d.factura || "")}"></div>
   <div class="f w6" data-tot></div><div class="f w6"><label>${T("Nota", "Note")}</label><input data-h="nota" value="${esc(d.nota || "")}"></div></form>`,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("check", 15)} ${T("Registrar venta", "Record sale")}</button>`,
    },
  );
  m.querySelector(".modal").style.maxWidth = "1100px";
  const g = (k) => (($(`[data-h="${k}"]`, m) || {}).value || "").trim();
  const calc = () => {
    const rows = [...m.querySelectorAll(".svl")];
    const L = rows.map((tr) => {
      const it = tr.querySelector('[data-c="item"]').value,
        q = num(tr.querySelector('[data-l="qty"]').value),
        pi = tr.querySelector('[data-l="pv"]');
      const I = swItem(it);
      if (I && !pi.value && num(I.data.precio)) pi.value = mIn(I.data.precio);
      const p = num(pi.value),
        s = st[it] || { stock: 0, cost: 0 };
      tr.querySelector('[data-o="disp"]').innerHTML = it
        ? `<span class="${s.stock < q ? "r b" : ""}">${fmtN(s.stock)}</span>`
        : "";
      tr.querySelector('[data-o="sub"]').textContent = money(q * p);
      const u = tr.querySelector('[data-o="ut"]');
      if (u) u.textContent = it ? money(q * (p - s.cost)) : "";
      return { tr, it, q, p, cost: s.cost, stock: s.stock };
    });
    const sub = r2(L.reduce((x, l) => x + l.q * l.p, 0)),
      desc = num(g("descuento")),
      base = r2(sub - desc),
      iva = r2((base * num(g("ivaPct"))) / 100),
      env = num(g("envio")),
      tot = r2(base + iva + env),
      cost = r2(L.reduce((x, l) => x + l.q * l.cost, 0));
    $("[data-tot]", m).innerHTML =
      `<div class="kc" style="display:flex;gap:18px;flex-wrap:wrap;justify-content:flex-end;font-size:13.5px"><span>${T("Subtotal", "Subtotal")} ${money(sub)}</span>${desc ? `<span>${T("Descuento", "Discount")} −${money(desc)}</span>` : ""}${iva ? `<span>IVA ${money(iva)}</span>` : ""}${env ? `<span>${T("Envío", "Shipping")} ${money(env)}</span>` : ""}<b style="font-size:16px">${T("Total", "Total")} ${money(tot)}</b>${swCanCost() ? `<span>${T("Utilidad", "Profit")} <b style="color:${base - cost >= 0 ? "var(--green)" : "var(--red)"}">${money(base - cost)}</b> (${base ? fmtN(Math.round(((base - cost) / base) * 1000) / 10) : 0}%)</span>` : ""}</div>`;
    return { L, sub, desc, iva, env, tot, cost, base };
  };
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) moneyFmt(e.target, e);
    calc();
  });
  m.addEventListener("change", calc);
  m.addEventListener("click", (e) => {
    if (e.target.closest("[data-addl]")) {
      $("[data-lines]", m).insertAdjacentHTML("beforeend", lineH({}));
      calc();
    }
    const dl = e.target.closest("[data-del]");
    if (dl) {
      dl.closest("tr").remove();
      calc();
    }
  });
  setTimeout(calc, 50);
  $("[data-ok]", m).onclick = unaVez(async () => {
    const c = calc();
    if (!g("cliente"))
      return toast(T("Indica el cliente", "Enter customer"), 1);
    const L = c.L.filter((x) => x.it && x.q > 0);
    if (!L.length)
      return toast(T("Agrega al menos un artículo", "Add an item"), 1);
    const need = {};
    for (const l of L) need[l.it] = (need[l.it] || 0) + l.q;
    for (const [it, q] of Object.entries(need)) {
      const s = st[it] || { stock: 0 };
      if (q > s.stock)
        return toast(
          `${T("No hay existencia suficiente de", "Not enough stock of")} ${swItem(it).data.nombre} (${T("disp.", "avail.")} ${fmtN(s.stock)})`,
          1,
        );
    }
    if (
      L.some((l) => l.p <= 0) &&
      !(await confirmBox(
        T(
          "Hay artículos con precio en cero. ¿Continuar?",
          "Zero price items. Continue?",
        ),
      ))
    )
      return;
    const lineas = L.map((l) => ({
      item: l.it,
      nombre: swItem(l.it).data.nombre,
      qty: l.q,
      precio: l.p,
      costo: r2(l.cost),
      precioLista: num(swItem(l.it).data.precio),
    }));
    const nd = {
      kind: "venta",
      fecha: g("fecha"),
      cliente: g("cliente"),
      doc: g("doc"),
      cel: g("cel"),
      correo: g("correo").toLowerCase(),
      lineas,
      subtotal: c.sub,
      descuento: c.desc,
      ivaPct: num(g("ivaPct")),
      iva: c.iva,
      envio: c.env,
      total: c.tot,
      costo: c.cost,
      utilidad: r2(c.base - c.cost),
      pago: g("pago"),
      factura: g("factura"),
      nota: g("nota"),
      vendedor: S.me.email,
    };
    try {
      const row = await saveRec("software", null, nd, null, nd.factura || null);
      m.remove();
      toast(T("Venta registrada · inventario descontado", "Sale recorded"));
      render();
      if (
        await confirmBox(
          T("¿Imprimir el comprobante de venta?", "Print receipt?"),
        )
      )
        swRecibo(row);
    } catch (err) {
      toast(errMsg(err), 1);
    }
  });
}

function swRecibo(r) {
  const d = r.data;
  const w = window.open("", "_blank");
  if (!w)
    return toast(T("Permite las ventanas emergentes", "Allow pop-ups"), 1);
  w.document
    .write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${T("Comprobante de venta", "Sales receipt")}</title><style>body{font:13px Arial;margin:22px;max-width:620px}.hd{background:#0b0b0b;color:#fff;padding:14px;border-radius:8px;border-bottom:3px solid #c40000;display:flex;justify-content:space-between;align-items:center}table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border-bottom:1px solid #ddd;padding:6px;text-align:left}.n{text-align:right}.t td{font-weight:800}@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><div class="hd"><div><img src="${LOGO}" style="height:26px"><div style="font-weight:800;font-size:16px;margin-top:4px">CSF SOFTWARE</div></div><div style="text-align:right">${T("Comprobante de venta", "Sales receipt")}<br>${fd(d.fecha)}${d.factura ? "<br>" + esc(d.factura) : ""}</div></div>
  <p><b>${esc(d.cliente)}</b>${d.doc ? " · " + esc(d.doc) : ""}${d.cel ? " · " + esc(d.cel) : ""}</p><table><tr><th>${T("Artículo", "Item")}</th><th class="n">${T("Cant.", "Qty")}</th><th class="n">${T("Precio", "Price")}</th><th class="n">${T("Subtotal", "Subtotal")}</th></tr>${(d.lineas || []).map((l) => `<tr><td>${esc(l.nombre)}</td><td class="n">${fmtN(l.qty)}</td><td class="n">${money(l.precio)}</td><td class="n">${money(l.qty * l.precio)}</td></tr>`).join("")}${num(d.descuento) ? `<tr><td colspan="3">${T("Descuento", "Discount")}</td><td class="n">−${money(d.descuento)}</td></tr>` : ""}${num(d.iva) ? `<tr><td colspan="3">IVA ${fmtN(d.ivaPct)}%</td><td class="n">${money(d.iva)}</td></tr>` : ""}${num(d.envio) ? `<tr><td colspan="3">${T("Envío", "Shipping")}</td><td class="n">${money(d.envio)}</td></tr>` : ""}<tr class="t"><td colspan="3">TOTAL</td><td class="n">${money(d.total)}</td></tr></table><p style="font-size:12px;color:#555">${T("Forma de pago", "Payment")}: ${esc(d.pago || "")} · ${T("Atendió", "Served by")}: ${esc(staffName(d.vendedor))}<br>${T("Este comprobante no es una factura electrónica.", "Not an electronic invoice.")}</p><script>setTimeout(()=>print(),500)<\/script></body></html>`);
  w.document.close();
}

async function swAjuste(item) {
  const st = swMov();
  const s = st[item.id] || { stock: 0 };
  const x = await rcPrompt(
    T("Corregir existencia · ", "Adjust stock · ") + item.data.nombre,
    [
      {
        k: "r",
        l: T(
          `Existencia real contada (sistema: ${fmtN(s.stock)})`,
          "Actual count",
        ),
        v: String(s.stock),
      },
      {
        k: "m",
        l: T("Motivo", "Reason"),
        t: "sel",
        o: [
          T("Conteo físico", "Physical count"),
          T("Daño / pérdida", "Damage / loss"),
          T("Muestra / obsequio", "Sample / gift"),
          T("Otro", "Other"),
        ],
        v: T("Conteo físico", "Physical count"),
      },
      { k: "n", l: T("Nota", "Note") },
    ],
    T("Guardar", "Save"),
  );
  if (!x) return;
  const dif = r2(num(x.r) - s.stock);
  if (!dif) return toast(T("Sin diferencias", "No change"));
  await saveRec(
    "software",
    null,
    {
      kind: "ajuste",
      fecha: today(),
      item: item.id,
      nombre: item.data.nombre,
      qty: dif,
      motivo: x.m,
      nota: x.n,
      antes: s.stock,
      despues: num(x.r),
    },
    null,
    null,
  );
  toast(T("Existencia corregida", "Stock adjusted"));
  render();
}

export { swVenta, swRecibo, swAjuste };
