import { load, saveRec } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  $$,
  MES,
  MON,
  addD,
  curYM,
  debounce,
  errMsg,
  esc,
  fd,
  iso,
  mIn,
  money,
  monthName,
  norm,
  num,
  pad,
  pd,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { diaHabilAntes } from "../../domain/festivos.js";
import { computeAlerts } from "../alertas/index.js";
import { moneyInp } from "../control/vista.js";
import { pgDues0, pgNomina } from "./calculo.js";
import { rcPrompt } from "../revcore/datos.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { confirmBox, modal } from "../../ui/modal.js";
import { msIs, msOpt } from "../../ui/multi-select.js";

/* ===== Pagos mensuales: vista por estado y pagos extra eventuales (primas, vacaciones, bonificaciones…) ===== */
const PGX_TIPOS = [
  "Prima de servicios",
  "Vacaciones",
  "Cesantías",
  "Intereses a las cesantías",
  "Bonificación",
  "Dotación",
  "Liquidación",
  "Otro",
];

function pgxLimite(tipo, ref) {
  const y = +String(ref || today()).slice(0, 4),
    m = +String(ref || today()).slice(5, 7);
  if (tipo === "Prima de servicios")
    return m <= 6 ? `${y}-06-30` : `${y}-12-20`;
  if (tipo === "Cesantías") return `${m <= 2 ? y : y + 1}-02-14`;
  if (tipo === "Intereses a las cesantías")
    return `${m <= 1 ? y : y + 1}-01-31`;
  return null;
}

const pgxLimTxt = (t) =>
  t === "Prima de servicios"
    ? T(
        "Prima: a más tardar el 30 de junio y el 20 de diciembre",
        "Bonus: by Jun 30 and Dec 20",
      )
    : t === "Cesantías"
      ? T(
          "Cesantías: consignar al fondo a más tardar el 14 de febrero",
          "Severance: by Feb 14",
        )
      : t === "Intereses a las cesantías"
        ? T(
            "Intereses: pagar al empleado a más tardar el 31 de enero",
            "Interest: by Jan 31",
          )
        : "";

const pgEsEmpleado = (d) => ["Salarios", "Honorarios"].includes(d.concepto);

function pgxSug(d, tipo) {
  if (d.concepto !== "Salarios") return 0;
  const v = num(d.valor);
  if (tipo === "Prima de servicios") return Math.round(v / 2);
  if (tipo === "Cesantías") return v;
  if (tipo === "Intereses a las cesantías") return Math.round(v * 0.12);
  return 0;
}

function pgDues(d, ym) {
  const out = pgDues0(d, ym);
  if (pgNomina(d))
    for (const z of out) {
      const a = diaHabilAntes(z.due);
      if (a !== z.due) {
        z.dueOrig = z.due;
        z.due = a;
      }
    }
  for (const x of Array.isArray(d.extras) ? d.extras : [])
    if (String(x.due || "").slice(0, 7) === ym && num(x.valor) > 0)
      out.push({
        k: ym + "-X-" + x.id,
        lbl: x.tipo || T("Pago extra", "Extra payment"),
        due: x.due,
        valor: num(x.valor),
        extra: x,
      });
  return out;
}

