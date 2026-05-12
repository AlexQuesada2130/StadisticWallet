import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { XMLParser } from 'fast-xml-parser';

// ─────────────────────────────────────────────────────────────────────────
//  Caché en memoria para no saturar las fuentes externas.
//   - Yahoo Finance: 1 hora por símbolo
//   - RSS de noticias: 15 minutos (las noticias cambian más rápido)
// ─────────────────────────────────────────────────────────────────────────
const yahooCache = new Map();
const YAHOO_TTL_MS = 60 * 60 * 1000;

const newsCache = { ts: 0, data: null };
const NEWS_TTL_MS = 15 * 60 * 1000;

const RSS_FEEDS = [
  'https://www.rankia.com/feed',
  'https://www.eleconomista.es/rss/rss-seleccion-bolsa.php',
];

const xmlParser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_' });

// Plugin Vite que añade rutas de API personalizadas (Yahoo + News)
function apiPlugin() {
  return {
    name: 'stadistic-wallet-api',
    configureServer(server) {
      // ────────────── /api/yahoo/:symbol ──────────────
      server.middlewares.use('/api/yahoo/', async (req, res, next) => {
        try {
          // req.url empieza por '/SYMBOL' tras el prefijo
          const symbol = decodeURIComponent(
            (req.url || '').replace(/^\/+/, '').split(/[?#]/)[0]
          );
          if (!symbol) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ error: 'Símbolo no especificado' }));
          }

          // Caché
          const cached = yahooCache.get(symbol);
          if (cached && Date.now() - cached.ts < YAHOO_TTL_MS) {
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('X-Cache', 'HIT');
            return res.end(JSON.stringify(cached.data));
          }

          const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5y&interval=1mo&includePrePost=false`;
          const r = await fetch(url, {
            headers: {
              // Yahoo bloquea User-Agents "raros". Usamos uno de navegador real.
              'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              'Accept': 'application/json, text/plain, */*',
              'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
              'Referer': 'https://finance.yahoo.com/',
              'Origin': 'https://finance.yahoo.com',
            },
          });

          if (!r.ok) {
            res.statusCode = 502;
            res.setHeader('Content-Type', 'application/json');
            return res.end(JSON.stringify({ error: `Yahoo HTTP ${r.status}` }));
          }

          const data = await r.json();
          yahooCache.set(symbol, { data, ts: Date.now() });

          res.setHeader('Content-Type', 'application/json');
          res.setHeader('X-Cache', 'MISS');
          res.end(JSON.stringify(data));
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err?.message ?? 'Error desconocido' }));
        }
      });

      // ────────────── /api/news ──────────────
      server.middlewares.use('/api/news', async (req, res, next) => {
        // Sólo respondemos en la ruta exacta /api/news (no si hay subpaths)
        if (req.url && req.url !== '/' && !req.url.startsWith('/?')) {
          return next();
        }
        try {
          // Caché global
          if (newsCache.data && Date.now() - newsCache.ts < NEWS_TTL_MS) {
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('X-Cache', 'HIT');
            return res.end(JSON.stringify(newsCache.data));
          }

          const feeds = await Promise.allSettled(
            RSS_FEEDS.map(async (url) => {
              const r = await fetch(url, {
                headers: { 'User-Agent': 'Mozilla/5.0 (StadisticWallet RSS Reader)' },
              });
              if (!r.ok) throw new Error(`HTTP ${r.status} en ${url}`);
              const xml = await r.text();
              const parsed = xmlParser.parse(xml);

              // RSS 2.0 -> rss.channel.item ; Atom -> feed.entry
              const rawItems =
                parsed?.rss?.channel?.item ??
                parsed?.feed?.entry ??
                [];
              const items = Array.isArray(rawItems) ? rawItems : [rawItems];
              const host = new URL(url).hostname.replace(/^www\./, '');

              return items.slice(0, 12).map((item) => {
                // title
                const title =
                  typeof item.title === 'string'
                    ? item.title
                    : item.title?.['#text'] ?? '';
                // link (RSS: <link>texto</link> ; Atom: <link href="..."/>)
                let link = '';
                if (typeof item.link === 'string') link = item.link;
                else if (Array.isArray(item.link)) {
                  link = item.link[0]?.['@_href'] ?? item.link[0] ?? '';
                } else if (item.link?.['@_href']) {
                  link = item.link['@_href'];
                } else if (item.link?.['#text']) {
                  link = item.link['#text'];
                }
                // descripción / summary / content
                const summary =
                  (typeof item.description === 'string' ? item.description : item.description?.['#text']) ??
                  (typeof item.summary === 'string' ? item.summary : item.summary?.['#text']) ??
                  (typeof item['content:encoded'] === 'string' ? item['content:encoded'] : item['content:encoded']?.['#text']) ??
                  '';
                const pubDate = item.pubDate ?? item.updated ?? item.published ?? '';

                return {
                  title: String(title).trim(),
                  link: String(link).trim(),
                  summary: String(summary),
                  pubDate: String(pubDate),
                  source: host,
                };
              });
            })
          );

          const articles = feeds
            .filter((r) => r.status === 'fulfilled')
            .flatMap((r) => r.value)
            .filter((a) => a.title && a.link)
            .sort((a, b) => {
              const da = new Date(a.pubDate).getTime() || 0;
              const db = new Date(b.pubDate).getTime() || 0;
              return db - da;
            })
            .slice(0, 24);

          newsCache.data = articles;
          newsCache.ts = Date.now();

          res.setHeader('Content-Type', 'application/json');
          res.setHeader('X-Cache', 'MISS');
          res.end(JSON.stringify(articles));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err?.message ?? 'Error desconocido' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), apiPlugin()],
});
