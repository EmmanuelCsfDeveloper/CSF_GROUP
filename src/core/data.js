import { liveQueue } from "../app/live-sync.js";
import { pedir } from "./consultas.js";
import { T } from "./i18n.js";
import { lvl, lvlS } from "./permissions.js";
import { S } from "./state.js";
import { SB } from "./supabase.js";
import { errMsg, plateN, sedeN, toast } from "./utils.js";

/* ================= DATA LAYER ================= */
async function fetchAll(q) {
  let out = [],
    from = 0;
  const step = 1000;
  for (;;) {
    const { data, error } = await q().range(from, from + step - 1);
    if (error) throw error;
    out = out.concat(data);
    if (data.length < step) break;
    from += step;
  }
  if (out.length && out[0] && out[0].id !== undefined) {
    const seen = new Set();
    out = out.filter((r) => {
      if (seen.has(r.id)) return false;
      seen.add(r.id);
      return true;
    });
  }
  return out;
}

async function load(mod, force) {
  if (S.cache[mod] && !force) return S.cache[mod];
  if (S.loading[mod]) return S.loading[mod];
  if (lvl(mod) < 1) {
    S.cache[mod] = [];
    return [];
  }
  /* Si la consulta falla (red o tiempo de espera), se reintenta hasta 3 veces antes de avisar; nunca se muestra una sección vacía como si no tuviera datos */
  const q = () =>
    fetchAll(() =>
      SB.from("records")
        .select("*")
        .eq("module", mod)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false }),
    );
  const tryLoad = async () => {
    let err;
    for (let i = 0; i < 3; i++) {
      try {
        return await q();
      } catch (e) {
        err = e;
        await new Promise((r) => setTimeout(r, 800 * (i + 1)));
      }
    }
    throw err;
  };
  S.loading[mod] = tryLoad()
    .then((r) => {
      S.cache[mod] = r;
      delete S.loading[mod];
      delete S.loadErr[mod];
      return r;
    })
    .catch((e) => {
      delete S.loading[mod];
      S.loadErr[mod] = e;
      toast(
        T(
          "No se pudo cargar la información de esta sección. Revisa tu conexión y vuelve a intentarlo.",
          "Could not load this section. Check your connection and try again.",
        ) +
          " (" +
          errMsg(e) +
          ")",
        1,
      );
      return S.cache[mod] || [];
    });
  return S.loading[mod];
}

/* Pide varios módulos a la vez. Quien los use después con load() recibe la misma consulta, así que
   una pantalla que lee diez no espera diez viajes al servidor uno tras otro. */
function adelantarMods(mods) {
  for (const m of mods) if (lvl(m) >= 1) load(m);
}

/* Igual que load(mod, true), pero falla si no se pudo leer. Para procesos que comparan contra lo
   existente: con una lista vacía por error, importarían todo repetido. */
async function loadOrThrow(mod) {
  const r = await load(mod, true);
  if (S.loadErr[mod]) throw S.loadErr[mod];
  return r;
}

const bySede = (rows) =>
  S.sede === "ALL" ? rows : rows.filter((r) => !r.sede || r.sede === S.sede);

async function saveRec(mod, rec, data, sede, ref) {
  if (S.me && S.me.mods_sede && sede && lvlS(mod, sede) < 2) {
    const e = new Error(
      T(
        `Tu usuario no tiene permiso de edición en ${sedeN(sede)} para esta sección.`,
        `You don't have edit permission in ${sedeN(sede)} for this section.`,
      ),
    );
    toast(e.message, 1);
    throw e;
  }
  const payload = {
    module: mod,
    data,
    sede: sede || null,
    ref: ref ?? null,
  };
  let res;
  if (rec && rec.id) {
    res = await SB.from("records")
      .update(payload)
      .eq("id", rec.id)
      .select()
      .single();
  } else res = await SB.from("records").insert(payload).select().single();
  if (res.error) throw res.error;
  const row = res.data,
    arr = S.cache[mod];
  if (arr) {
    const i = arr.findIndex((x) => x.id === row.id);
    if (i >= 0) arr[i] = row;
    else arr.unshift(row);
  }
  return row;
}

async function delRec(mod, id) {
  const { error } = await SB.from("records").delete().eq("id", id);
  if (error) throw error;
  if (S.cache[mod]) S.cache[mod] = S.cache[mod].filter((x) => x.id !== id);
}

async function loadMotos(force) {
  if (S.motos.length && !force) return S.motos;
  const { data, error } = await pedir("motos");
  if (error) {
    toast(errMsg(error), 1);
    return S.motos;
  }
  S.motos = (data || []).sort(
    (a, b) =>
      (
        String(a.marca || "").toLowerCase() +
        " " +
        String(a.modelo || "").toLowerCase()
      ).localeCompare(
        String(b.marca || "").toLowerCase() +
          " " +
          String(b.modelo || "").toLowerCase(),
        "es",
        { numeric: true },
      ) || String(a.placa).localeCompare(String(b.placa)),
  );
  return S.motos;
}

const motoBy = (p) => S.motos.find((m) => m.placa === plateN(p));

async function loadStaff() {
  const { data, error } = await pedir("staff");
  if (error) return S.staff;
  S.staff = data || [];
  return S.staff;
}

const staffName = (e) => {
  if (!e) return "";
  const s = S.staff.find((x) => x.email === e);
  return s
    ? s.name
    : e === "carga-inicial" || e === "importacion"
      ? T("Importación", "Import")
      : e.split("@")[0];
};

async function loadCfg() {
  const { data, error } = await pedir("cfg");
  if (error) return S.cfg;
  S.cfg = (data && data.data) || {};
  S.cfgOk = true;
  return S.cfg;
}

async function saveCfg() {
  /* Guardar sin haber leído la configuración actual la reemplazaría por una vacía */
  if (!S.cfgOk)
    throw new Error(
      T(
        "La configuración actual no se pudo cargar, así que no se guardó nada. Recarga la página e inténtalo de nuevo.",
        "Current settings could not be loaded, so nothing was saved. Reload and try again.",
      ),
    );
  const { error } = await SB.from("config").upsert({
    id: "erp",
    data: S.cfg,
  });
  if (error) throw error;
}

/* realtime: ver Sincronización en vivo al final */
const liveRefresh = (m) => {
  try {
    liveQueue(m);
  } catch (_) {}
};

/* Permite que otro módulo envuelva delRec; quien lo importa ve siempre la versión vigente. */
function setDelRec(fn) {
  delRec = fn;
}

/* Permite que otro módulo envuelva saveRec; quien lo importa ve siempre la versión vigente. */
function setSaveRec(fn) {
  saveRec = fn;
}

export {
  fetchAll,
  load,
  adelantarMods,
  loadOrThrow,
  bySede,
  saveRec,
  delRec,
  loadMotos,
  motoBy,
  loadStaff,
  staffName,
  loadCfg,
  saveCfg,
  liveRefresh,
  setDelRec,
  setSaveRec,
};
