/* CSS propio de la aplicación como texto, para las ventanas de impresión / PDF.
   En producción los estilos llegan en un archivo enlazado y en desarrollo en etiquetas
   <style>; document.styleSheets cubre ambos casos y respeta el orden de la cascada. */
export function documentCss() {
  return [...document.styleSheets]
    .map((sheet) => {
      try {
        return [...sheet.cssRules].map((r) => r.cssText).join("\n");
      } catch {
        return ""; /* hojas de otro origen (Google Fonts): el navegador no permite leerlas */
      }
    })
    .join("\n");
}
