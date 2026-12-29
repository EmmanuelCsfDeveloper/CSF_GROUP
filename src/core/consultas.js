import { SB } from "./supabase.js";

/* Lo que la aplicación pide siempre al abrir. src/main.js lo adelanta mientras se descarga el
   resto del código, y quien lo necesita lo recoge aquí con pedir(). */
const CONSULTAS = {
  whoami: () => SB.rpc("whoami"),
  staff: () => SB.rpc("staff_basic"),
  motos: () => SB.rpc("motos_basic"),
  cfg: () => SB.from("config").select("*").eq("id", "erp").maybeSingle(),
  acks: (email) =>
    SB.from("records")
      .select("*")
      .eq("module", "ack")
      .eq("created_by", email)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(1000),
};

const adelantadas = new Map();

/* Cada respuesta adelantada sirve una sola vez, y si falló se consulta de nuevo. */
function pedir(k, ...a) {
  const p = adelantadas.get(k);
  adelantadas.delete(k);
  const consultar = () => CONSULTAS[k](...a);
  return p
    ? p.then((r) => (r.error ? consultar() : r), consultar)
    : consultar();
}

function adelantarConsultas() {
  const adelantar = (k, ...a) => {
    const p = Promise.resolve(CONSULTAS[k](...a));
    p.catch(() => {}); /* el error lo atiende pedir() */
    adelantadas.set(k, p);
    return p;
  };
  for (const k of ["staff", "motos", "cfg"]) adelantar(k);
  const yo = adelantar("whoami");
  yo.then(({ data }) => {
    /* Si ya la recogieron, la aplicación va adelante y pedirá el resto por su cuenta */
    if (data && adelantadas.get("whoami") === yo) adelantar("acks", data.email);
  }).catch(() => {});
}

/* Al volver al ingreso: el siguiente usuario no puede recibir datos pedidos por el anterior. */
const olvidarAdelantos = () => adelantadas.clear();

export { pedir, adelantarConsultas, olvidarAdelantos };
