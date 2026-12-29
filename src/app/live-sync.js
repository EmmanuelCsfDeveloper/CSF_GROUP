import { ROUTES } from "./routes.js";
import { render } from "./shell.js";
import { load, loadCfg, loadMotos } from "../core/data.js";
import { T } from "../core/i18n.js";
import { S } from "../core/state.js";
import { SB } from "../core/supabase.js";
import { debounce } from "../core/utils.js";
import { computeAlerts } from "../features/alertas/index.js";

/* ===== Sincronización en vivo entre usuarios ===== */
const LIVE = {
  ch: null,
  ok: false,
  last: null,
  lastMov: null,
  pend: new Set(),
  retry: 0,
  seen: Date.now(),
};

function liveDot(state) {
  let d = document.querySelector("[data-live]");
  if (!d) {
    const bar = document.getElementById("top");
    if (!bar) return;
    d = document.createElement("span");
    d.dataset.live = 1;
    d.className = "livedot";
    d.style.cssText =
      "display:inline-flex;align-items:center;gap:6px;font:600 12px var(--fb);color:#666;margin-right:6px;white-space:nowrap";
    bar.insertBefore(d, document.getElementById("sedeSel") || bar.lastChild);
  }
  const c = { on: "#1a9b5a", sync: "#e08a00", off: "#d3121b" }[state];
  d.title =
    state === "on"
      ? T(
          "Conectado en tiempo real: los cambios de otros usuarios aparecen al instante",
          "Live: changes from others appear instantly",
        )
      : state === "sync"
        ? T("Reconectando…", "Reconnecting…")
        : T(
            "Sin conexión en tiempo real; se sincroniza cada pocos segundos",
            "Offline; syncing periodically",
          );
  d.innerHTML = `<span style="width:9px;height:9px;border-radius:50%;background:${c};box-shadow:0 0 0 3px ${c}33"></span>${state === "on" ? T("En vivo", "Live") : state === "sync" ? T("Sincronizando", "Syncing") : T("Reconectando", "Reconnecting")}`;
}

function liveApply(p) {
  const row = p.new && p.new.id ? p.new : null,
    old = p.old;
  const mod = (row && row.module) || (old && old.module);
  LIVE.seen = Date.now();
  /* Al eliminar solo llega el id, sin el módulo */
  if (!mod && p.eventType === "DELETE" && old && old.id) {
    for (const k in S.cache)
      if (
        Array.isArray(S.cache[k]) &&
        S.cache[k].some((x) => x.id === old.id)
      ) {
        S.cache[k] = S.cache[k].filter((x) => x.id !== old.id);
        if (k === "motos") loadMotos(true);
        liveQueue(k);
      }
    return;
  }
  /* Los registros muy grandes llegan sin su contenido: se piden completos */
  if (row && mod && !row.data) {
    if (S.cache[mod]) load(mod, true).then(() => liveQueue(mod));
    return;
  }
  if (mod) {
    if (S.cache[mod]) {
      if (p.eventType === "DELETE") {
        S.cache[mod] = S.cache[mod].filter((x) => x.id !== old.id);
      } else if (row) {
        const i = S.cache[mod].findIndex((x) => x.id === row.id);
        if (i >= 0) {
          /* Un aviso atrasado no debe pisar una versión más nueva */
          const a = Date.parse(S.cache[mod][i].updated_at),
            b = Date.parse(row.updated_at);
          if (!(a > b)) S.cache[mod][i] = row;
        } else S.cache[mod].unshift(row);
      }
    }
    if (mod === "motos" || mod === "motos_priv") {
      loadMotos(true);
      S._mres = null;
      S._cvFin = null;
      S._mpriv = null;
    }
    if (["ingresos", "gastos", "hv", "consumo_priv"].includes(mod))
      S._mres = null;
    if (mod === "cventa") S._cvFin = null;
    liveQueue(mod || "*");
  }
}

function liveQueue(mod) {
  LIVE.pend.add(mod);
  liveFlush();
}

