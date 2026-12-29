import { loadStaff } from "../../core/data.js";
import { L, T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { SEDES } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  $$,
  errMsg,
  esc,
  sedeN,
  toast,
  uid,
  unaVez,
} from "../../core/utils.js";
import { GASTO_EMPRESAS } from "../gastos/por-empresa.js";
import { modal } from "../../ui/modal.js";

/* ================= USUARIOS ================= */
const ROLES = {
  super: [
    "Super administrador",
    "Super admin",
    "Acceso total a todo el sistema.",
    "Full access to everything.",
  ],
  admin: [
    "Alto rango (consulta)",
    "Senior (read-only)",
    "Ve todos los módulos excepto préstamos y pagos mensuales; no edita salvo que se le dé permiso.",
    "Sees all modules except loans and monthly payments; no edits unless granted.",
  ],
  point: [
    "Administrador de punto",
    "Store manager",
    "Reservas, depósitos y control de motos; consulta taller, motos, multas, daños e ingresos.",
    "Bookings, deposits and service tickets; views shop, bikes, fines, damages and income.",
  ],
  mechanic: [
    "Mecánico",
    "Mechanic",
    "Solo la bitácora del taller interno y consumos de repuestos.",
    "Only the internal shop log and parts consumption.",
  ],
  sales: [
    "Comercial",
    "Sales",
    "Reservas, depósitos y ventas de inventario.",
    "Bookings, deposits and inventory sales.",
  ],
  staff: [
    "Personal (personalizado)",
    "Staff (custom)",
    "Sin accesos por defecto: asigna los módulos uno por uno (por ejemplo, asesores de multas o comercial Revcore).",
    "No default access: grant modules one by one (e.g. fines advisors or Revcore sales).",
  ],
};

const PERM_SEDE_MODS = [
  "motos",
  "reservas",
  "depositos",
  "control",
  "taller",
  "gastos",
  "ingresos",
  "multas",
  "danos",
  "caja",
  "inasistencias",
  "compraventa",
  "contratos",
  "inspecciones",
];

const MODLIST = [
  ["motos", ["Motos y hojas de vida", "Motorcycles"]],
  ["motos_priv", ["Precios de compra de motos", "Motorcycle purchase prices"]],
  ["reservas", ["Reservas", "Bookings"]],
  ["depositos", ["Depósitos", "Deposits"]],
  ["control", ["Registro y control de motos", "Service tickets"]],
  ["taller", ["Taller interno", "Internal shop"]],
  ["gastos", ["Gastos y costos", "Expenses"]],
  ["ingresos", ["Ventas e ingresos", "Sales & income"]],
  ["multas", ["Infracciones", "Traffic violations"]],
  ["danos", ["Daños de motos", "Damages"]],
  [
    "caja",
    [
      "Cajas menores (además, cada caja define quién la ve)",
      "Petty cash (each box also defines who sees it)",
    ],
  ],
  ["inversiones", ["Inversiones y cotizaciones", "Investments & quotes"]],
  ["compras", ["Pedidos de motos", "Motorcycle orders"]],
  ["inasistencias", ["Inasistencias", "Absences"]],
  [
    "compraventa",
    [
      "Compraventa (motos en venta, interesados y ventas)",
      "Dealership (bikes on sale, leads and sales)",
    ],
  ],
  ["revcore", ["Revcore", "Revcore"]],
  ["revcore_priv", ["Revcore: costos de compra", "Revcore: purchase costs"]],
  ["reportes", ["Reportes financieros", "Financial reports"]],
  ["tareas", ["Tareas y calendario", "Tasks & calendar"]],
];

const INVPERMS = [
  ["consume", ["Consumir repuestos", "Consume parts"]],
  ["sell", ["Vender artículos", "Sell items"]],
  ["receive", ["Ingresar mercancía", "Receive stock"]],
  ["transfer", ["Trasladar entre sedes", "Transfer between locations"]],
  ["adjust", ["Ajustar inventario", "Adjust stock"]],
  ["viewCost", ["Ver precios de compra", "See purchase cost"]],
  ["editCatalog", ["Editar catálogo y precios", "Edit catalog & prices"]],
  ["viewAll", ["Ver movimientos de todos", "See everyone’s movements"]],
  ["voidMv", ["Anular movimientos", "Void movements"]],
  ["manageUsers", ["Administrar usuarios", "Manage users"]],
];

