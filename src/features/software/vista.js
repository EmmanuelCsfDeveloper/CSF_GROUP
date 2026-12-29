import { perezosa } from "../../app/perezosas.js";
import { ROUTES } from "../../app/routes.js";
import { delRec, load, saveRec, staffName } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  curYM,
  debounce,
  esc,
  fd,
  fdt,
  fmtN,
  money,
  norm,
  num,
  r2,
  toast,
  today,
} from "../../core/utils.js";
import { rcPrompt } from "../revcore/datos.js";
import {
  swAll,
  swCanCost,
  swItem,
  swItemForm,
  swItems,
  swMov,
} from "./datos.js";
import { swAjuste, swRecibo, swVenta } from "./venta.js";
import { csvExport } from "../../ui/list.js";
import { confirmBox, modal } from "../../ui/modal.js";

const swCompra = perezosa(() => import("./compra.js"), "swCompra");

/* ---------- VISTA ---------- */
async function viewSoftware(el) {
  el.innerHTML = '<div class="spin"></div>';
  await load("software");
  const st0 = S.params.sw || (S.params.sw = { tab: "inv", q: "", ym: curYM() });
  const can = lvl("software") >= 2,
    cc = swCanCost();
  const M = swMov();
  const td = today();
  const items = swItems(),
    compras = swAll()
      .filter((r) => r.data.kind === "compra")
      .sort((a, b) => String(b.data.fecha).localeCompare(String(a.data.fecha))),
    ventas = swAll()
      .filter((r) => r.data.kind === "venta")
      .sort((a, b) =>
        String(b.data.fecha + b.created_at).localeCompare(
          String(a.data.fecha + a.created_at),
        ),
      );
  const vInv = items.reduce(
      (s, r) =>
        s +
        Math.max(0, (M[r.id] || {}).stock || 0) * ((M[r.id] || {}).cost || 0),
      0,
    ),
    vVen = items.reduce(
      (s, r) =>
        s + Math.max(0, (M[r.id] || {}).stock || 0) * num(r.data.precio),
      0,
    ),
    uds = items.reduce(
      (s, r) => s + Math.max(0, (M[r.id] || {}).stock || 0),
      0,
    );
  const vm = ventas.filter(
    (r) => !r.data.anulada && String(r.data.fecha).startsWith(st0.ym),
  );
  const ventasMes = vm.reduce((s, r) => s + num(r.data.total), 0),
    utilMes = vm.reduce((s, r) => s + num(r.data.utilidad), 0);
  const bajos = items.filter(
    (r) =>
      r.data.activo !== "No" &&
      num(r.data.minimo) &&
      ((M[r.id] || {}).stock || 0) <= num(r.data.minimo),
  );
  const q = norm(st0.q);
  let h = `<div class="ctw"><div class="hero" style="background:linear-gradient(120deg,#0b0b0b 0%,#14202e 70%,#08365c 100%)"><h2>CSF Software</h2><p>${T("Inventario, compras internacionales con TRM, costos de importación, ventas y clientes de accesorios para maquinaria pesada y motocicletas.", "Inventory, imports with exchange rate, sales and customers.")}</p><div class="hact">${can ? `<button class="btn pri" data-a="venta">${ic("plus", 16)} ${T("Nueva venta", "New sale")}</button><button class="btn ghost2" data-a="compra">${ic("plus", 15)} ${T("Ingresar compra", "New purchase")}</button><button class="btn ghost2" data-a="item">${ic("plus", 15)} ${T("Nuevo artículo", "New item")}</button>` : ""}</div></div>
   <div class="kp">${[[T("Unidades en inventario", "Units in stock"), fmtN(uds), "#08365c"], [cc ? T("Inventario a costo", "Stock at cost") : T("Artículos", "Items"), cc ? money(vInv) : items.length, "#0b0b0b"], [T("Inventario a precio de venta", "Stock at sale price"), money(vVen), "#2463ce"], [T("Ventas del mes", "Sales this month"), money(ventasMes), "#147645"], cc ? [T("Utilidad del mes", "Profit this month"), money(utilMes), utilMes >= 0 ? "#147645" : "#d3121b"] : [T("Ventas registradas", "Sales"), vm.length, "#147645"], [T("Bajo stock mínimo", "Below minimum"), bajos.length, "#d3121b"]].map(([l, n, c]) => `<div><div class="n" style="color:${c};font-size:${String(n).length > 9 ? "18px" : "24px"}">${n}</div><div class="l"><span class="dot" style="background:${c}"></span>${l}</div></div>`).join("")}</div>
   <div class="nav">${[
     ["inv", T("Inventario", "Inventory") + ` (${items.length})`],
     ["ventas", T("Ventas", "Sales") + ` (${ventas.length})`],
     ["compras", T("Compras", "Purchases") + ` (${compras.length})`],
     ["clientes", T("Clientes", "Customers")],
     ["movs", T("Movimientos", "Movements")],
   ]
     .map(
       ([k, l]) =>
         `<button data-tab="${k}" class="${st0.tab === k ? "on" : ""}">${l}</button>`,
     )
     .join("")}</div>
   <div class="toolbar"><div class="search">${ic("search")}<input data-q placeholder="${T("Buscar artículo, referencia, marca, modelo, cliente…", "Search…")}" value="${esc(st0.q)}"></div>${st0.tab === "ventas" ? `<input type="month" data-ym value="${st0.ym}">` : ""}<div class="sp"></div><button class="btn sm" data-csv>${ic("dl", 15)} CSV</button></div>`;
  let rows = [];
  if (st0.tab === "inv") {
    rows = items
      .filter(
        (r) =>
          !q ||
          norm(
            [
              r.data.nombre,
              r.data.ref,
              r.data.marca,
              r.data.categoria,
              r.data.aplica,
            ].join(" "),
          ).includes(q),
      )
      .sort((a, b) =>
        String(a.data.nombre).localeCompare(String(b.data.nombre), "es"),
      );
    h += rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Artículo", "Item")}</th><th>${T("Aplica a", "Fits")}</th><th class="num">${T("Existencia", "Stock")}</th>${cc ? `<th class="num">${T("Costo prom.", "Avg cost")}</th>` : ""}<th class="num">${T("Precio venta", "Price")}</th>${cc ? `<th class="num">${T("Margen real", "Real margin")}</th><th class="num">${T("Valor a costo", "Value at cost")}</th>` : ""}<th></th></tr></thead><tbody>${rows
          .map((r) => {
            const d = r.data,
              s = M[r.id] || { stock: 0, cost: 0 };
            const mg =
              s.cost && num(d.precio)
                ? Math.round(((num(d.precio) - s.cost) / s.cost) * 1000) / 10
                : null;
            return `<tr data-it="${r.id}"><td><b>${esc(d.nombre)}</b>${d.activo === "No" ? ' <span class="pill">' + T("Inactivo", "Inactive") + "</span>" : ""}<div class="small muted">${esc([d.ref, d.marca, d.categoria].filter(Boolean).join(" · "))}</div></td><td class="small">${esc(d.aplica || "—")}</td><td class="num b ${num(d.minimo) && s.stock <= num(d.minimo) ? "r" : ""}">${fmtN(s.stock)}</td>${cc ? `<td class="num">${s.cost ? money(s.cost) : "—"}</td>` : ""}<td class="num b">${num(d.precio) ? money(d.precio) : "—"}</td>${cc ? `<td class="num ${mg != null && mg < num(d.margen) ? "r" : ""}">${mg != null ? fmtN(mg) + "%" : "—"}</td><td class="num">${money(Math.max(0, s.stock) * s.cost)}</td>` : ""}<td class="nw">${can ? `<button class="btn sm ghost" data-ed="${r.id}">${ic("edit", 13)}</button><button class="btn sm ghost" data-aj="${r.id}" title="${T("Corregir existencia", "Adjust stock")}">±</button>` : ""}</td></tr>`;
          })
          .join("")}</tbody></table></div>`
      : `<div class="card empty"><h3>${T("Aún no hay artículos", "No items yet")}</h3><p class="muted">${T("Crea los artículos o regístralos directamente al ingresar una compra.", "Create items or add them while entering a purchase.")}</p></div>`;
  } else if (st0.tab === "ventas") {
    rows = ventas.filter(
      (r) =>
        String(r.data.fecha).startsWith(st0.ym) &&
        (!q ||
          norm(
            [
              r.data.cliente,
              r.data.doc,
              r.data.factura,
              ...(r.data.lineas || []).map((l) => l.nombre),
            ].join(" "),
          ).includes(q)),
    );
    h += rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Artículos", "Items")}</th><th>${T("Pago", "Payment")}</th><th class="num">${T("Total", "Total")}</th>${cc ? `<th class="num">${T("Utilidad", "Profit")}</th>` : ""}<th>${T("Vendedor", "Seller")}</th><th></th></tr></thead><tbody>${rows
          .map((r) => {
            const d = r.data;
            return `<tr data-vt="${r.id}" style="${d.anulada ? "opacity:.5" : ""}"><td class="nw">${fd(d.fecha)}${d.anulada ? ` <span class="pill red">${T("Anulada", "Void")}</span>` : ""}</td><td><b>${esc(d.cliente)}</b><div class="small muted">${esc(d.doc || "")}</div></td><td class="small">${(d.lineas || []).map((l) => `${fmtN(l.qty)} × ${esc(l.nombre)}`).join("<br>")}</td><td class="small">${esc(d.pago || "")}</td><td class="num b">${money(d.total)}</td>${cc ? `<td class="num" style="color:${num(d.utilidad) >= 0 ? "var(--green)" : "var(--red)"}">${money(d.utilidad)}</td>` : ""}<td class="small">${esc(staffName(d.vendedor))}</td><td class="nw"><button class="btn sm ghost" data-rec="${r.id}">${ic("file", 13)}</button>${isSuper() && !d.anulada ? `<button class="btn sm ghost" data-anv="${r.id}" title="${T("Anular venta (devuelve el inventario)", "Void sale")}">${ic("trash", 13)}</button>` : ""}</td></tr>`;
          })
          .join(
            "",
          )}</tbody><tfoot><tr><td colspan="4">${rows.length} ${T("ventas", "sales")}</td><td class="num">${money(rows.filter((r) => !r.data.anulada).reduce((s, r) => s + num(r.data.total), 0))}</td>${cc ? `<td class="num">${money(rows.filter((r) => !r.data.anulada).reduce((s, r) => s + num(r.data.utilidad), 0))}</td>` : ""}<td colspan="2"></td></tr></tfoot></table></div>`
      : `<div class="card empty"><h3>${T("Sin ventas en este mes", "No sales this month")}</h3></div>`;
  } else if (st0.tab === "compras") {
    rows = compras.filter(
      (r) =>
        !q ||
        norm(
          [
            r.data.proveedor,
            r.data.factura,
            ...(r.data.lineas || []).map((l) => l.nombre),
          ].join(" "),
        ).includes(q),
    );
    h += rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Proveedor / factura", "Supplier / invoice")}</th><th>${T("Moneda · TRM", "Currency · rate")}</th><th>${T("Artículos", "Items")}</th>${cc ? `<th class="num">${T("Mercancía", "Goods")}</th><th class="num">${T("Envío, impuestos y otros", "Shipping, taxes & other")}</th><th class="num">${T("Costo total", "Total cost")}</th>` : ""}<th></th></tr></thead><tbody>${rows
          .map((r) => {
            const d = r.data;
            return `<tr data-cp="${r.id}"><td class="nw">${fd(d.fecha)}</td><td><b>${esc(d.proveedor)}</b><div class="small muted">${esc(d.factura || "")}</div></td><td class="small">${esc(d.moneda)}${d.moneda !== "COP" ? " · " + money(d.trm) : ""}</td><td class="small">${(d.lineas || []).map((l) => `${fmtN(l.qty)} × ${esc(l.nombre)}${num(l.descPct) ? ` <span class="pill amber">−${fmtN(l.descPct)}%</span>` : ""}${cc ? ` <span class="muted">(${money(l.costoUnit)} c/u)</span>` : ""}`).join("<br>")}</td>${cc ? `<td class="num">${money(d.totalMercancia)}</td><td class="num">${money(d.totalAdicional)}</td><td class="num b">${money(d.total)}</td>` : ""}<td>${isSuper() ? `<button class="btn sm ghost" data-delc="${r.id}">${ic("trash", 13)}</button>` : ""}</td></tr>`;
          })
          .join("")}</tbody></table></div>`
      : `<div class="card empty"><h3>${T("Sin compras registradas", "No purchases")}</h3></div>`;
  } else if (st0.tab === "clientes") {
    const C = {};
    for (const r of ventas.filter((r) => !r.data.anulada)) {
      const d = r.data;
      const k = String(d.doc || "").replace(/\D/g, "") || norm(d.cliente);
      const c =
        C[k] ||
        (C[k] = {
          k,
          cliente: d.cliente,
          doc: d.doc,
          cel: d.cel,
          correo: d.correo,
          n: 0,
          tot: 0,
          ult: "",
        });
      c.n++;
      c.tot += num(d.total);
      if (d.fecha > c.ult) c.ult = d.fecha;
      c.cel = c.cel || d.cel;
      c.correo = c.correo || d.correo;
    }
    rows = Object.values(C)
      .filter(
        (c) =>
          !q || norm([c.cliente, c.doc, c.cel, c.correo].join(" ")).includes(q),
      )
      .sort((a, b) => b.tot - a.tot);
    h += rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Cliente", "Customer")}</th><th>${T("Contacto", "Contact")}</th><th class="num">${T("Compras", "Purchases")}</th><th class="num">${T("Total comprado", "Total")}</th><th>${T("Última compra", "Last purchase")}</th></tr></thead><tbody>${rows.map((c) => `<tr data-cq="${esc(c.doc || c.cliente)}"><td><b>${esc(c.cliente)}</b><div class="small muted">${esc(c.doc || "")}</div></td><td class="small">${esc(c.cel || "")}${c.correo ? "<br>" + esc(c.correo) : ""}</td><td class="num">${c.n}</td><td class="num b">${money(c.tot)}</td><td class="nw">${fd(c.ult)}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="card empty"><h3>${T("Aún no hay clientes", "No customers yet")}</h3></div>`;
  } else {
    const ev = [];
    for (const r of swAll()) {
      const d = r.data;
      if (d.kind === "compra")
        (d.lineas || []).forEach((l) =>
          ev.push([
            d.fecha,
            T("Entrada", "In"),
            l.nombre,
            +l.qty,
            d.proveedor + (d.factura ? " · " + d.factura : ""),
            r.created_by,
          ]),
        );
      else if (d.kind === "venta")
        (d.lineas || []).forEach((l) =>
          ev.push([
            d.fecha,
            d.anulada ? T("Venta anulada", "Void sale") : T("Venta", "Sale"),
            l.nombre,
            d.anulada ? 0 : -l.qty,
            d.cliente,
            d.vendedor || r.created_by,
          ]),
        );
      else if (d.kind === "ajuste")
        ev.push([
          d.fecha,
          T("Ajuste", "Adjustment"),
          d.nombre,
          +d.qty,
          d.motivo + (d.nota ? " · " + d.nota : ""),
          r.created_by,
        ]);
    }
    rows = ev
      .filter((e) => !q || norm(e.join(" ")).includes(q))
      .sort((a, b) => String(b[0]).localeCompare(String(a[0])));
    h += rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Tipo", "Type")}</th><th>${T("Artículo", "Item")}</th><th class="num">${T("Cantidad", "Qty")}</th><th>${T("Detalle", "Detail")}</th><th>${T("Usuario", "User")}</th></tr></thead><tbody>${rows.map((e) => `<tr><td class="nw">${fd(e[0])}</td><td>${esc(e[1])}</td><td>${esc(e[2])}</td><td class="num b" style="color:${e[3] > 0 ? "var(--green)" : e[3] < 0 ? "var(--red)" : "inherit"}">${e[3] > 0 ? "+" : ""}${fmtN(e[3])}</td><td class="small">${esc(e[4] || "")}</td><td class="small">${esc(staffName(e[5]))}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="card empty"><h3>${T("Sin movimientos", "No movements")}</h3></div>`;
  }
  el.innerHTML = h + "</div>";
  const re = () => viewSoftware(el);
  const qi = $("[data-q]", el);
  qi.oninput = debounce(() => {
    st0.q = qi.value;
    re().then(() => {
      const n = $("[data-q]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 300);
  el.onchange = (e) => {
    if (e.target.matches("[data-ym]")) {
      st0.ym = e.target.value || curYM();
      re();
    }
  };
  el.onclick = async (e) => {
    const q2 = (s) => e.target.closest(s);
    const a = q2("[data-a]");
    if (a) {
      const k = a.dataset.a;
      return k === "venta"
        ? swVenta()
        : k === "compra"
          ? swCompra()
          : swItemForm();
    }
    const tb = q2("[data-tab]");
    if (tb) {
      st0.tab = tb.dataset.tab;
      return re();
    }
    const ed = q2("[data-ed]");
    if (ed) return swItemForm(swItem(ed.dataset.ed));
    const aj = q2("[data-aj]");
    if (aj) return swAjuste(swItem(aj.dataset.aj));
    const rc = q2("[data-rec]");
    if (rc) return swRecibo(swAll().find((r) => r.id === rc.dataset.rec));
    const an = q2("[data-anv]");
    if (an) {
      const r = swAll().find((x) => x.id === an.dataset.anv);
      const x = await rcPrompt(
        T("Anular venta", "Void sale"),
        [
          {
            k: "m",
            l: T("Motivo (el inventario vuelve a quedar disponible)", "Reason"),
          },
        ],
        T("Anular", "Void"),
      );
      if (!x || !x.m) return;
      await saveRec(
        "software",
        r,
        Object.assign({}, r.data, {
          anulada: true,
          anulaMotivo: x.m,
          anulaPor: S.me.email,
          anulaAt: new Date().toISOString(),
        }),
        r.sede,
        r.ref,
      );
      toast(T("Venta anulada", "Voided"));
      return re();
    }
    const dc = q2("[data-delc]");
    if (dc) {
      const r = swAll().find((x) => x.id === dc.dataset.delc);
      if (
        !(await confirmBox(
          T(
            "¿Eliminar esta compra? Las unidades que ingresó se descontarán del inventario.",
            "Delete purchase?",
          ),
        ))
      )
        return;
      await delRec("software", r.id);
      S.cache.software = swAll().filter((x) => x.id !== r.id);
      toast(T("Compra eliminada", "Deleted"));
      return re();
    }
    const cp = q2("tr[data-cp]");
    if (cp && can) return swCompra(swAll().find((x) => x.id === cp.dataset.cp));
    const cq = q2("tr[data-cq]");
    if (cq) {
      st0.tab = "ventas";
      st0.q = cq.dataset.cq;
      st0.ym = "";
      return re();
    }
    const it = q2("tr[data-it]");
    if (it && !q2("button")) {
      const r = swItem(it.dataset.it),
        d = r.data,
        s = M[r.id] || {};
      const hs = (d.precios || []).slice().reverse();
      modal(
        esc(d.nombre),
        `<div class="kv"><div><label>${T("Referencia", "Ref")}</label><span>${esc(d.ref || "—")}</span></div><div><label>${T("Marca", "Brand")}</label><span>${esc(d.marca || "—")}</span></div><div><label>${T("Categoría", "Category")}</label><span>${esc(d.categoria || "—")}</span></div><div><label>${T("Aplica a", "Fits")}</label><span>${esc(d.aplica || "—")}</span></div><div><label>${T("Existencia", "Stock")}</label><span><b>${fmtN(s.stock || 0)}</b> ${esc(d.unidad || "")}</span></div><div><label>${T("Precio de venta", "Price")}</label><span><b>${money(d.precio)}</b></span></div>${cc ? `<div><label>${T("Costo promedio", "Avg cost")}</label><span>${money(s.cost || 0)}</span></div><div><label>${T("Último costo", "Last cost")}</label><span>${money(d.ultCosto || 0)}</span></div><div><label>${T("Ganancia objetivo", "Target markup")}</label><span>${fmtN(d.margen || 0)}%</span></div>` : ""}<div><label>${T("Vendidas", "Sold")}</label><span>${fmtN(s.out || 0)}</span></div></div>${d.desc ? `<p class="small">${esc(d.desc)}</p>` : ""}<div class="sec"><h3>${T("Historial de precios", "Price history")}</h3>${hs.map((x) => `<div class="small">${fdt(x.at)} · ${money(x.de)} → <b>${money(x.a)}</b> · ${esc(staffName(x.por))} · ${esc(x.motivo || "")}</div>`).join("") || `<p class="muted small">${T("Sin cambios de precio.", "No changes.")}</p>`}</div>`,
        { size: "lg" },
      );
    }
  };
  const cs = $("[data-csv]", el);
  if (cs)
    cs.onclick = (e) => {
      e.stopPropagation();
      if (st0.tab === "inv")
        return csvExport(
          "csf_software_inventario",
          [
            { k: "nombre", l: ["Artículo", "Item"] },
            { k: "ref", l: ["Referencia", "Ref"] },
            { k: "marca", l: ["Marca", "Brand"] },
            { k: "categoria", l: ["Categoría", "Category"] },
            { k: "aplica", l: ["Aplica a", "Fits"] },
            {
              k: "_s",
              l: ["Existencia", "Stock"],
              csv: (r) => (M[r.id] || {}).stock || 0,
            },
            ...(cc
              ? [
                  {
                    k: "_c",
                    l: ["Costo promedio", "Avg cost"],
                    csv: (r) => r2((M[r.id] || {}).cost || 0),
                  },
                ]
              : []),
            { k: "precio", l: ["Precio venta", "Price"] },
          ],
          rows,
        );
      if (st0.tab === "ventas")
        return csvExport(
          "csf_software_ventas",
          [
            { k: "fecha", l: ["Fecha", "Date"] },
            { k: "cliente", l: ["Cliente", "Customer"] },
            { k: "doc", l: ["Documento", "ID"] },
            {
              k: "_a",
              l: ["Artículos", "Items"],
              csv: (r) =>
                (r.data.lineas || [])
                  .map((l) => l.qty + " x " + l.nombre)
                  .join("; "),
            },
            { k: "pago", l: ["Pago", "Payment"] },
            { k: "total", l: ["Total", "Total"] },
            ...(cc ? [{ k: "utilidad", l: ["Utilidad", "Profit"] }] : []),
          ],
          rows,
        );
      if (st0.tab === "compras")
        return csvExport(
          "csf_software_compras",
          [
            { k: "fecha", l: ["Fecha", "Date"] },
            { k: "proveedor", l: ["Proveedor", "Supplier"] },
            { k: "factura", l: ["Factura", "Invoice"] },
            { k: "moneda", l: ["Moneda", "Currency"] },
            { k: "trm", l: ["TRM", "Rate"] },
            { k: "totalMercancia", l: ["Mercancía COP", "Goods COP"] },
            {
              k: "totalAdicional",
              l: ["Adicionales COP", "Additional COP"],
            },
            { k: "total", l: ["Costo total", "Total"] },
          ],
          rows,
        );
      toast(
        T(
          "Elige Inventario, Ventas o Compras para exportar",
          "Pick a tab to export",
        ),
      );
    };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installSoftwareVista() {
  (function () {
    const R2 = {};
    for (const [k, v] of Object.entries(ROUTES)) {
      R2[k] = v;
      if (k === "revcore")
        R2.software = {
          t: ["CSF Software", "CSF Software"],
          icon: "box",
          g: 2,
          fn: viewSoftware,
          mods: ["software"],
          show: () => lvl("software") >= 1,
        };
    }
    if (!R2.software)
      R2.software = {
        t: ["CSF Software", "CSF Software"],
        icon: "box",
        g: 2,
        fn: viewSoftware,
        mods: ["software"],
        show: () => lvl("software") >= 1,
      };
    for (const k of Object.keys(ROUTES)) delete ROUTES[k];
    Object.assign(ROUTES, R2);
  })();
}

export { viewSoftware, installSoftwareVista };
