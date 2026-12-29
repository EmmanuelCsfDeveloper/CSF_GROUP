import { createDatabase, NOW, USER } from "./fixtures.js";

const PROJECT = "https://xayixinrdkhwwdejholh.supabase.co";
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

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
  "access-control-expose-headers": "*",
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

/* Reemplaza todo el tráfico externo: ninguna prueba puede llegar al Supabase real. */
export async function mockSupabase(page, { me = SUPER, signedIn = true } = {}) {
  const db = createDatabase();
  const writes = [];
  const blocked = [];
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
    ultimo_cambio: () => ({ rec: { at: NOW, module: "motos" }, mov: null }),
    contrato_numero: () => "CSF-2001",
    actividad: () => [],
    compraventa_motos: () => [],
    compraventa_finanzas: () => [],
  };

  await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== PROJECT) {
      blocked.push(url.origin);
      return route.abort();
    }
    const method = req.method();
    if (method === "OPTIONS")
      return route.fulfill({ status: 204, headers: CORS });
    const json = (body, status = 200) =>
      route.fulfill({
        status,
        headers: CORS,
        contentType: "application/json",
        body: JSON.stringify(body ?? null),
      });
    const path = url.pathname;
    if (path.startsWith("/auth/v1/token")) {
      const { password } = req.postDataJSON();
      return password === "incorrecta"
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
    if (path.startsWith("/auth/v1/logout"))
      return route.fulfill({ status: 204, headers: CORS });
    if (path.startsWith("/storage/v1/")) return json([]);
    if (path.startsWith("/rest/v1/rpc/")) {
      const name = path.split("/").pop();
      if (!rpc[name]) writes.push(["rpc", name, req.postDataJSON()]);
      return json(rpc[name] ? rpc[name]() : null);
    }
    const table = path.replace("/rest/v1/", "");
    db[table] ||= [];
    const single = (req.headers().accept || "").includes("pgrst.object");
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
    writes.push([method, table, url.search, req.postDataJSON()]);
    if (method === "POST") {
      const rows = [].concat(req.postDataJSON()).map((r) => ({
        id: `nuevo-${++seq}`,
        created_at: NOW,
        updated_at: NOW,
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
    hit.forEach((r) => Object.assign(r, req.postDataJSON()));
    return reply(hit);
  });

  await page.routeWebSocket(/supabase\.co/, (ws) => {
    ws.onMessage((text) => {
      const m = JSON.parse(text);
      const changes = m.payload?.config?.postgres_changes || [];
      ws.send(
        JSON.stringify({
          topic: m.topic,
          ref: m.ref,
          event: "phx_reply",
          payload: {
            status: "ok",
            response: {
              postgres_changes: changes.map((c, i) => ({ id: i + 1, ...c })),
            },
          },
        }),
      );
    });
  });

  await page.clock.setFixedTime(new Date(NOW));
  await page.addInitScript(
    ([session]) => {
      if (session && !sessionStorage.getItem("__sembrado")) {
        localStorage.setItem("csf-grupo-auth", JSON.stringify(session));
        sessionStorage.setItem("__sembrado", "1");
      }
      let seed = 7;
      Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    },
    [signedIn ? SESSION : null],
  );
  return { db, writes, blocked };
}