async function viewUsuarios(el) {
  const { data, error } = await SB.from("staff").select("*").order("name");
  if (error) {
    el.innerHTML = `<div class="notice red">${esc(errMsg(error))}</div>`;
    return;
  }
  let h = `<div class="page-h"><div><p>${T("Cada persona entra con su correo empresarial. Solo los super administradores crean usuarios, asignan contraseñas y dan o quitan permisos. Estos usuarios son los mismos de la página de inventario.", "Everyone signs in with their company email. Only super admins create users, set passwords and grant or revoke permissions. These are the same users as the inventory page.")}</p></div><button class="btn pri" data-new>${ic("plus", 16)} ${T("Nuevo usuario", "New user")}</button></div>`;
  h += `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Nombre", "Name")}</th><th>${T("Correo", "Email")}</th><th>${T("Rol", "Role")}</th><th>${T("Sede", "Location")}</th><th>${T("Estado", "Status")}</th><th>${T("Permisos especiales", "Custom permissions")}</th></tr></thead><tbody>`;
  for (const s of data)
    h += `<tr data-e="${esc(s.email)}"><td><b>${esc(s.name + " " + s.last)}</b><div class="small muted">${esc(s.title || "")}</div></td><td class="small">${esc(s.email)}</td><td>${esc(ROLES[s.role] ? T(ROLES[s.role][0], ROLES[s.role][1]) : s.role)}</td><td>${s.loc === "ALL" ? T("Todas", "All") : sedeN(s.loc)}</td><td>${s.active ? `<span class="pill green">${T("Activo", "Active")}</span>` : `<span class="pill">${T("Inactivo", "Inactive")}</span>`}${s.must_change && s.active ? ` <span class="pill amber" title="${T("Debe cambiar su contraseña al entrar", "Must change password at sign-in")}">🔑</span>` : ""}</td><td class="small">${Object.keys(s.mods || {}).length + Object.keys(s.perms || {}).length || "—"}</td></tr>`;
  h += "</tbody></table></div>";
  el.innerHTML = h;
  el.onclick = (e) => {
    if (e.target.closest("[data-new]"))
      return userForm(null, () => viewUsuarios(el));
    const r = e.target.closest("tr[data-e]");
    if (r)
      userForm(
        data.find((x) => x.email === r.dataset.e),
        () => viewUsuarios(el),
      );
  };
}

