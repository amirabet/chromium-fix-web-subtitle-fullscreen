// Subtítulos que desaparecen a pantalla completa (Chromium en Windows).
//
// Para añadir un servicio: añade su selector aquí y su dominio en manifest.json,
// pulsa "recargar" en chrome://extensions y recarga la pestaña del vídeo.

const SELECTORES = [
  ".atvwebplayersdk-captions-overlay",  // Prime Video (otra versión)
  ".atvwebplayersdk-captions-text",     // Prime Video (observado en el DOM)
  ".hive-subtitle-renderer-cue-window", // Disney+
  ".hive-subtitle-renderer-cue",        // Disney+
  ".dss-subtitle-renderer-cue",         // Disney+ (versión antigua)
  ".player-timedtext",                  // Netflix
  '[class*="CaptionWindow"]',           // HBO Max
  ".bmpui-ui-subtitle-overlay",         // Crunchyroll
  ".vp-captions",                       // Vimeo
];

// PLAN B, desactivado por defecto. Si en un servicio los subtítulos siguen
// desapareciendo, pon aquí su dominio y no hará falta conocer el selector.
// Ejemplo: const CAPA_GENERICA_EN = ["disneyplus.com", "filmin.es"];
const CAPA_GENERICA_EN = ["primevideo.com"];

const EFECTO = "brightness(1.000001)"; // visualmente imperceptible
const CSS = `${SELECTORES.join(",\n")} { backdrop-filter: ${EFECTO} !important; }`;

const usarCapa = CAPA_GENERICA_EN.some(
  (d) => location.hostname === d || location.hostname.endsWith("." + d)
);

console.info(
  `[Subtítulos a pantalla completa] Dominio detectado: ${location.hostname}. ` +
    `Método aplicado: CSS por selectores${usarCapa ? " y capa genérica" : ""}.`
);

const estilos = new WeakMap(); // documento o shadow root -> su <style>
let capa = null;
let capaActiva = false;

function inyectar(raiz) {
  let estilo = estilos.get(raiz);
  if (estilo?.isConnected) return;
  if (!estilo) {
    estilo = document.createElement("style");
    estilo.textContent = CSS;
    estilos.set(raiz, estilo);
  }
  (raiz === document ? document.documentElement : raiz).append(estilo);
}

// Aplica el estilo al documento y a todos los shadow roots (abiertos o cerrados).
// Devuelve true si encuentra algún vídeo cargado.
function recorrer(raiz) {
  inyectar(raiz);
  let hayVideo = false;
  for (const el of raiz.querySelectorAll("*")) {
    if (!(el instanceof HTMLElement)) continue;
    if (el instanceof HTMLVideoElement && el.readyState >= 2) hayVideo = true;
    const sombra = chrome.dom.openOrClosedShadowRoot(el);
    if (sombra && recorrer(sombra)) hayVideo = true;
  }
  return hayVideo;
}

// Capa transparente que cubre la página. No intercepta clics.
function actualizarCapa(hayVideo) {
  if (!hayVideo) {
    capa?.remove();
    capaActiva = false;
    return;
  }
  if (!capa) {
    capa = document.createElement("div");
    capa.popover = "manual";
    capa.setAttribute("aria-hidden", "true");
    capa.style.cssText =
      "position:fixed; inset:0; width:100vw; height:100vh; max-width:none;" +
      "max-height:none; margin:0; padding:0; border:0; overflow:hidden;" +
      `background:transparent; pointer-events:none; backdrop-filter:${EFECTO};`;
  }
  if (!capa.isConnected) document.documentElement.append(capa);
  if (!capa.matches(":popover-open")) capa.showPopover();
  if (!capaActiva) {
    console.info(
      `[Subtítulos a pantalla completa] Capa genérica aplicada en ${location.hostname}.`
    );
    capaActiva = true;
  }
}

function revisar() {
  const hayVideo = recorrer(document);
  if (usarCapa) actualizarCapa(hayVideo);
}

document.addEventListener("fullscreenchange", () => {
  // Reabrir la capa la coloca por encima del elemento a pantalla completa.
  if (capa?.matches(":popover-open")) capa.hidePopover();
  revisar();
});

revisar();
// Los reproductores se crean tarde y cambian sin recargar la página.
setInterval(() => {
  if (!document.hidden) revisar();
}, 1500);
