import { S } from "./state.js";

const modN = (m) =>
  m === "hv"
    ? "motos"
    : m === "cajas"
      ? "caja"
      : m === "viajegasto"
        ? "viajes"
        : m === "partes"
          ? "danos"
          : m === "cventa"
            ? "compraventa"
            : m;

const lvlSedeCtx = () =>
  S.sede && S.sede !== "ALL"
    ? S.sede
    : String(location.hash).startsWith("#reservas") &&
        S.params &&
        S.params.resV &&
        S.params.resV.sede
      ? S.params.resV.sede
      : "";

const lvlS = (m, sd) => {
  m = modN(m);
  const base = (S.me && S.me.mods && S.me.mods[m]) || 0;
  const MS = S.me && S.me.mods_sede;
  if (!MS || !sd || !MS[sd] || MS[sd][m] == null) return base;
  return MS[sd][m];
};

const lvl = (m) => {
  m = modN(m);
  const base = (S.me && S.me.mods && S.me.mods[m]) || 0;
  const MS = S.me && S.me.mods_sede;
  if (!MS) return base;
  const sd = lvlSedeCtx();
  if (sd && MS[sd] && MS[sd][m] != null) return MS[sd][m];
  const vs = Object.values(MS)
    .map((x) => x && x[m])
    .filter((v) => v != null);
  return vs.length ? Math.max(...vs) : base;
};

const can = (p) => !!(S.me && S.me.perms && S.me.perms[p]);

const isSuper = () => S.me && S.me.role === "super";

const myLoc = () => (S.me ? S.me.loc : "ALL");

export { modN, lvlSedeCtx, lvlS, lvl, can, isSuper, myLoc };
