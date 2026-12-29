/* Modo local (npm run dev:local): la aplicación usa un Supabase en memoria con datos ficticios.
   Solo existe en el servidor de desarrollo; nunca entra en dist/ ni toca la base real. */
import { createBackend } from "../tests/support/backend.js";
import { agregarDatosMasivos } from "./demo-datos.js";

const PATH = "/__supabase";
const EMAIL = "demo@csf.local";
const PASSWORD = "demo1234";

export function demoServer() {
  return {
    name: "csf-demo-server",
    apply: "serve",
    transform(code, id) {
      if (!id.replaceAll("\\", "/").endsWith("/src/core/config.js")) return;
      const out = code.replace(
        /const SB_URL = "[^"]+"/,
        `const SB_URL = location.origin + "${PATH}"`,
      );
      /* Sin este reemplazo se escribiría en la base real: mejor no arrancar. */
      if (out === code) throw new Error("Modo local: no se encontró SB_URL");
      return out;
    },
    transformIndexHtml(html) {
      return html.replace(
        "</body>",
        `<div style="position:fixed;left:50%;bottom:0;transform:translateX(-50%);z-index:999;background:#e08a00;color:#000;padding:3px 12px;border-radius:8px 8px 0 0;font:600 12px sans-serif;pointer-events:none">MODO LOCAL · datos ficticios · ${EMAIL} / ${PASSWORD}</div></body>`,
      );
    },
    configureServer(server) {
      const { db, handle } = createBackend({
        now: new Date().toISOString(),
        accepts: ({ email, password }) =>
          email === EMAIL && password === PASSWORD,
      });
      agregarDatosMasivos(db);
      /* No hay tiempo real: se cierra la conexión y la aplicación sigue sin él. */
      server.httpServer?.on("upgrade", (req, socket) => {
        if (req.url.startsWith(PATH)) socket.destroy();
      });
      server.middlewares.use(PATH, async (req, res) => {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const isJson = (req.headers["content-type"] || "").includes("json");
        const text = Buffer.concat(chunks).toString();
        const { status, body } = handle({
          method: req.method,
          url: new URL(req.url, "http://localhost"),
          accept: req.headers.accept || "",
          body: isJson && text ? JSON.parse(text) : null,
        });
        res.statusCode = status;
        res.setHeader("content-type", "application/json");
        res.end(status === 204 ? undefined : JSON.stringify(body));
      });
      server.config.logger.info(
        `\n  Modo local con datos ficticios → ${EMAIL} / ${PASSWORD}\n`,
      );
    },
  };
}
