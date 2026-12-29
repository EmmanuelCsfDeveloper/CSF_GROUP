import { subirOAvisar } from "../../core/attachments.js";
import { render } from "../../app/shell.js";
import { load, saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { S } from "../../core/state.js";
import {
  $,
  errMsg,
  esc,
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
import { SW_MON, swItem, swItemForm } from "./datos.js";
import { swDocLines, swMatchItem, swParseInvoice } from "./lectura-facturas.js";
import { modal } from "../../ui/modal.js";

/* ---------- COMPRA (ingreso al inventario) ---------- */
async function swCompra(rec) {
  await load("software");
  const d = rec
    ? rec.data
    : {
        kind: "compra",
        fecha: today(),
        moneda: "USD",
        trm: "",
        envio: 0,
        impuestos: 0,
        nacional: 0,
        otros: 0,
        prorrateo: "valor",
        lineas: [],
      };
  const lineH = (l) =>
    `<tr class="swl" ${l.nuevo ? `data-nuevo="${esc(l.nuevo)}" data-nref="${esc(l.nref || "")}"` : ""}><td style="min-width:240px"><div class="cb" data-src="swItems"><input class="cb-in" autocomplete="off" placeholder="${T("Buscar artículo…", "Search item…")}" value="${esc(l.item && swItem(l.item) ? swItem(l.item).data.nombre : l.nuevo || "")}"><input type="hidden" data-c="item" value="${esc(l.item || "")}"></div>${l.nuevo ? `<div class="small" data-nb style="margin-top:3px"><span class="pill amber">${T("Nuevo artículo", "New item")}</span> ${T("se creará al guardar", "created on save")}${l.nref ? " · " + esc(l.nref) : ""}</div>` : ""}${l.desc && l.item ? `<div class="small muted" style="margin-top:3px">${T("En factura", "On invoice")}: ${esc(l.desc)}</div>` : ""}</td><td><input data-l="qty" inputmode="numeric" style="width:70px" value="${esc(l.qty ?? 1)}"></td><td><input data-l="pm" inputmode="decimal" style="width:110px" value="${esc(l.precioMon ?? "")}"></td><td><input data-l="dsc" inputmode="decimal" style="width:62px" placeholder="0" value="${esc(l.descPct || "")}"></td><td class="num small" data-o="cop"></td><td class="num small" data-o="adic"></td><td class="num b" data-o="cu"></td><td><input data-l="mg" inputmode="decimal" style="width:60px" value="${esc(l.margen ?? "")}"></td><td class="num small" data-o="sug"></td><td><input data-l="pv" data-money style="width:120px" value="${mIn(l.precioVenta)}"></td><td><button type="button" class="btn sm ghost" data-del>✕</button></td></tr>`;
  const m = modal(
    rec
      ? T("Compra · ", "Purchase · ") + esc(d.factura || "")
      : T("Nueva compra · ingreso al inventario", "New purchase · stock entry"),
    `${rec ? "" : `<div class="kc" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px;background:#f3f7ff;border-color:#cfdcf7">${ic("file", 18)}<div style="flex:1;min-width:240px"><b>${T("Cargar desde la factura del proveedor", "Load from supplier invoice")}</b><div class="small muted">${T("Sube el PDF (o una foto) de la factura: se llenan solos proveedor, número, fecha, moneda, envío y las referencias con cantidad, precio y descuento. Después revisas y completas lo que falte (TRM, impuestos, margen).", "Upload the invoice PDF or photo to prefill the purchase.")}</div></div><label class="btn dark">${ic("upload", 15)} ${T("Cargar factura (PDF o foto)", "Load invoice (PDF or photo)")}<input type="file" accept="application/pdf,image/*" hidden data-inv></label><span class="small" data-invst></span></div>`}<form class="form" onsubmit="return false">
   <div class="f w1"><label>${T("Fecha", "Date")}</label><input type="date" data-h="fecha" value="${esc(d.fecha)}"></div><div class="f w2"><label>${T("Proveedor", "Supplier")} *</label><input data-h="proveedor" value="${esc(d.proveedor || "")}"></div><div class="f w1"><label>${T("N.º factura", "Invoice no.")}</label><input data-h="factura" value="${esc(d.factura || "")}"></div><div class="f w1"><label>${T("Moneda de compra", "Currency")}</label><select data-h="moneda">${[
     ["USD", T("USD · Dólar", "USD · Dollar")],
     ["EUR", T("EUR · Euro", "EUR · Euro")],
     ["GBP", T("GBP · Libra esterlina", "GBP · Pound sterling")],
     ["COP", T("COP · Peso colombiano", "COP · Colombian peso")],
   ]
     .map(
       ([x, l]) =>
         `<option value="${x}" ${d.moneda === x ? "selected" : ""}>${l}</option>`,
     )
     .join(
       "",
     )}</select></div><div class="f w1" data-trmw><label>TRM ${T("(pesos por unidad)", "(COP per unit)")} *</label><input data-h="trm" inputmode="decimal" value="${esc(d.trm || "")}" placeholder="4.150,25"></div>
   <div class="fsec">${T("Costos adicionales de la factura (en pesos)", "Additional invoice costs (COP)")}</div><div class="f w1"><label>${T("Envío / flete", "Shipping")}</label><input data-h="envio" data-money value="${mIn(d.envio)}"></div><div class="f w1"><label>${T("Impuestos / aranceles", "Taxes / duties")}</label><input data-h="impuestos" data-money value="${mIn(d.impuestos)}"></div><div class="f w1"><label>${T("Nacionalización", "Customs clearance")}</label><input data-h="nacional" data-money value="${mIn(d.nacional)}"></div><div class="f w1"><label>${T("Otros costos", "Other costs")}</label><input data-h="otros" data-money value="${mIn(d.otros)}"></div><div class="f w2"><label>${T("Repartir costos adicionales", "Allocate additional costs")}</label><select data-h="prorrateo"><option value="valor" ${d.prorrateo !== "unidad" ? "selected" : ""}>${T("Proporcional al valor de cada artículo", "By item value")}</option><option value="unidad" ${d.prorrateo === "unidad" ? "selected" : ""}>${T("Por igual entre todas las unidades", "Equally per unit")}</option></select></div>
   <div class="f w6"><label>${T("Artículos de la factura", "Invoice items")}</label><div class="tbl-wrap"><table class="tbl" style="font-size:12.5px"><thead><tr><th>${T("Artículo", "Item")}</th><th>${T("Cant.", "Qty")}</th><th>${T("Precio unit.", "Unit price")} <span data-mon>${esc(d.moneda)}</span></th><th title="${T("Descuento de la factura sobre esta referencia", "Invoice discount on this item")}">${T("Desc. %", "Disc. %")}</th><th class="num">${T("Subtotal COP (neto)", "Net subtotal COP")}</th><th class="num">${T("Adicionales", "Add. costs")}</th><th class="num">${T("Costo unit. final", "Final unit cost")}</th><th>${T("Ganancia %", "Markup %")}</th><th class="num">${T("Precio sugerido", "Suggested")}</th><th>${T("Precio de venta", "Sale price")}</th><th></th></tr></thead><tbody data-lines>${(d.lineas.length ? d.lineas : [{}]).map(lineH).join("")}</tbody></table></div>
    <div style="display:flex;gap:8px;margin-top:6px"><button type="button" class="btn sm" data-addl>${ic("plus", 14)} ${T("Agregar artículo", "Add item")}</button><button type="button" class="btn sm ghost" data-newi>${ic("plus", 14)} ${T("Crear artículo nuevo", "Create new item")}</button></div></div>
   <div class="f w6" data-tot></div><div class="f w6"><label>${T("Notas", "Notes")}</label><input data-h="notas" value="${esc(d.notas || "")}"></div></form>`,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("check", 15)} ${T("Guardar compra e ingresar al inventario", "Save & add to stock")}</button>`,
    },
  );
  m.querySelector(".modal").style.maxWidth = "1250px";
  const g = (k) => (($(`[data-h="${k}"]`, m) || {}).value || "").trim();
  const touched = new WeakSet();
  const calc = () => {
    const mon = g("moneda"),
      trm = mon === "COP" ? 1 : num(g("trm"));
    $("[data-trmw]", m).style.display = mon === "COP" ? "none" : "";
    $("[data-mon]", m).textContent = mon;
    const adic =
      num(g("envio")) +
      num(g("impuestos")) +
      num(g("nacional")) +
      num(g("otros"));
    const rows = [...m.querySelectorAll(".swl")];
    const L = rows.map((tr) => {
      const it =
          tr.querySelector('[data-c="item"]').value ||
          (tr.dataset.nuevo ? "__new" : ""),
        q = num(tr.querySelector('[data-l="qty"]').value),
        pm = num(tr.querySelector('[data-l="pm"]').value),
        dsc = Math.min(
          100,
          Math.max(0, num(tr.querySelector('[data-l="dsc"]').value)),
        );
      const pn = pm * (1 - dsc / 100);
      return {
        tr,
        it,
        q,
        pm,
        dsc,
        pn,
        bruto: r2(q * pm * trm),
        cop: r2(q * pn * trm),
      };
    });
    const tv = L.reduce((s, x) => s + x.cop, 0),
      tq = L.reduce((s, x) => s + x.q, 0);
    for (const x of L) {
      const ad = adic
        ? g("prorrateo") === "unidad"
          ? tq
            ? (adic * x.q) / tq
            : 0
          : tv
            ? (adic * x.cop) / tv
            : 0
        : 0;
      x.ad = r2(ad);
      x.cu = x.q ? r2((x.cop + ad) / x.q) : 0;
      const mgI = x.tr.querySelector('[data-l="mg"]');
      if (!mgI.value && x.it) {
        const it = x.it === "__new" ? null : swItem(x.it);
        mgI.value = it && num(it.data.margen) ? it.data.margen : 40;
      }
      x.mg = num(mgI.value);
      x.sug = r2(x.cu * (1 + x.mg / 100));
      const pv = x.tr.querySelector('[data-l="pv"]');
      if (!touched.has(pv) && x.cu)
        pv.value = mIn(Math.ceil(x.sug / 100) * 100);
      x.tr.querySelector('[data-o="cop"]').textContent = money(x.cop);
      x.tr.querySelector('[data-o="adic"]').textContent = money(x.ad);
      x.tr.querySelector('[data-o="cu"]').textContent = money(x.cu);
      x.tr.querySelector('[data-o="sug"]').textContent = money(x.sug);
    }
    $("[data-tot]", m).innerHTML =
      `<div class="kc" style="display:flex;gap:18px;flex-wrap:wrap;justify-content:flex-end;font-size:13.5px">${L.some((x) => x.dsc) ? `<span>${T("Descuentos", "Discounts")} <b class="r">−${money(r2(L.reduce((s, x) => s + x.bruto - x.cop, 0)))}</b></span>` : ""}<span>${T("Mercancía neta", "Net goods")} ${mon !== "COP" ? `${SW_MON[mon]} ${fmtN(r2(L.reduce((s, x) => s + x.q * x.pn, 0)))} · ` : ""}<b>${money(tv)}</b></span><span>${T("Adicionales", "Additional")} <b>${money(adic)}</b></span><span style="font-size:15.5px">${T("Costo total de la compra", "Total landed cost")} <b>${money(tv + adic)}</b></span><span>${fmtN(tq)} ${T("unidades", "units")}</span></div>`;
    return { L, trm, adic, tv };
  };
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) moneyFmt(e.target, e);
    if (e.target.matches('[data-l="pv"]')) touched.add(e.target);
    calc();
  });
  m.addEventListener("change", (e) => {
    if (
      e.target.matches &&
      e.target.matches('[data-c="item"]') &&
      e.target.value
    ) {
      const tr = e.target.closest("tr");
      if (tr && tr.dataset.nuevo) {
        delete tr.dataset.nuevo;
        const nb = tr.querySelector("[data-nb]");
        if (nb) nb.remove();
      }
    }
    calc();
  });
  let envMon = 0;
  const fi = $("[data-inv]", m);
  if (fi)
    fi.onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const stt = $("[data-invst]", m);
      stt.textContent = T("Leyendo factura…", "Reading invoice…");
      try {
        const lines = await swDocLines(
          f,
          (p) =>
            (stt.textContent = T("Leyendo factura… ", "Reading… ") + p + "%"),
        );
        const P = swParseInvoice(lines);
        const set = (k, v) => {
          const el = $(`[data-h="${k}"]`, m);
          if (el && v && !String(el.value || "").trim()) el.value = v;
        };
        set("proveedor", P.proveedor);
        set("factura", P.factura);
        if (P.fecha) $('[data-h="fecha"]', m).value = P.fecha;
        if (P.moneda) $('[data-h="moneda"]', m).value = P.moneda;
        const mon = $('[data-h="moneda"]', m).value;
        envMon = P.envio || 0;
        const trm = mon === "COP" ? 1 : num($('[data-h="trm"]', m).value);
        if (envMon && trm) $('[data-h="envio"]', m).value = mIn(envMon * trm);
        if (P.impuestos && mon === "COP")
          $('[data-h="impuestos"]', m).value = mIn(P.impuestos);
        if (P.lineas.length) {
          const tb = $("[data-lines]", m);
          [...tb.querySelectorAll(".swl")].forEach((tr) => {
            if (!tr.querySelector('[data-c="item"]').value && !tr.dataset.nuevo)
              tr.remove();
          });
          for (const l of P.lineas) {
            const it = swMatchItem(l.desc, l.sku);
            tb.insertAdjacentHTML(
              "beforeend",
              lineH(
                it
                  ? {
                      item: it.id,
                      qty: l.qty,
                      precioMon: l.price,
                      descPct: l.disc || "",
                      desc: l.desc,
                    }
                  : {
                      nuevo: l.desc,
                      nref: l.sku,
                      qty: l.qty,
                      precioMon: l.price,
                      descPct: l.disc || "",
                    },
              ),
            );
          }
        }
        m._invFile = f;
        calc();
        const nn = P.lineas.filter((l) => !swMatchItem(l.desc, l.sku)).length;
        stt.innerHTML = P.lineas.length
          ? `<b style="color:var(--green)">✓ ${P.lineas.length} ${T("referencia(s) cargada(s)", "line(s) loaded")}</b>${nn ? ` · ${nn} ${T("nueva(s)", "new")}` : ""}${envMon && mon !== "COP" && !trm ? ` · ${T("envío detectado", "shipping found")} ${SW_MON[mon] || ""} ${fmtN(envMon)} (${T("se convierte al escribir la TRM", "converted when you enter the rate")})` : ""} · <span class="muted">${T("revisa los datos antes de guardar", "review before saving")}</span>`
          : `<span class="r">${T("No se reconocieron líneas de productos. Se llenaron los datos generales; agrega las referencias manualmente.", "No item lines recognized; add them manually.")}</span>`;
      } catch (err) {
        stt.innerHTML = `<span class="r">${T("No se pudo leer el archivo", "Could not read the file")}: ${esc(err.message || String(err))}</span>`;
      }
    };
  const trmI = $('[data-h="trm"]', m);
  trmI.addEventListener("input", () => {
    if (
      envMon &&
      $('[data-h="moneda"]', m).value !== "COP" &&
      num(trmI.value)
    ) {
      $('[data-h="envio"]', m).value = mIn(envMon * num(trmI.value));
      calc();
    }
  });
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
    if (e.target.closest("[data-newi]"))
      swItemForm(null, (row) => {
        const trs = [...m.querySelectorAll(".swl")];
        let tr = trs.find((t) => !t.querySelector('[data-c="item"]').value);
        if (!tr) {
          $("[data-lines]", m).insertAdjacentHTML("beforeend", lineH({}));
          tr = [...m.querySelectorAll(".swl")].pop();
        }
        tr.querySelector('[data-c="item"]').value = row.id;
        tr.querySelector(".cb-in").value = row.data.nombre;
        calc();
      });
  });
  setTimeout(() => {
    m.querySelectorAll('.swl [data-l="pv"]').forEach((p) => {
      if (p.value) touched.add(p);
    });
    calc();
  }, 50);
  let hecha = rec;
  $("[data-ok]", m).onclick = unaVez(async () => {
    for (const tr of m.querySelectorAll(".swl[data-nuevo]")) {
      if (!num(tr.querySelector('[data-l="qty"]').value)) continue;
      const nm = (tr.querySelector(".cb-in").value || tr.dataset.nuevo).trim();
      try {
        const row = await saveRec(
          "software",
          null,
          {
            kind: "item",
            nombre: nm,
            ref: tr.dataset.nref || "",
            margen: num(tr.querySelector('[data-l="mg"]').value) || 40,
            unidad: "Unidad",
            activo: "Sí",
            origen: T("Creado desde factura", "Created from invoice"),
          },
          null,
          tr.dataset.nref || null,
        );
        tr.querySelector('[data-c="item"]').value = row.id;
        delete tr.dataset.nuevo;
      } catch (err) {
        return toast(errMsg(err), 1);
      }
    }
    const c = calc();
    if (!g("proveedor"))
      return toast(T("Indica el proveedor", "Enter supplier"), 1);
    if (g("moneda") !== "COP" && !num(g("trm")))
      return toast(
        T("Indica la TRM con la que se compró", "Enter the exchange rate"),
        1,
      );
    const L = c.L.filter((x) => x.it && x.q > 0);
    if (!L.length)
      return toast(
        T("Agrega al menos un artículo con cantidad", "Add at least one item"),
        1,
      );
    if (L.some((x) => !x.pm && g("moneda") !== "COP" && !c.adic))
      return toast(
        T("Falta el precio de algún artículo", "Missing a price"),
        1,
      );
    const lineas = L.map((x) => ({
      item: x.it,
      nombre: (swItem(x.it) || { data: {} }).data.nombre,
      qty: x.q,
      precioMon: x.pm,
      descPct: x.dsc || 0,
      precioMonNeto: r2(x.pn),
      subtotalBrutoCOP: x.bruto,
      subtotalCOP: x.cop,
      adicional: x.ad,
      costoUnit: x.cu,
      margen: x.mg,
      precioSug: x.sug,
      precioVenta: num(x.tr.querySelector('[data-l="pv"]').value),
    }));
    const nd = Object.assign({}, d, {
      kind: "compra",
      fecha: g("fecha"),
      proveedor: g("proveedor"),
      factura: g("factura"),
      moneda: g("moneda"),
      trm: g("moneda") === "COP" ? 1 : num(g("trm")),
      envio: num(g("envio")),
      impuestos: num(g("impuestos")),
      nacional: num(g("nacional")),
      otros: num(g("otros")),
      prorrateo: g("prorrateo"),
      notas: g("notas"),
      lineas,
      totalMercancia: c.tv,
      totalAdicional: c.adic,
      total: r2(c.tv + c.adic),
    });
    try {
      const crow = await saveRec(
        "software",
        hecha,
        nd,
        null,
        nd.factura || null,
      );
      hecha =
        crow; /* si algo falla después, reintentar actualiza esta compra */
      if (m._invFile) {
        {
          const f = m._invFile;
          const safe = (f.name || "factura.pdf")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^\w.\-]+/g, "_");
          if (
            await subirOAvisar(`software/${crow.id}/${Date.now()}_${safe}`, f)
          )
            m._invFile = null;
        }
      }
      for (const l of lineas) {
        const it = swItem(l.item);
        if (!it) continue;
        const ch = {};
        if (num(l.precioVenta) && num(l.precioVenta) !== num(it.data.precio)) {
          ch.precio = num(l.precioVenta);
          ch.precios = (it.data.precios || []).concat({
            at: new Date().toISOString(),
            por: S.me.email,
            de: num(it.data.precio),
            a: num(l.precioVenta),
            motivo: T("Compra ", "Purchase ") + (nd.factura || nd.proveedor),
          });
        }
        if (num(l.margen) !== num(it.data.margen)) ch.margen = num(l.margen);
        ch.ultCosto = l.costoUnit;
        if (Object.keys(ch).length)
          await saveRec(
            "software",
            it,
            Object.assign({}, it.data, ch),
            it.sede,
            it.ref,
          );
      }
      m.remove();
      toast(
        T(
          "Compra registrada · inventario actualizado",
          "Purchase saved · stock updated",
        ),
      );
      render();
    } catch (err) {
      toast(errMsg(err), 1);
    }
  });
}

export { swCompra };
