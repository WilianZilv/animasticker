const puppeteer = require('puppeteer');

const PUPPETEER_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-accelerated-2d-canvas',
  '--no-first-run',
  '--no-zygote',
  '--single-process',
  '--disable-gpu',
];

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// Worker pool
const workers = [];
const inUse = new Set();
const waiting = [];
const MAX_WORKERS = 3;

let poolReady = initPool();

async function initPool() {
  for (let i = 0; i < MAX_WORKERS; i++) {
    const browser = await createWorker();
    workers.push(browser);
  }
}

function removeFromPool(browser) {
  const idx = workers.indexOf(browser);
  if (idx >= 0) workers.splice(idx, 1);
  inUse.delete(browser);
}

async function createWorker() {
  const browser = await puppeteer.launch({
    headless: true,
    args: PUPPETEER_ARGS,
  });
  browser.on('disconnected', () => removeFromPool(browser));
  return browser;
}

async function getWorker() {
  await poolReady;

  const available = workers.find((b) => !inUse.has(b));
  if (available) {
    inUse.add(available);
    return available;
  }
  return new Promise((resolve) => {
    waiting.push(resolve);
  });
}

function releaseWorker(browser) {
  if (!browser || !browser.connected) {
    removeFromPool(browser);
    return;
  }
  inUse.delete(browser);
  if (waiting.length > 0) {
    const resolve = waiting.shift();
    inUse.add(browser);
    resolve(browser);
  }
}

/**
 * Identifica se a URL é do tipo vídeo (m367) ou áudio (m78)
 */
function parseInstagramMediaUrl(url) {
  if (!url.includes('.mp4?_nc_cat')) return null;
  const directUrl = url.split('&bytestart')[0];
  if (directUrl.includes('/m367')) return { type: 'video', url: directUrl };
  if (directUrl.includes('/m78')) return { type: 'audio', url: directUrl };
  if (directUrl.includes('/m86')) return { type: 'audio', url: directUrl };
  return null;
}

/**
 * Obtém as URLs diretas do vídeo e áudio do Instagram usando Puppeteer.
 * Usa pool de browsers para evitar launch a cada chamada.
 * - m367 = vídeo (geralmente o primeiro que chega)
 * - m78 = áudio
 *
 * @param {string} instagramUrl - URL do post/reel do Instagram
 * @param {number} timeoutMs - Timeout em ms para esperar o vídeo (default 20000)
 * @returns {Promise<{ videoUrl: string, audioUrl?: string }>} - URLs para download
 */
async function getInstagramVideoUrl(instagramUrl, timeoutMs = 20000) {
  const browser = await getWorker();
  let page = null;

  try {
    page = await browser.newPage();
    await page.setUserAgent(USER_AGENT);

    const result = { videoUrl: null, audioUrl: null };
    let resolved = false;

    const collectPromise = new Promise((resolve, reject) => {
      const doResolve = () => {
        if (resolved) return;
        resolved = true;
        resolve(result);
      };

      const timeout = setTimeout(() => {
        if (result.videoUrl) {
          doResolve();
        } else {
          reject(new Error('Timeout: não foi possível encontrar o vídeo no tempo limite'));
        }
      }, timeoutMs);

      page.on('request', (request) => {
        const parsed = parseInstagramMediaUrl(request.url());
        if (!parsed) return;
        if (parsed.type === 'video' && !result.videoUrl) {
          result.videoUrl = parsed.url;
        } else if (parsed.type === 'audio' && !result.audioUrl) {
          result.audioUrl = parsed.url;
        }
        if (result.videoUrl) {
          clearTimeout(timeout);
          const waitMs = result.audioUrl ? 0 : 500;
          setTimeout(doResolve, waitMs);
        }
      });
    });

    await page.goto(instagramUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await page.evaluate(() => window.scrollTo(0, 300));
    await new Promise((r) => setTimeout(r, 1500));

    const collected = await collectPromise;
    return collected;
  } finally {
    if (page) {
      await page.close().catch(() => {});
    }
    releaseWorker(browser);
  }
}

function ensurePoolReady() {
  return poolReady;
}

module.exports = { getInstagramVideoUrl, ensurePoolReady };
