import { createDatabase, NOW, USER } from "./fixtures.js";

const MODS =
  "motos motos_priv reservas depositos control taller gastos ingresos multas danos caja inversiones compras inasistencias compraventa revcore revcore_priv reportes tareas contratos inspecciones software prestamos pagos clientes viajes inventario fin_ajuste".split(
    " ",
  );
const PERMS =
  "consume sell receive transfer adjust viewCost editCatalog viewAll voidMv manageUsers".split(
    " ",
  );
export const SUPER = {
  ...USER,
  mods: Object.fromEntries(MODS.map((m) => [m, 3])),
  perms: Object.fromEntries(PERMS.map((p) => [p, true])),
};

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const exp = 4102444800;
export const SESSION = {
  access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "u1", exp, email: USER.email, role: "authenticated" })}.c2ln`,
  refresh_token: "refresh",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: exp,
  user: {
    id: "u1",
    aud: "authenticated",
    role: "authenticated",
    email: USER.email,
    app_metadata: {},
    user_metadata: {},
    created_at: NOW,
  },
};

function applyFilters(rows, params) {
  let out = rows;
  for (const [key, raw] of params) {
    if (
      ["select", "order", "offset", "limit", "on_conflict", "columns"].includes(
        key,
      )
    )
      continue;
    const value = (r) =>
      key.includes("->>")
        ? r[key.split("->>")[0]]?.[key.split("->>")[1]]
        : r[key];
    const [, op, arg] = raw.match(/^(\w+)\.(.*)$/s) || [];
    if (op === "eq") out = out.filter((r) => String(value(r)) === arg);
    else if (op === "neq") out = out.filter((r) => String(value(r)) !== arg);
    else if (op === "gte") out = out.filter((r) => String(value(r)) >= arg);
    else if (op === "lte") out = out.filter((r) => String(value(r)) <= arg);
    else if (op === "in") {
      const set = arg
        .slice(1, -1)
        .split(",")
        .map((s) => s.replace(/^"|"$/g, ""));
      out = out.filter((r) => set.includes(String(value(r))));
    }
  }
  const offset = +(params.get("offset") || 0);
  return out.slice(offset, offset + +(params.get("limit") || 1e9));
}

/* Supabase en memoria. Lo usan las pruebas (mock-supabase.js) y el modo local
   (scripts/demo-server.js). `handle` recibe una petición y devuelve { status, body }. */
export function createBackend({
  me = SUPER,
  now = NOW,
  accepts = () => true,
} = {}) {
  const db = createDatabase(now);
  const writes = [];
  let seq = 0;

  const rpc = {
    whoami: () => me,
    staff_basic: () =>
      db.staff.map((s) => ({
        email: s.email,
        name: s.name,
        role: s.role,
        loc: s.loc,
      })),
    motos_basic: () =>
      db.records
        .filter((r) => r.module === "motos")
        .map((r) => ({ id: r.id, sede: r.sede, ...r.data })),
    motos_resumen: () => [
      { placa: "AAA11A", ingresos: 900000, gastos: 119000 },
    ],
    ultimo_cambio: () => ({ rec: { at: now, module: "motos" }, mov: null }),
    tarea_hecha: ({ p_id, p_fecha }) => {
      const r = db.records.find((x) => x.id === p_id);
      const { [p_fecha]: hecha, ...done } = r.data.done || {};
      if (!hecha) done[p_fecha] = true;
      return (r.data = { ...r.data, done });
    },
    contrato_numero: () => "CSF-2001",
    actividad: () => [],
    compraventa_motos: () => [],
    compraventa_finanzas: () => [],
  };

  const json = (body, status = 200) => ({ status, body: body ?? null });

  function handle({ method, url, accept, body }) {
    const path = url.pathname;
    if (path.startsWith("/auth/v1/token")) {
      return !accepts(body)
        ? json(
            {
              error: "invalid_grant",
              error_description: "Invalid login credentials",
              msg: "Invalid login credentials",
            },
            400,
          )
        : json(SESSION);
    }
    if (path.startsWith("/auth/v1/user")) return json(SESSION.user);
    if (path.startsWith("/auth/v1/logout")) return { status: 204 };
    if (path.startsWith("/storage/v1/")) return json([]);
    if (path.startsWith("/rest/v1/rpc/")) {
      const name = path.split("/").pop();
      if (!rpc[name]) writes.push(["rpc", name, body]);
      return json(rpc[name] ? rpc[name](body) : null);
    }
    const table = path.replace("/rest/v1/", "");
    db[table] ||= [];
    const single = (accept || "").includes("pgrst.object");
    const reply = (rows, status) => {
      if (!single) return json(rows, status);
      return rows.length
        ? json(rows[0], status)
        : json(
            { code: "PGRST116", details: "0 rows", message: "no rows" },
            406,
          );
    };
    if (method === "GET")
      return reply(applyFilters(db[table], url.searchParams));
    writes.push([method, table, url.search, body]);
    if (method === "POST") {
      const rows = [].concat(body).map((r) => ({
        id: `nuevo-${++seq}`,
        created_at: now,
        updated_at: now,
        created_by: me.email,
        ...r,
      }));
      db[table] = [
        ...rows,
        ...db[table].filter((r) => !rows.some((n) => n.id === r.id)),
      ];
      return reply(rows, 201);
    }
    const hit = applyFilters(db[table], url.searchParams);
    if (method === "DELETE") {
      db[table] = db[table].filter((r) => !hit.includes(r));
      return reply(hit);
    }
    hit.forEach((r) => Object.assign(r, body));
    return reply(hit);
  }
  return { db, writes, handle };
}
