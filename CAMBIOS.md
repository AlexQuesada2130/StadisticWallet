# StadisticWallet — Migración a API real de Yahoo + sección "Aprende a Invertir"

Cambios aplicados respecto a la versión anterior (mock):

## 1. API real de Yahoo Finance vía proxy de Vite

- **`vite.config.js`** — Ahora monta dos middlewares de servidor:
  - `GET /api/yahoo/:symbol` → reenvía a `query1.finance.yahoo.com/v8/finance/chart/...` con cabeceras de navegador real (User-Agent Chrome, Referer y Origin de `finance.yahoo.com`, `Accept-Language` en español) y cachea cada símbolo durante **1 hora** en memoria.
  - `GET /api/news` → descarga los RSS de Rankia y El Economista, los parsea con `fast-xml-parser` (soporta RSS 2.0 y Atom), los une, ordena por fecha y cachea durante **15 minutos**.

- **`src/data.js`** — `fetchYahooSymbol()` ya no usa el mock: hace `fetch('/api/yahoo/SYMBOL')`. Si la API falla (por ejemplo Yahoo bloquea desde una IP de cloud), cae al mock automáticamente con un `console.warn` para que la app nunca se quede en blanco.

- **`adaptYahooToFund()` reforzado** — Yahoo NO devuelve `isin`, `ter`, `benchmark`, `holdings`, `replication`, etc. en el endpoint `chart`. Se añadió una tabla `STATIC_FUND_META` que rellena esos huecos por símbolo. También se manejan series con huecos (`null` en `adjclose`) y se cae al campo `close` cuando `adjclose` no llega.

## 2. Sección "Aprende a Invertir"

- **`src/trading-guide.jsx`** (nuevo) — Componente con dos pestañas:
  - **📖 Guía**: 5 acordeones con contenido estático en español sobre filosofía Boglehead, DCA, rebalanceo, fiscalidad española, e impacto del TER.
  - **📰 Noticias**: grid de tarjetas con artículos del RSS (Rankia + El Economista), filtrables por categoría (Todo / Fondos / Mercados / Indexados / Fiscalidad). Cada tarjeta enlaza al artículo original en una pestaña nueva.

- **`src/app.jsx`** — Importa `TradingGuide` y lo renderiza como nueva `<section>` después de la Watchlist.

## 3. Dependencia añadida

- `fast-xml-parser` en `devDependencies` (lo usa el middleware de Vite, así que no entra en el bundle del cliente).

## Cómo arrancarlo

```bash
npm install
npm run dev
```

Y abre `http://localhost:5173`.

Al primer arranque verás peticiones a `/api/yahoo/0P0000WAHE.IR` y `/api/yahoo/0P00018PHQ.IR` en la consola de Vite. Las siguientes navegaciones del mismo día devolverán `X-Cache: HIT` y serán instantáneas.

## Despliegue en producción

El proxy de Vite **sólo funciona en desarrollo**. Para deploy hay dos caminos:

- **Vercel**: crear `api/yahoo/[symbol].js` y `api/news.js` con el mismo código que va en `vite.config.js`, usando `export const config = { runtime: 'edge' }`. El frontend no cambia, sigue llamando a `/api/yahoo/...` y `/api/news`.
- **Servidor propio**: extraer la lógica del plugin `apiPlugin()` a un `server/proxy.js` con Express, y servir el `dist/` detrás del mismo origen (o configurar CORS para el dominio del frontend).

## Notas

- **Yahoo Finance** bloquea por IP a muchos hostings cloud (responde HTTP 403). Si pasa, verás el warning de fallback al mock en la consola del navegador. Desde una conexión doméstica española no debería pasar.
- **Rate limit** de Yahoo: 1 petición por símbolo cada hora gracias a la caché. Si tocas algo del proxy y necesitas invalidarla, reinicia `npm run dev`.
- **RSS legal**: tanto Rankia como El Economista publican feeds RSS abiertos pensados para ser consumidos por terceros. Se cita la fuente en cada tarjeta y el clic lleva al artículo original.
