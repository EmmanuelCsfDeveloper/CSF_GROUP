const APP_VERSION = "2026.12.29-1530";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installAppVersion() {
  (function () {
    const show = () => {
      const me =
        document.querySelector(".me") || document.querySelector("#app aside");
      if (me && !document.querySelector("[data-ver]")) {
        const d = document.createElement("div");
        d.dataset.ver = 1;
        d.style.cssText = "font-size:10.5px;color:#888;padding:4px 14px 8px";
        d.textContent = "Versión " + APP_VERSION;
        (me.parentNode || me).appendChild(d);
      }
    };
    setTimeout(show, 3000);
    async function chk() {
      try {
        if (document.hidden) return;
        const r = await fetch(
          location.pathname.replace(/[^/]*$/, "") +
            "index.html?v=" +
            Date.now(),
          { cache: "no-store" },
        );
        if (!r.ok) return;
        const t = await r.text();
        const m = t.match(/const APP_VERSION='([^']+)'/);
        if (
          m &&
          m[1] !== APP_VERSION &&
          !document.querySelector("[data-newver]")
        ) {
          const b = document.createElement("div");
          b.dataset.newver = 1;
          b.style.cssText =
            "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:600;background:#111;color:#fff;padding:12px 16px;border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.3);display:flex;gap:12px;align-items:center;font:500 14px var(--fb)";
          b.innerHTML =
            'Hay una nueva versión del sistema disponible. <button style="background:#d3121b;color:#fff;border:0;border-radius:6px;padding:7px 12px;font-weight:700;cursor:pointer">Actualizar ahora</button>';
          b.querySelector("button").onclick = () => location.reload();
          document.body.appendChild(b);
        }
      } catch (_) {}
    }
    if (location.protocol.startsWith("http")) setInterval(chk, 180000);
  })();
}

export { APP_VERSION, installAppVersion };