async function pgxBulk(ps, st, done) {
  const emp = ps
    .filter(
      (r) =>
        r.data.activo !== "No" &&
        pgEsEmpleado(r.data) &&
        msIs(st.g, r.data.grupoEmp || "General"),
    )
    .sort((a, b) =>
      String(a.data.empresa).localeCompare(String(b.data.empresa)),
    );
  if (!emp.length)
    return toast(
      T(
        "No hay empleados activos (salarios u honorarios) con este filtro",
        "No active employees",
      ),
      1,
    );
  const GL = {
    Rentals: "CSF Rentals",
    Compra: "CSF Compra",
    Software: "Software",
    General: T("General", "General"),
  };
  let tipo = "Prima de servicios";
  const defDue = (t) => {
    const l = pgxLimite(t, today());
    return l
      ? diaHabilAntes(l < today() ? pgxLimite(t, addD(today(), 200)) : l)
      : st.ym === curYM()
        ? today()
        : st.ym + "-15";
  };
  const html = `<form class="form" onsubmit="return false"><div class="f w2"><label>${T("Tipo de pago extra", "Extra payment type")}</label><select data-xt>${PGX_TIPOS.map((t) => `<option>${t}</option>`).join("")}</select></div><div class="f w2"><label>${T("Fecha de pago", "Payment date")}</label><input type="date" data-xd value="${defDue(tipo)}"><div class="hint" data-xlim></div></div><div class="f w2"><label>${T("Nota (opcional)", "Note (optional)")}</label><input data-xn placeholder="${T("Ej. Prima 2.º semestre 2026", "e.g. 2nd half bonus")}"></div></form>
   <div class="small muted" style="margin:4px 0 8px">${T("Escribe el valor de cada persona: cada uno puede ser diferente. Solo se registran las filas marcadas y con valor. El valor sugerido de la prima es medio salario mensual (semestre completo); ajústalo si la persona trabajó menos tiempo o tiene otro acuerdo.", "Enter each amount; only checked rows with a value are saved.")}</div>
   <div style="display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap"><button class="btn sm" data-xsug>${T("Usar valor sugerido en todos", "Use suggested for all")}</button><button class="btn sm ghost" data-xclr>${T("Borrar valores", "Clear amounts")}</button><span class="sp" style="flex:1"></span><span class="small">${T("Total a registrar", "Total")}: <b data-xtot>$0</b> · <span data-xcnt>0</span> ${T("personas", "people")}</span></div>
   <div class="tbl-wrap" style="max-height:46vh;overflow:auto"><table class="tbl"><thead><tr><th style="width:34px"><input type="checkbox" data-xall checked style="width:17px;height:17px;accent-color:var(--red)"></th><th>${T("Empleado", "Employee")}</th><th>${T("Empresa", "Company")}</th><th class="num">${T("Pago mensual", "Monthly pay")}</th><th class="num">${T("Sugerido", "Suggested")}</th><th style="width:170px">${T("Valor a pagar", "Amount")}</th></tr></thead><tbody data-xb></tbody></table></div>`;
  const m = modal(
    T(
      "Registrar pagos extra (primas, vacaciones, bonificaciones…)",
      "Record extra payments",
    ),
    html,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-xok>${ic("check", 16)} ${T("Registrar pagos extra", "Save extra payments")}</button>`,
    },
  );
  const body = $("[data-xb]", m);
  const draw = () => {
    tipo = $("[data-xt]", m).value;
    const due = $("[data-xd]", m).value;
    const ym = String(due).slice(0, 7);
    body.innerHTML = emp
      .map((r) => {
        const d = r.data,
          sg = pgxSug(d, tipo),
          ya = (d.extras || []).find(
            (x) => x.tipo === tipo && String(x.due).slice(0, 7) === ym,
          );
        return `<tr data-xr="${r.id}"><td><input type="checkbox" data-xc ${ya ? "" : "checked"} style="width:17px;height:17px;accent-color:var(--red)"></td><td><b>${esc(d.empresa)}</b><div class="small muted">${esc(tr(d.concepto))}${d.documento ? " · " + esc(d.documento) : ""}</div>${ya ? `<div class="small" style="color:#965900">${T("Ya tiene", "Already has")} ${esc(tipo)} ${T("en", "in")} ${esc(monthName(ym))}: ${money(ya.valor)}</div>` : ""}</td><td class="small">${esc(GL[d.grupoEmp || "General"] || "")}</td><td class="num">${money(num(d.valor))}</td><td class="num muted">${sg ? money(sg) : "—"}</td><td><input data-xv data-money inputmode="numeric" data-sg="${sg}" value="${!ya && sg ? mIn(sg) : ""}" placeholder="$0" style="text-align:right"></td></tr>`;
      })
      .join("");
    moneyInp(m);
    tot();
  };
  const tot = () => {
    let t = 0,
      n = 0;
    body.querySelectorAll("tr").forEach((tr) => {
      const v = num($("[data-xv]", tr).value);
      if ($("[data-xc]", tr).checked && v > 0) {
        t += v;
        n++;
      }
      tr.style.opacity = $("[data-xc]", tr).checked ? "" : ".5";
    });
    $("[data-xtot]", m).textContent = money(t);
    $("[data-xcnt]", m).textContent = n;
  };
  const lim = () => {
    const t = $("[data-xt]", m).value,
      l = pgxLimite(t, $("[data-xd]", m).value || today());
    $("[data-xlim]", m).innerHTML = l
      ? `${pgxLimTxt(t)}${$("[data-xd]", m).value > l ? ` · <span class="r">${T("la fecha elegida supera el término", "date is past the legal deadline")} (${fd(l)})</span>` : ""}`
      : "";
  };
  draw();
  lim();
  $("[data-xt]", m).onchange = () => {
    $("[data-xd]", m).value = defDue($("[data-xt]", m).value);
    draw();
    lim();
  };
  $("[data-xd]", m).onchange = () => {
    draw();
    lim();
  };
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-xv]")) tot();
  });
  m.addEventListener("change", (e) => {
    if (e.target.matches("[data-xc]")) tot();
    if (e.target.matches("[data-xall]")) {
      body
        .querySelectorAll("[data-xc]")
        .forEach((c) => (c.checked = e.target.checked));
      tot();
    }
  });
  $("[data-xsug]", m).onclick = () => {
    body.querySelectorAll("[data-xv]").forEach((i) => {
      const s = num(i.dataset.sg);
      if (s) i.value = mIn(s);
    });
    tot();
  };
  $("[data-xclr]", m).onclick = () => {
    body.querySelectorAll("[data-xv]").forEach((i) => (i.value = ""));
    tot();
  };
  $("[data-xok]", m).onclick = unaVez(async () => {
    const due = $("[data-xd]", m).value;
    if (!due) return toast(T("Elige la fecha de pago", "Pick a date"), 1);
    const nota = $("[data-xn]", m).value.trim();
    const sel = [...body.querySelectorAll("tr")]
      .map((tr) => ({
        r: emp.find((x) => x.id === tr.dataset.xr),
        v: num($("[data-xv]", tr).value),
        on: $("[data-xc]", tr).checked,
      }))
      .filter((x) => x.on && x.v > 0);
    if (!sel.length)
      return toast(
        T(
          "Escribe el valor de al menos una persona",
          "Enter at least one amount",
        ),
        1,
      );
    if (
      !(await confirmBox(
        T(
          `¿Registrar <b>${esc(tipo)}</b> para <b>${sel.length}</b> persona(s) por <b>${money(sel.reduce((s, x) => s + x.v, 0))}</b>, a pagar el <b>${fd(due)}</b>?`,
          "Confirm?",
        ),
      ))
    )
      return;
    $("[data-xok]", m).disabled = true;
    let ok = 0;
    for (const x of sel) {
      const d = Object.assign({}, x.r.data);
      d.extras = (Array.isArray(d.extras) ? d.extras : []).concat({
        id: Math.random().toString(36).slice(2, 9),
        tipo,
        valor: x.v,
        due,
        nota,
        by: S.me.email,
        at: new Date().toISOString(),
      });
      try {
        await saveRec("pagos", x.r, d, null, null);
        ok++;
      } catch (err) {
        toast(errMsg(err), 1);
      }
    }
    m.remove();
    toast(`${ok} ${T("pago(s) extra registrados", "extra payment(s) saved")}`);
    st.ym = due.slice(0, 7);
    st.e = "ext";
    computeAlerts();
    done();
  });
}

async function pgxEdit(r, x, paidInfo, done) {
  const d = r.data;
  const res = await rcPrompt(
    T("Pago extra · ", "Extra payment · ") + (d.empresa || ""),
    [
      {
        k: "info",
        l: T("Tipo", "Type"),
        v:
          esc(x.tipo) +
          (paidInfo
            ? ` · <b style="color:var(--green)">${T("Pagado", "Paid")} ${fd(paidInfo.fecha)}</b>`
            : ""),
      },
      { k: "v", l: T("Valor", "Amount"), t: "money", v: mIn(x.valor) },
      {
        k: "f",
        l: T("Fecha de pago", "Payment date"),
        t: "date",
        v: x.due,
      },
      { k: "n", l: T("Nota", "Note"), v: x.nota || "" },
    ],
    T("Guardar cambios", "Save"),
  );
  if (!res) return;
  const v = num(res.v);
  if (v <= 0)
    return toast(
      T(
        "El valor debe ser mayor a cero. Para quitarlo usa “Eliminar”.",
        "Amount must be > 0",
      ),
      1,
    );
  if (paidInfo && String(res.f).slice(0, 7) !== String(x.due).slice(0, 7))
    return toast(
      T(
        "Este pago ya está marcado como pagado: no se puede mover a otro mes. Márcalo como pendiente primero.",
        "Already paid: cannot move month",
      ),
      1,
    );
  const nd = Object.assign({}, d);
  nd.extras = (d.extras || []).map((y) =>
    y.id === x.id
      ? Object.assign({}, y, {
          valor: v,
          due: res.f || y.due,
          nota: res.n || "",
        })
      : y,
  );
  if (String(res.f).slice(0, 7) !== String(x.due).slice(0, 7) && nd.paid) {
    nd.paid = Object.assign({}, nd.paid);
    delete nd.paid[String(x.due).slice(0, 7) + "-X-" + x.id];
  }
  await saveRec("pagos", r, nd, null, null);
  toast(T("Pago extra actualizado", "Updated"));
  done();
}

async function pgxDel(r, x, done) {
  if (
    !(await confirmBox(
      T(
        `¿Eliminar el pago extra <b>${esc(x.tipo)}</b> de <b>${esc(r.data.empresa)}</b> por ${money(x.valor)}?`,
        "Delete extra payment?",
      ),
    ))
  )
    return;
  const nd = Object.assign({}, r.data);
  nd.extras = (r.data.extras || []).filter((y) => y.id !== x.id);
  if (nd.paid) {
    nd.paid = Object.assign({}, nd.paid);
    delete nd.paid[String(x.due).slice(0, 7) + "-X-" + x.id];
  }
  await saveRec("pagos", r, nd, null, null);
  toast(T("Pago extra eliminado", "Deleted"));
  done();
}

async function viewPagos(el) {
  const ps = await load("pagos");
  const st = S.params.pg || (S.params.pg = { ym: curYM() });
  st.g = st.g || "";
  st.c = st.c || "";
  st.q = st.q || "";
  st.e = st.e || "";
  st.sel = st.sel || [];
  const ym = st.ym;
  const td = today();
  const can = lvl("pagos") >= 2;
  const act = ps.filter((r) => r.data.activo !== "No");
  const q = norm(st.q);
  const base = act.filter(
    (r) =>
      msIs(st.g, r.data.grupoEmp || "General") &&
      msIs(st.c, r.data.concepto) &&
      (!q ||
        norm(
          [r.data.empresa, r.data.detalle, r.data.documento, r.data.banco].join(
            " ",
          ),
        ).includes(q)),
  );
  let items = [];
  for (const r of base) {
    const c0 = String(r.created_at || "").slice(0, 10);
    for (const z of pgDues(r.data, ym)) {
      const p = (r.data.paid || {})[z.k];
      if (!z.extra && c0 && z.due < c0 && !p) continue;
      items.push(
        Object.assign(z, {
          r,
          d: r.data,
          p,
          id: r.id + "|" + z.k,
          est: p ? "pag" : z.due < td ? "ven" : "pen",
        }),
      );
    }
  }
  const allI = items;
  const V = (x) => (x.p ? num(x.p.valor || x.valor) : x.valor);
  const sum = (a) => a.reduce((s, x) => s + V(x), 0);
  const tot = sum(allI),
    paidA = allI.filter((x) => x.p),
    paid = sum(paidA),
    venc = allI.filter((x) => x.est === "ven"),
    pend = allI.filter((x) => x.est === "pen"),
    ext = allI.filter((x) => x.extra),
    extP = ext.filter((x) => !x.p);
  const sem = pend.filter((x) => x.due <= addD(td, 7));
  const nom = allI
      .filter((x) => !x.extra && pgEsEmpleado(x.d))
      .reduce((s, x) => s + V(x), 0),
    ss = allI
      .filter((x) => x.d.concepto === "Seguridad social")
      .reduce((s, x) => s + V(x), 0);
  const nextQ = allI
    .filter((x) => !x.p && x.due >= td)
    .sort((a, b) => a.due.localeCompare(b.due))[0];
  if (st.e === "ext") items = items.filter((x) => x.extra);
  else if (st.e) items = items.filter((x) => x.est === st.e);
  st.sel = st.sel.filter((id) => items.some((x) => x.id === id));
  const GR = ["Rentals", "Compra", "Software", "General"];
  const GL = {
    Rentals: "CSF Rentals",
    Compra: "CSF Compra",
    Software: "Software",
    General: T("Gastos fijos generales", "General fixed costs"),
  };
  const M3 = (d) =>
    `${pd(d).getDate()} ${(S.lang === "en" ? MON : MES)[pd(d).getMonth()].slice(0, 3)}`;
  const EST = {
    pag: ["green", T("Pagado", "Paid")],
    pen: ["amber", T("Pendiente", "Pending")],
    ven: ["red", T("Vencido", "Overdue")],
  };
  const P = (c, txt, tab) =>
    `<span class="pill" style="background:${c}1a;color:${c};border-color:${c}55;cursor:pointer" data-e="${tab}">${txt}</span>`;
  const NP = (n) =>
    `${n} ${n === 1 ? T("pago", "payment") : T("pagos", "payments")}`;
  let h = `<div class="ctw"><div class="hero"><h2>${T("Pagos mensuales y nómina", "Monthly payments & payroll")}</h2><p>${T("Pagos fijos de cada mes, nómina quincenal y pagos extra eventuales como primas, vacaciones o bonificaciones, cada uno con su propio valor.", "Fixed monthly payments, payroll and occasional extra payments.")}</p>
   <div class="hact"><button class="btn sm ghost2" data-m="-1">‹</button><input type="month" data-ym value="${ym}" style="border:0;border-radius:8px;padding:6px 10px;font-weight:700;color:#0b0b0b;background:#fff;color-scheme:light;min-width:170px"><button class="btn sm ghost2" data-m="1">›</button>${ym !== curYM() ? `<button class="btn sm ghost2" data-hoy>${T("Mes actual", "This month")}</button>` : ""}<span style="flex:1"></span>${can ? `<button class="btn ghost2" data-xbulk>${ic("plus", 16)} ${T("Pagos extra (primas…)", "Extra payments")}</button><button class="btn pri" data-new>${ic("plus", 16)} ${T("Nuevo pago", "New payment")}</button>` : ""}</div></div>
   ${venc.length || sem.length || extP.length ? `<div class="card pad" style="margin-bottom:12px;border-left:4px solid #d3121b;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><b style="font:800 14px var(--fd)">${T("Para atender", "To follow up")}</b>${venc.length ? P("#d3121b", `${venc.length} ${venc.length === 1 ? T("vencido", "overdue") : T("vencidos", "overdue")} · ${money(sum(venc))}`, "ven") : ""}${sem.length ? P("#965900", `${sem.length} ${T("vencen en los próximos 7 días", "due within 7 days")} · ${money(sum(sem))}`, "pen") : ""}${extP.length ? P("#6743f7", `${extP.length} ${T("pagos extra por pagar", "extra payments pending")} · ${money(sum(extP))}`, "ext") : ""}</div>` : ""}
   <div class="kp">${[
     [
       T("Total del mes", "Month total"),
       money(tot),
       "#0b0b0b",
       "",
       `${T("Nómina", "Payroll")} ${money(nom)}`,
     ],
     [
       T("Pagado", "Paid"),
       money(paid),
       "#147645",
       "pag",
       `${paidA.length} / ${allI.length} ${T("pagos", "payments")}`,
     ],
     [
       T("Próximos a pagar", "Upcoming"),
       money(sum(pend)),
       "#955b00",
       "pen",
       NP(pend.length),
     ],
     [
       T("Vencidos", "Overdue"),
       money(sum(venc)),
       "#d3121b",
       "ven",
       NP(venc.length),
     ],
     [
       T("Pagos extra del mes", "Extra payments"),
       money(sum(ext)),
       "#6743f7",
       "ext",
       `${ext.length} · ${extP.length} ${T("por pagar", "pending")}`,
     ],
     [
       T("Próximo pago", "Next payment"),
       nextQ ? fd(nextQ.due) : "—",
       "#2463ce",
       "pen",
       nextQ
         ? money(
             allI
               .filter((x) => !x.p && x.due === nextQ.due)
               .reduce((s, x) => s + V(x), 0),
           )
         : "",
     ],
   ]
     .map(
       ([l, n, c, tab, s]) =>
         `<div data-e="${tab}"><div class="n" style="color:${c};font-size:${String(n).length > 11 ? "18px" : "22px"}">${n}</div><div class="l"><span class="dot" style="background:${c}"></span>${l}</div><div class="small muted" style="margin-top:2px">${s}</div></div>`,
     )
     .join("")}</div>
   <div class="nav">${[
     ["", T("Todos", "All"), allI.length, ""],
     ["pen", T("Próximos a pagar", "Upcoming"), pend.length, "#955b00"],
     ["ven", T("Vencidos", "Overdue"), venc.length, "#d3121b"],
     ["ext", T("Pagos extra", "Extra payments"), ext.length, "#6743f7"],
     ["pag", T("Pagados", "Paid"), paidA.length, "#147645"],
   ]
     .map(
       ([k, l, n, c]) =>
         `<button data-e="${k}" class="${st.e === k ? "on" : ""}">${c ? `<span class="dot" style="background:${c};display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px"></span>` : ""}${l} <span class="muted" style="font-weight:600">${n}</span></button>`,
     )
     .join("")}</div>`;
  if (st.e === "ext") {
    const y = ym.slice(0, 4);
    const byM = {};
    for (const r of base)
      for (const x of r.data.extras || [])
        if (String(x.due).startsWith(y)) {
          const k = String(x.due).slice(0, 7);
          byM[k] = byM[k] || { t: 0, n: 0, p: 0 };
          byM[k].t += num(x.valor);
          byM[k].n++;
          if ((r.data.paid || {})[k + "-X-" + x.id]) byM[k].p += num(x.valor);
        }
    const tY = Object.values(byM).reduce((s, v) => s + v.t, 0);
    h += `<div class="card pad" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:baseline"><b style="font:800 15px var(--fd)">${T("Pagos extra del año", "Extra payments in")} ${y}</b><span class="small">${T("Total del año", "Year total")} <b>${money(tY)}</b></span></div>
     <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px;margin-top:10px">${Array.from(
       { length: 12 },
       (_, i) => {
         const k = `${y}-${pad(i + 1)}`,
           v = byM[k];
         return `<div data-gom="${k}" style="border:1px solid ${k === ym ? "#6743f7" : "var(--b)"};background:${k === ym ? "#6743f70d" : "#fff"};border-radius:10px;padding:8px 10px;cursor:pointer"><div class="small muted" style="text-transform:capitalize">${esc(monthName(k).split(" ")[0])}</div><div style="font-weight:800">${v ? money(v.t) : "—"}</div>${v ? `<div class="small ${v.p >= v.t ? "" : "muted"}" style="${v.p >= v.t ? "color:var(--green)" : ""}">${v.n} ${T("pagos", "payments")} · ${v.p >= v.t ? T("pagado", "paid") : money(v.t - v.p) + " " + T("pend.", "pend.")}</div>` : ""}</div>`;
       },
     ).join("")}</div>
     <div class="small muted" style="margin-top:10px">${T("Términos legales en Colombia", "Legal deadlines (Colombia)")}: ${T("prima de servicios a más tardar el 30 de junio y el 20 de diciembre · intereses a las cesantías al empleado a más tardar el 31 de enero · cesantías al fondo a más tardar el 14 de febrero.", "Bonus by Jun 30 and Dec 20 · severance interest by Jan 31 · severance by Feb 14.")}</div></div>`;
  }
  h += `<div class="toolbar"><div class="search">${ic("search")}<input data-q placeholder="${T("Buscar nombre, documento, banco…", "Search name, ID, bank…")}" value="${esc(st.q)}"></div><select data-g><option value="">${T("Todas las empresas", "All companies")}</option>${msOpt(st.g)}${GR.map((g) => `<option value="${g}" ${st.g === g ? "selected" : ""}>${GL[g]}</option>`).join("")}</select><select data-c><option value="">${T("Todo concepto", "All categories")}</option>${msOpt(st.c)}${[
    ...new Set(act.map((r) => r.data.concepto)),
  ]
    .sort()
    .map(
      (c) =>
        `<option ${st.c === c ? "selected" : ""} value="${esc(c)}">${esc(tr(c))}</option>`,
    )
    .join(
      "",
    )}</select><div class="sp"></div><span class="small muted">${T("Seg. social", "Soc. security")} ${money(ss)}</span></div>
  <div data-bbar></div>`;
  if (!items.length)
    h += `<div class="card empty"><h3>${st.e === "ext" ? T("No hay pagos extra en ", "No extra payments in ") + esc(monthName(ym)) : T("No hay pagos con este filtro", "No payments match")}</h3>${st.e === "ext" && can ? `<p><button class="btn pri" data-xbulk>${ic("plus", 16)} ${T("Registrar pagos extra", "Record extra payments")}</button></p>` : ""}</div>`;
  for (const g of GR) {
    const gi = items.filter((x) => (x.d.grupoEmp || "General") === g);
    if (!gi.length) continue;
    const ord = { Salarios: 0, Honorarios: 1, "Seguridad social": 2 };
    gi.sort(
      (a, b) =>
        a.due.localeCompare(b.due) ||
        (ord[a.d.concepto] ?? 5) - (ord[b.d.concepto] ?? 5) ||
        (a.extra ? 1 : 0) - (b.extra ? 1 : 0) ||
        num(b.d.valor) - num(a.d.valor),
    );
    const sub = sum(gi),
      subP = sum(gi.filter((x) => x.p));
    h += `<div class="card pad" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap"><h3 style="margin:0">${esc(GL[g])} <span class="small muted" style="font-weight:500">· ${gi.length} ${T("pagos", "payments")}</span></h3><div class="small">${T("Total", "Total")} <b>${money(sub)}</b> · ${T("pagado", "paid")} <b style="color:var(--green)">${money(subP)}</b> · ${T("pendiente", "pending")} <b class="${sub - subP > 0 ? "r" : ""}">${money(sub - subP)}</b></div></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr>${can ? `<th style="width:34px"><input type="checkbox" data-allg="${g}" style="width:17px;height:17px;accent-color:var(--red)"></th>` : ""}<th>${T("Estado", "Status")}</th><th>${T("Vence", "Due")}</th><th>${T("Beneficiario", "Payee")}</th><th>${T("Concepto", "Category")}</th><th>${T("Pago", "Installment")}</th><th>${T("Banco / cuenta", "Bank / account")}</th><th class="num">${T("Valor", "Amount")}</th></tr></thead><tbody>${gi
      .map((x) => {
        const e = EST[x.est];
        const lim = x.extra ? pgxLimite(x.extra.tipo, x.due) : null;
        return `<tr data-id="${x.r.id}" data-iid="${x.id}"${x.extra ? ` data-xid="${x.extra.id}"` : ""} style="${st.sel.includes(x.id) ? "background:#fff7e6;" : x.extra ? "background:#6743f708;" : ""}">${can ? `<td><input type="checkbox" data-ck="${x.id}" ${st.sel.includes(x.id) ? "checked" : ""} style="width:17px;height:17px;accent-color:var(--red)"></td>` : ""}<td class="nw"><span class="pill ${e[0]}">${x.p ? "✓ " : ""}${e[1]}</span>${x.p ? `<div class="small muted">${fd(x.p.fecha)}${x.p.nota ? " · " + esc(x.p.nota) : ""}</div>` : ""}</td><td class="nw">${M3(x.due)}${x.dueOrig ? `<div class="small muted" title="${T("Se adelanta al día hábil anterior", "Moved to previous business day")}">${T("(el", "(the")} ${pd(x.dueOrig).getDate()} ${pd(x.dueOrig).getDay() === 0 ? T("es domingo)", "is Sunday)") : T("es festivo)", "is a holiday)")}</div>` : ""}${lim && !x.p ? `<div class="small ${x.due > lim ? "r" : "muted"}">${T("Término", "Deadline")} ${M3(lim)}</div>` : ""}</td><td><b>${esc(x.d.empresa)}</b><div class="small muted">${esc(x.d.documento || "")}</div></td><td>${esc(tr(x.d.concepto))}</td><td class="small">${x.extra ? `<span class="pill" style="background:#6743f71a;color:#6743f7;border-color:#6743f755">${T("Extra", "Extra")} · ${esc(x.lbl)}</span>${x.extra.nota ? `<div class="muted">${esc(x.extra.nota)}</div>` : ""}` : esc(x.lbl)}</td><td class="small">${esc(x.d.banco || x.d.medio || "")}${x.d.cuenta ? `<div class="muted">${esc(x.d.cuenta)}</div>` : ""}</td><td class="num b">${money(V(x))}${x.extra && can ? `<div><button type="button" class="lk small" data-xed="${x.id}">${T("Editar", "Edit")}</button>${!x.p ? ` · <button type="button" class="lk small r" data-xdel="${x.id}">${T("Eliminar", "Delete")}</button>` : ""}</div>` : ""}</td></tr>`;
      })
      .join(
        "",
      )}</tbody><tfoot><tr>${can ? "<td></td>" : ""}<td colspan="6">${T("Subtotal", "Subtotal")}</td><td class="num">${money(sub)}</td></tr></tfoot></table></div></div>`;
  }
  el.innerHTML = h + "</div>";
  const re = () => viewPagos(el);
  const drawBar = () => {
    const b = $("[data-bbar]", el);
    if (!b) return;
    const sel = items.filter((x) => st.sel.includes(x.id));
    b.innerHTML =
      can && sel.length
        ? `<div class="card pad" style="position:sticky;top:0;z-index:5;margin-bottom:10px;background:var(--black);color:#fff;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-color:#000"><b>${sel.length} ${T("seleccionado(s)", "selected")}</b><span class="small" style="opacity:.8">${money(sel.reduce((s, x) => s + x.valor, 0))}</span><div style="flex:1"></div><button class="btn sm pri" data-bpay>${ic("check", 14)} ${T("Marcar como pagado", "Mark as paid")}</button><button class="btn sm" data-bunpay>${T("Marcar como pendiente", "Mark as pending")}</button><button class="btn sm ghost" data-csel style="color:#fff">${T("Quitar selección", "Clear")}</button></div>`
        : "";
  };
  const mark = (id, on) => {
    const tr = el.querySelector(`tr[data-iid="${CSS.escape(id)}"]`);
    if (tr) {
      tr.style.background = on ? "#fff7e6" : "";
      const c = tr.querySelector("[data-ck]");
      if (c) c.checked = on;
    }
  };
  drawBar();
  const qi = $("[data-q]", el);
  if (qi)
    qi.oninput = debounce(() => {
      st.q = qi.value;
      re().then(() => {
        const n = $("[data-q]", el);
        n.focus();
        n.setSelectionRange(n.value.length, n.value.length);
      });
    }, 300);
  el.onchange = (e) => {
    const t = e.target;
    if (t.matches("[data-ck]")) {
      if (t.checked) st.sel.push(t.dataset.ck);
      else st.sel = st.sel.filter((x) => x !== t.dataset.ck);
      mark(t.dataset.ck, t.checked);
      return drawBar();
    }
    if (t.matches("[data-allg]")) {
      /* Solo la página visible: no se marca como pagado algo que no se está viendo */
      const ids = $$("tbody tr:not(.pag-off)", t.closest("table")).map(
        (tr) => tr.dataset.iid,
      );
      st.sel = t.checked
        ? [...new Set(st.sel.concat(ids))]
        : st.sel.filter((x) => !ids.includes(x));
      ids.forEach((id) => mark(id, t.checked));
      return drawBar();
    }
    if (t.matches("[data-ym]")) {
      st.ym = t.value || curYM();
      st.sel = [];
      re();
    }
    if (t.matches("[data-g]")) {
      st.g = t.value;
      re();
    }
    if (t.matches("[data-c]")) {
      st.c = t.value;
      re();
    }
  };
  const save = async (list, fn) => {
    const by = {};
    for (const x of list)
      (by[x.r.id] = by[x.r.id] || { r: x.r, ks: [] }).ks.push(x);
    let ok = 0;
    for (const { r, ks } of Object.values(by)) {
      const d = Object.assign({}, r.data);
      d.paid = Object.assign({}, d.paid || {});
      for (const x of ks) fn(d.paid, x);
      try {
        await saveRec("pagos", r, d, null, null);
        ok += ks.length;
      } catch (err) {
        toast(errMsg(err), 1);
      }
    }
    return ok;
  };
  el.onclick = async (e) => {
    if (e.target.closest("input[type=checkbox]")) return;
    const m = e.target.closest("[data-m]");
    if (m) {
      const d = pd(ym + "-01");
      d.setMonth(d.getMonth() + +m.dataset.m);
      st.ym = iso(d).slice(0, 7);
      st.sel = [];
      re();
      return;
    }
    if (e.target.closest("[data-hoy]")) {
      st.ym = curYM();
      st.sel = [];
      return re();
    }
    const gm = e.target.closest("[data-gom]");
    if (gm) {
      st.ym = gm.dataset.gom;
      st.sel = [];
      return re();
    }
    const te = e.target.closest("[data-e]");
    if (te) {
      st.e = te.dataset.e;
      re();
      return;
    }
    if (e.target.closest("[data-xbulk]")) return pgxBulk(ps, st, re);
    const xe = e.target.closest("[data-xed]"),
      xd = e.target.closest("[data-xdel]");
    if (xe || xd) {
      e.stopPropagation();
      const it = allI.find(
        (x) => x.id === (xe || xd).dataset[xe ? "xed" : "xdel"],
      );
      if (!it) return;
      return xe
        ? pgxEdit(it.r, it.extra, it.p, re)
        : pgxDel(it.r, it.extra, re);
    }
    if (e.target.closest("[data-new]")) return openForm("pagos", null);
    if (e.target.closest("[data-csel]")) {
      const o = st.sel;
      st.sel = [];
      o.forEach((id) => mark(id, false));
      return drawBar();
    }
    if (e.target.closest("[data-bpay]")) {
      const sel = items.filter((x) => st.sel.includes(x.id) && !x.p);
      if (!sel.length)
        return toast(
          T("Los seleccionados ya están pagados", "Already paid"),
          1,
        );
      const mm = modal(
        T("Registrar pagos", "Record payments"),
        `<div class="small muted" style="margin-bottom:8px">${sel.length} ${T("pagos por", "payments for")} <b>${money(sel.reduce((s, x) => s + x.valor, 0))}</b>. ${T("Cada uno se registra por su valor.", "Each is recorded at its amount.")}</div><form class="form"><div class="f w3"><label>${T("Fecha de pago", "Payment date")}</label><input type="date" data-f value="${today()}"></div><div class="f w3"><label>${T("Comprobante / nota", "Receipt / note")}</label><input data-n placeholder="${T("Ej. Transferencia Bancolombia lote 15", "e.g. Bank batch")}"></div></form>`,
        {
          size: "sm",
          foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Marcar como pagado", "Mark as paid")}</button>`,
        },
      );
      $("[data-ok]", mm).onclick = unaVez(async () => {
        const f = $("[data-f]", mm).value || today(),
          n = $("[data-n]", mm).value;
        $("[data-ok]", mm).disabled = true;
        const ok = await save(sel, (pd2, x) => {
          pd2[x.k] = {
            fecha: f,
            valor: x.valor,
            nota: n,
            by: S.me.email,
          };
        });
        mm.remove();
        st.sel = [];
        toast(
          `${ok} ${T("pago(s) marcados como pagados", "payment(s) marked paid")}`,
        );
        re();
        computeAlerts();
      });
      return;
    }
    if (e.target.closest("[data-bunpay]")) {
      const sel = items.filter((x) => st.sel.includes(x.id) && x.p);
      if (!sel.length)
        return toast(
          T("Los seleccionados ya están pendientes", "Already pending"),
          1,
        );
      if (
        !(await confirmBox(
          T(
            `¿Marcar <b>${sel.length}</b> pago(s) como pendientes?`,
            `Mark ${sel.length} as pending?`,
          ),
        ))
      )
        return;
      const ok = await save(sel, (pd2, x) => {
        delete pd2[x.k];
      });
      st.sel = [];
      toast(`${ok} ${T("pago(s) marcados como pendientes", "marked pending")}`);
      re();
      computeAlerts();
      return;
    }
    const trr = e.target.closest("tr[data-id]");
    if (trr) {
      const it = allI.find((x) => x.id === trr.dataset.iid);
      if (it && it.extra && can) return pgxEdit(it.r, it.extra, it.p, re);
      showDetail(
        "pagos",
        ps.find((x) => x.id === trr.dataset.id),
      );
    }
  };
}

export {
  PGX_TIPOS,
  pgxLimite,
  pgxLimTxt,
  pgEsEmpleado,
  pgxSug,
  pgDues,
  pgxBulk,
  pgxEdit,
  pgxDel,
  viewPagos,
};