function userForm(s, done) {
  const isNew = !s;
  s = s || {
    email: "",
    name: "",
    last: "",
    phone: "",
    title: "",
    role: "sales",
    loc: "MED",
    active: true,
    perms: {},
    mods: {},
  };
  const sel3 = (k, v) =>
    `<select data-mod="${k}"><option value="">${T("Según el rol", "By role")}</option><option value="none" ${v === "none" ? "selected" : ""}>${T("Sin acceso", "No access")}</option><option value="view" ${v === "view" ? "selected" : ""}>${T("Ver", "View")}</option><option value="edit" ${v === "edit" ? "selected" : ""}>${T("Ver y editar", "View & edit")}</option></select>`;
  const selSd = (k, v) =>
    `<select data-mod="${k}" data-msd><option value="">${T("= General", "= General")}</option><option value="none" ${v === "none" ? "selected" : ""}>${T("Sin acceso", "No access")}</option><option value="view" ${v === "view" ? "selected" : ""}>${T("Ver", "View")}</option><option value="edit" ${v === "edit" ? "selected" : ""}>${T("Ver y editar", "View & edit")}</option></select>`;
  const selP = (k, v) =>
    `<select data-perm="${k}"><option value="">${T("Según el rol", "By role")}</option><option value="1" ${v === true ? "selected" : ""}>${T("Sí", "Yes")}</option><option value="0" ${v === false ? "selected" : ""}>No</option></select>`;
  const h = `<form class="form"><div class="f w3"><label>${T("Correo empresarial (usuario)", "Company email (username)")} *</label><input data-k="email" type="email" value="${esc(s.email)}" ${isNew ? "" : "readonly"}></div><div class="f w3"><label>${T("Cargo", "Job title")}</label><input data-k="title" value="${esc(s.title)}"></div>
  <div class="f"><label>${T("Nombres", "First name")} *</label><input data-k="name" value="${esc(s.name)}"></div><div class="f"><label>${T("Apellidos", "Last name")}</label><input data-k="last" value="${esc(s.last)}"></div><div class="f"><label>${T("Teléfono", "Phone")}</label><input data-k="phone" value="${esc(s.phone)}"></div>
  <div class="f w3"><label>${T("Rol", "Role")}</label><select data-k="role">${Object.entries(
    ROLES,
  )
    .map(
      ([k, v]) =>
        `<option value="${k}" ${s.role === k ? "selected" : ""}>${T(v[0], v[1])}</option>`,
    )
    .join("")}</select><div class="hint" data-rh></div></div>
  <div class="f"><label>${T("Sede", "Location")}</label><select data-k="loc"><option value="ALL" ${s.loc === "ALL" ? "selected" : ""}>${T("Todas", "All")}</option>${Object.entries(
    SEDES,
  )
    .map(
      ([k, v]) =>
        `<option value="${k}" ${s.loc === k ? "selected" : ""}>${v}</option>`,
    )
    .join(
      "",
    )}</select></div><div class="f"><label>${T("Estado", "Status")}</label><select data-k="active"><option value="1" ${s.active ? "selected" : ""}>${T("Activo", "Active")}</option><option value="0" ${!s.active ? "selected" : ""}>${T("Inactivo", "Inactive")}</option></select></div>
  <div class="fsec">${T("Contraseña", "Password")}</div><div class="f w3"><label>${isNew ? T("Contraseña temporal", "Temporary password") : T("Asignar nueva contraseña (opcional)", "Set a new password (optional)")}</label><input data-pw value="${isNew ? "CSF-" + uid().slice(0, 4) + Math.floor(10 + Math.random() * 89) : ""}"><div class="hint">${T("Al entrar por primera vez el sistema le pedirá cambiarla.", "The system will ask to change it at first sign-in.")}</div></div>
  <div class="fsec">${T("Permisos por módulo", "Module permissions")}</div><div class="f w6"><div class="notice blue" data-psnote style="margin:0 0 8px">${ic("info")}<div>${T("Con sede <b>Todas</b> puedes dar permisos distintos en cada sede. La columna <b>General</b> aplica a ambas; en Medellín o Bogotá elige un valor solo si esa sede debe ser diferente.", "With location All you can set different permissions per location.")}</div></div><div class="perm-grid" data-pgrid>${`<span class="small b">${T("Sección", "Section")}</span><span class="small b">${T("General", "General")}</span><span class="small b ps">Medellín</span><span class="small b ps">Bogotá</span>`}${MODLIST.map(([k, l]) => `<span>${esc(L(l))}</span>${sel3(k, (s.mods || {})[k])}${PERM_SEDE_MODS.includes(k) ? ["MED", "BOG"].map((sd) => `<span class="ps">${selSd(k + "@" + sd, (s.mods || {})[k + "@" + sd])}</span>`).join("") : '<span class="ps"></span><span class="ps"></span>'}`).join("")}</div><p class="small muted">${T("Préstamos, pagos mensuales y viajes empresariales son exclusivos del super administrador.", "Loans, monthly payments and business trips are super-admin only.")}</p></div>
  <div class="fsec">${T("Costos y gastos por empresa", "Expenses by company")}</div><div class="f w6"><div class="notice blue" style="margin:0 0 8px">${ic("info")}<div>${T("Define en qué empresas puede ver, registrar o editar costos y gastos. Aplica además del permiso de <b>Costos y gastos</b> y de la sede: por ejemplo, un usuario de Bogotá con permiso de gastos puede quedar con <b>CSF Rentals</b> en “Ver y editar” y <b>CSF Software</b> en “Sin acceso”.", "Choose per company. Applies on top of the Expenses and location permissions.")}</div></div><div class="perm-grid">${GASTO_EMPRESAS.map(
    (e) => {
      const v = (s.mods || {})["gastos#" + e.k];
      return `<span><b style="color:${e.c}">●</b> ${esc(e.k)}</span><select data-mod="gastos#${esc(e.k)}"><option value="">${e.k === "CSF Rentals" ? T("Igual que Costos y gastos", "Same as Expenses") : T("Sin acceso (predeterminado)", "No access (default)")}</option><option value="none" ${v === "none" ? "selected" : ""}>${T("Sin acceso", "No access")}</option><option value="view" ${v === "view" ? "selected" : ""}>${T("Ver", "View")}</option><option value="edit" ${v === "edit" ? "selected" : ""}>${T("Ver y editar", "View & edit")}</option></select>`;
    },
  ).join(
    "",
  )}</div><p class="small muted">${T("Los super administradores siempre tienen acceso a todas las empresas.", "Super admins always have access to all companies.")}</p></div>
  <div class="fsec">${T("Ventas e ingresos por empresa", "Income by company")}</div><div class="f w6"><div class="notice blue" style="margin:0 0 8px">${ic("info")}<div>${T("Define en qué empresas puede ver, registrar o editar ventas e ingresos. Aplica además del permiso de <b>Ventas e ingresos</b> y de la sede. Por defecto CSF Rentals sigue igual y CSF Software queda sin acceso.", "Per company, on top of the Income and location permissions.")}</div></div><div class="perm-grid">${GASTO_EMPRESAS.map(
    (e) => {
      const v = (s.mods || {})["ingresos#" + e.k];
      return `<span><b style="color:${e.c}">●</b> ${esc(e.k)}</span><select data-mod="ingresos#${esc(e.k)}"><option value="">${e.k === "CSF Rentals" ? T("Igual que Ventas e ingresos", "Same as Income") : T("Sin acceso (predeterminado)", "No access (default)")}</option><option value="none" ${v === "none" ? "selected" : ""}>${T("Sin acceso", "No access")}</option><option value="view" ${v === "view" ? "selected" : ""}>${T("Ver", "View")}</option><option value="edit" ${v === "edit" ? "selected" : ""}>${T("Ver y editar", "View & edit")}</option></select>`;
    },
  ).join("")}</div></div>
  <div class="fsec">${T("Clientes por empresa", "Customers by company")}</div><div class="f w6"><div class="notice blue" style="margin:0 0 8px">${ic("info")}<div>${T("Define de qué empresas puede ver, registrar o editar clientes y su base de datos (con sus ingresos, si además tiene ese permiso en Ventas e ingresos). Aplica además del permiso de <b>Clientes</b>. Por defecto CSF Rentals sigue igual y CSF Software queda sin acceso.", "Per company, on top of the Customers permission.")}</div></div><div class="perm-grid">${GASTO_EMPRESAS.map(
    (e) => {
      const v = (s.mods || {})["clientes#" + e.k];
      return `<span><b style="color:${e.c}">●</b> ${esc(e.k)}</span><select data-mod="clientes#${esc(e.k)}"><option value="">${e.k === "CSF Rentals" ? T("Igual que Clientes", "Same as Customers") : T("Sin acceso (predeterminado)", "No access (default)")}</option><option value="none" ${v === "none" ? "selected" : ""}>${T("Sin acceso", "No access")}</option><option value="view" ${v === "view" ? "selected" : ""}>${T("Ver", "View")}</option><option value="edit" ${v === "edit" ? "selected" : ""}>${T("Ver y editar", "View & edit")}</option></select>`;
    },
  ).join(
    "",
  )}</div><p class="small muted">${T("Los super administradores siempre tienen acceso a todas las empresas.", "Super admins always have access to all companies.")}</p></div>
  <div class="fsec">${T("Inventario general (repuestos, artículos y mobiliario)", "Parts & items inventory")}</div><div class="f w6"><div class="perm-grid">${INVPERMS.map(([k, l]) => `<span>${esc(L(l))}</span>${selP(k, (s.perms || {})[k])}`).join("")}</div></div></form>`;
  const m = modal(
    isNew ? T("Nuevo usuario", "New user") : esc(s.name + " " + s.last),
    h,
    {
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Guardar", "Save")}</button>`,
    },
  );
  const rh = () => {
    const r = $('[data-k="role"]', m).value;
    $("[data-rh]", m).textContent = T(ROLES[r][2], ROLES[r][3]);
    const multi = $('[data-k="loc"]', m).value === "ALL" && r !== "super";
    const g = $("[data-pgrid]", m);
    g.classList.toggle("multi", multi);
    $("[data-psnote]", m).style.display = multi ? "" : "none";
    g.querySelectorAll(".ps").forEach(
      (x) => (x.style.display = multi ? "" : "none"),
    );
  };
  $('[data-k="role"]', m).onchange = rh;
  $('[data-k="loc"]', m).addEventListener("change", rh);
  rh();
  let creado = false;
  $("[data-ok]", m).onclick = unaVez(async () => {
    const g = (k) => $(`[data-k="${k}"]`, m).value.trim();
    const email = g("email").toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
      return toast(T("Correo inválido", "Invalid email"), 1);
    if (!g("name"))
      return toast(T("El nombre es obligatorio", "Name is required"), 1);
    const mods = {};
    const multiS = g("loc") === "ALL" && g("role") !== "super";
    $$("[data-mod]", m).forEach((x) => {
      if (!x.value) return;
      if (x.hasAttribute("data-msd") && !multiS) return;
      mods[x.dataset.mod] = x.value;
    });
    const perms = {};
    $$("[data-perm]", m).forEach((x) => {
      if (x.value) perms[x.dataset.perm] = x.value === "1";
    });
    const row = {
      email,
      name: g("name"),
      last: g("last"),
      phone: g("phone"),
      title: g("title"),
      role: g("role"),
      loc: g("loc"),
      active: g("active") === "1",
      mods,
      perms,
    };
    if (isNew && !creado) {
      const { data: ya, error: e0 } = await SB.from("staff")
        .select("email")
        .eq("email", email)
        .maybeSingle();
      if (e0) return toast(errMsg(e0), 1);
      if (ya)
        return toast(
          T(
            "Ya existe un usuario con ese correo. Edítalo desde la lista: crearlo de nuevo le borraría sus permisos.",
            "A user with that email already exists. Edit it from the list.",
          ),
          1,
        );
    }
    const { error } = await SB.from("staff").upsert(row);
    if (error) return toast(errMsg(error), 1);
    creado = true;
    const pw = $("[data-pw]", m).value.trim();
    if (pw) {
      const { error: e2 } = await SB.rpc("asignar_acceso", {
        p_email: email,
        p_password: pw,
      });
      if (e2) return toast(errMsg(e2), 1);
    }
    m.remove();
    toast(T("Usuario guardado", "User saved"));
    await loadStaff();
    if (pw)
      modal(
        T("Acceso listo", "Access ready"),
        `<p>${T("Comparte estos datos con", "Share these details with")} <b>${esc(row.name)}</b>:</p><div class="card pad" style="font-size:15px;line-height:1.8"><div>${T("Página", "Site")}: <b>${esc(location.origin)}</b></div><div>${T("Usuario", "User")}: <b>${esc(email)}</b></div><div>${T("Contraseña temporal", "Temporary password")}: <b>${esc(pw)}</b></div></div><p class="small muted">${T("Al entrar se le pedirá crear su propia contraseña.", "They will be asked to create their own password at sign-in.")}</p>`,
        {
          size: "sm",
          foot: `<button class="btn pri" data-x>${T("Listo", "Done")}</button>`,
        },
      );
    done && done();
  });
}

export { ROLES, PERM_SEDE_MODS, MODLIST, INVPERMS, viewUsuarios, userForm };
