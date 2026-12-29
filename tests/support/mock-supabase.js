import { createBackend, SESSION, SUPER } from "./backend.js";
import { NOW } from "./fixtures.js";

export { SUPER };

const PROJECT = "https://xayixinrdkhwwdejholh.supabase.co";
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
  "access-control-expose-headers": "*",
};

/* Reemplaza todo el tráfico externo: ninguna prueba puede llegar al Supabase real. */
export async function mockSupabase(page, { me = SUPER, signedIn = true } = {}) {
  const { db, writes, handle } = createBackend({
    me,
    accepts: ({ password }) => password !== "incorrecta",
  });
  const blocked = [];

  await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== PROJECT) {
      blocked.push(url.origin);
      return route.abort();
    }
    if (req.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers: CORS });
    const isJson = (req.headers()["content-type"] || "").includes("json");
    const { status, body } = handle({
      method: req.method(),
      url,
      accept: req.headers().accept || "",
      body: isJson ? req.postDataJSON() : null,
    });
    return status === 204
      ? route.fulfill({ status, headers: CORS })
      : route.fulfill({
          status,
          headers: CORS,
          contentType: "application/json",
          body: JSON.stringify(body),
        });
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