const liveFlush = debounce(() => {
  if (document.querySelector(".ov,.drawer")) return;
  const mods = [...LIVE.pend];
  LIVE.pend.clear();
  const r = ROUTES[S.route];
  const rel =
    !r ||
    mods.includes("*") ||
    mods.some((m) => (r.mods || []).includes(m)) ||
    S.route === "inicio" ||
    (S.route === "taller" &&
      mods.some((m) => ["taller", "control"].includes(m))) ||
    (S.route === "motos" &&
      mods.some((m) => ["ingresos", "gastos", "hv"].includes(m))) ||
    (S.route === "inventario" && mods.includes("inventario")) ||
    (S.route === "clientes" && mods.includes("clientes"));
  if (rel) {
    const sc =
      document.querySelector("main") || document.scrollingElement || {};
    const y = sc.scrollTop;
    const ae = document.activeElement;
    const inTyping =
      ae &&
      ae.matches &&
      ae.matches("input,textarea,select") &&
      !ae.closest(".ov");
    if (inTyping) {
      LIVE.pend.add("*");
      return setTimeout(liveFlush, 2500);
    }
    Promise.resolve(render()).then(() => {
      try {
        sc.scrollTop = y;
      } catch (_) {}
    });
  }
  computeAlerts();
}, 500);

function startRealtime() {
  const previo = LIVE.ch;
  LIVE.ch = null;
  LIVE.ok = false;
  try {
    if (previo) SB.removeChannel(previo);
  } catch (_) {}
  liveDot("sync");
  const ch = SB.channel("csf-live-" + Math.random().toString(36).slice(2, 7))
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "records" },
      liveApply,
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "movements" },
      () => {
        LIVE.seen = Date.now();
        if (S.inv) S.inv.stale = true;
        liveQueue("inventario");
      },
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "products" },
      () => {
        if (S.inv) S.inv.stale = true;
        liveQueue("inventario");
      },
    )
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "config" },
      () => {
        loadCfg().then(() => liveQueue("*"));
      },
    );
  LIVE.ch = ch;
  ch.subscribe((status) => {
    /* El cierre de un canal ya reemplazado no significa que se perdió la conexión */
    if (LIVE.ch !== ch) return;
    if (status === "SUBSCRIBED") {
      LIVE.ok = true;
      LIVE.retry = 0;
      liveDot("on");
    } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
      LIVE.ok = false;
      liveDot("off");
      const w = Math.min(30000, 2000 * Math.pow(2, LIVE.retry++));
      setTimeout(() => {
        if (LIVE.ch === ch && !LIVE.ok && S.me) startRealtime();
      }, w);
    }
  });
}

/* Red de seguridad: si se pierde algún aviso en tiempo real, se detecta y se recarga solo */
async function liveCheck(full) {
  if (!S.me || (document.hidden && !full)) return;
  try {
    const { data } = await SB.rpc("ultimo_cambio");
    if (!data) return;
    const at = data.rec && data.rec.at,
      mv = data.mov;
    if (LIVE.last === null) {
      LIVE.last = at;
      LIVE.lastMov = mv;
      return;
    }
    const recCh = at && at !== LIVE.last,
      movCh = mv && mv !== LIVE.lastMov;
    LIVE.last = at;
    LIVE.lastMov = mv;
    if (full || recCh) {
      const r = ROUTES[S.route];
      const mods = new Set(
        [...((r && r.mods) || []), data.rec && data.rec.module].filter(Boolean),
      );
      await Promise.all(
        [...mods]
          .filter((m) => S.cache[m])
          .map((m) => load(m, true).catch(() => {})),
      );
      if (data.rec && data.rec.module === "motos") loadMotos(true);
      S._mres = null;
      liveQueue(full ? "*" : (data.rec && data.rec.module) || "*");
    }
    if (movCh && S.inv) {
      S.inv.stale = true;
      liveQueue("inventario");
    }
  } catch (_) {}
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installAppLiveSync() {
  new MutationObserver(() => {
    if (LIVE.pend.size && !document.querySelector(".ov,.drawer")) liveFlush();
  }).observe(document.body, { childList: true });

  setInterval(() => liveCheck(false), 15000);

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && S.me) {
      if (!LIVE.ok) startRealtime();
      liveCheck(true);
    }
  });

  window.addEventListener("online", () => {
    if (S.me) {
      startRealtime();
      liveCheck(true);
    }
  });

  window.addEventListener("focus", () => {
    if (S.me) liveCheck(false);
  });
}

export {
  LIVE,
  liveDot,
  liveApply,
  liveQueue,
  liveFlush,
  startRealtime,
  liveCheck,
  installAppLiveSync,
};
