const LS = (() => {
  const mem = {};
  let ok = false;
  try {
    const k = "__t";
    window.localStorage.setItem(k, "1");
    window.localStorage.removeItem(k);
    ok = true;
  } catch (e) {}
  return ok
    ? window.localStorage
    : {
        getItem: (k) => (k in mem ? mem[k] : null),
        setItem: (k, v) => {
          mem[k] = String(v);
        },
        removeItem: (k) => {
          delete mem[k];
        },
      };
})();

const SS = (() => {
  try {
    window.sessionStorage.setItem("__t", "1");
    return window.sessionStorage;
  } catch (e) {
    const m = {};
    return {
      getItem: (k) => m[k] ?? null,
      setItem: (k, v) => {
        m[k] = v;
      },
      removeItem: (k) => {
        delete m[k];
      },
    };
  }
})();

export { LS, SS };
