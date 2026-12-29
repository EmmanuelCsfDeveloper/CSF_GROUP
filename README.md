# CSF Grupo · Sistema de gestión

Aplicación web (JavaScript sin framework + Supabase) compilada con Vite y publicada en Netlify.

## Uso

Requiere Node 22.12 o superior.

```bash
npm ci
npm run dev:local  # desarrollo con datos ficticios: demo@csf.local / demo1234
npm run dev        # desarrollo (se conecta al Supabase real)
npm run verify     # formato, lint, arquitectura, unitarias, build y revisión de dist/
npm run test:e2e   # pruebas en navegador sobre dist/, con Supabase simulado
```

Las pruebas en navegador necesitan `npx playwright install chromium`, o bien
`PW_CHANNEL=chrome` para usar el Chrome ya instalado.

## Estructura

| Carpeta         | Contenido                                                          |
| --------------- | ------------------------------------------------------------------ |
| `src/app/`      | Arranque, rutas, sesión, sincronización en vivo                    |
| `src/core/`     | Estado, datos, permisos, idioma, utilidades y registro de módulos  |
| `src/domain/`   | Reglas compartidas: estados, festivos, pagos, catálogos            |
| `src/ui/`       | Formularios, listados, modales, filtros                            |
| `src/services/` | Lectura de facturas y comprobantes                                 |
| `src/features/` | Una carpeta por sección del menú                                   |
| `src/legacy/`   | Versiones anteriores que ya no se usan; no llegan al paquete final |
| `src/styles/`   | CSS por secciones (el orden de `index.css` define la cascada)      |
| `public/`       | Archivos que se copian tal cual (íconos, manifiesto, supabase-js)  |

## Reglas

`npm run check:arch` las verifica:

1. **Un módulo solo declara.** Lo que tenga efectos (registrar en `MODS` o `ROUTES`, escuchar
   eventos) va en una función `install*`.
2. **`src/app/bootstrap.js` ejecuta los `install*` en orden, y el orden importa**: muchos amplían
   lo que dejó uno anterior. Los nuevos van al final.
3. **Sin `onclick="..."` en el HTML generado.** Los módulos no crean variables globales.

## Publicar

1. Actualiza `APP_VERSION` en `src/app/version.js`: así los usuarios con la página abierta ven el
   aviso de versión nueva.
2. Abre un pull request hacia `main` y espera el chequeo **Listo para producción**.
3. Al fusionar, Netlify compila con `npm run verify` y publica `dist/`. Si algo falla, no publica.

Para que el chequeo sea obligatorio: GitHub → Settings → Branches → regla para `main` → _Require
status checks_ → `Listo para producción`.

Si se publica a mano, se sube la carpeta `dist/` generada por `npm run build`, no la raíz.

## Comparar con una versión anterior

`npm run build && npm run test:parity` recorre todas las pantallas y botones en la versión
monolítica original (commit `402a085`) y en la actual, y exige el mismo resultado. Sirvió para
validar la refactorización; dejará de coincidir cuando se cambien pantallas a propósito.
