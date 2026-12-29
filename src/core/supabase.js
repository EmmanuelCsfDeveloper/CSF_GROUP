import { SB_KEY, SB_URL } from "./config.js";
import { LS } from "./storage.js";

/* Consultas que solo leen aunque viajen como POST. */
const RPC_LECTURA =
  /\/rpc\/(whoami|staff_basic|motos_basic|motos_resumen|ultimo_cambio|actividad|compraventa_motos|compraventa_finanzas)\b/;

const RED = { escrituras: 0 };

/* Una lectura colgada se corta al minuto para poder reintentarla. Las escrituras nunca se cortan:
   podrían haberse guardado ya, y repetirlas crearía duplicados. */
function fetchSeguro(input, init = {}) {
  const metodo = (init.method || "GET").toUpperCase();
  const url = String((input && input.url) || input);
  if (metodo !== "GET" && metodo !== "HEAD" && !RPC_LECTURA.test(url)) {
    RED.escrituras++;
    return fetch(input, init).finally(() => RED.escrituras--);
  }
  if (init.signal) return fetch(input, init);
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 60000);
  return fetch(input, Object.assign({}, init, { signal: c.signal })).finally(
    () => clearTimeout(t),
  );
}

const SB = window.supabase.createClient(SB_URL, SB_KEY, {
  global: { fetch: fetchSeguro },
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storage: LS,
    storageKey: "csf-grupo-auth",
  },
});

export { SB, RED };
