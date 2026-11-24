import express from 'express';
import cors from 'cors';
import { existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname, resolve } from 'node:path';
import { DblpLocalStore } from './dblpLocal.js';

const app = express();
app.use(cors());
app.use(express.json());

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DBLP_DATA_DIR || join(__dirname, 'data');
// 前端静态产物目录（Electron 打包时注入，实现前后端同源）
const FRONTEND_DIST = process.env.DBLP_FRONTEND_DIST || null;

// 查找 dblp.xml / dblp.xml.gz
const CANDIDATES = [
  process.env.DBLP_XML_PATH,
  join(DATA_DIR, 'dblp.xml'),
  join(DATA_DIR, 'dblp.xml.gz'),
  join(DATA_DIR, 'dblp-2025-01-01.xml'),
  join(DATA_DIR, 'dblp-2025-01-01.xml.gz'),
].filter(Boolean);

const xmlPath = CANDIDATES.find((p) => existsSync(p));

const store = new DblpLocalStore(join(DATA_DIR, 'dblp_index.db'));
let ready = false;
let error = null;
let building = false;

async function ensureReady() {
  if (ready) return;
  if (building) return;
  building = true;
  try {
    // 打开数据库（会自动建表）
    store.open();
    // 已完整建好库则直接复用
    if (store.isBuilt()) {
      ready = true;
      console.log(`[server] 复用已有索引库，共 ${store.total} 条记录`);
      return;
    }
    // 需要建库
    if (!xmlPath) {
      error = `未找到本地 DBLP 数据，且尚未建立索引库。请将 dblp.xml.gz 或 dblp_index.db 放到数据目录：${DATA_DIR}（下载地址：https://dblp.uni-trier.de/xml/dblp.xml.gz），然后重启应用。`;
      return;
    }
    console.log(`[server] 首次建库：解析 ${xmlPath}（约需几分钟）...`);
    const t0 = Date.now();
    await store.build(xmlPath);
    ready = true;
    console.log(`[server] 建库完成，共 ${store.total} 条记录，耗时 ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  } catch (e) {
    error = `加载 DBLP 数据失败：${e.message}`;
    console.error('[server]', error);
  } finally {
    building = false;
  }
}

// ---------------- 路由 ----------------

app.get('/api/health', (_req, res) =>
  res.json({
    ok: true,
    dataSource: ready ? 'local-sqlite' : 'unavailable',
    indexReady: ready,
    indexError: ready ? null : error,
    total: ready ? store.total : 0,
    dataDir: DATA_DIR,
  }),
);

app.get('/api/meta', (_req, res) => {
  // 数据版本：优先用 XML 根元素 mdate，缺失则用数据文件修改时间
  const snapshot = store.meta.snapshotDate || dataFileMtime();
  res.json({
    indexReady: ready,
    total: ready ? store.total : 0,
    snapshotDate: snapshot,
    staleDays: staleDays(snapshot),
    dataDir: DATA_DIR,
  });
});

function dataFileMtime() {
  try {
    if (xmlPath && existsSync(xmlPath)) {
      const st = statSync(xmlPath);
      return st.mtime.toISOString().slice(0, 10);
    }
  } catch {
    /* ignore */
  }
  return null;
}

function staleDays(mdate) {
  if (!mdate) return null;
  const d = new Date(mdate);
  if (isNaN(d.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24)));
}

app.get('/api/search', async (req, res) => {
  if (!ready) {
    if (building) return res.status(503).json({ error: '正在建立索引，请稍候...' });
    return res.status(503).json({ error: error ?? '数据源未就绪' });
  }
  const q = String(req.query.q ?? '').trim();
  if (!q) return res.status(400).json({ error: '缺少查询参数 q' });
  const offset = Math.max(0, parseInt(String(req.query.offset ?? '0'), 10) || 0);
  const limit = Math.min(1000, Math.max(1, parseInt(String(req.query.limit ?? '30'), 10) || 30));

  const { total, hits } = store.search(q, limit, offset);
  res.json({ total, hits });
});

app.get('/api/bibtex/:key(*)', async (req, res) => {
  if (!ready) {
    if (building) return res.status(503).json({ error: '正在建立索引，请稍候...' });
    return res.status(503).json({ error: error ?? '数据源未就绪' });
  }
  const key = req.params.key;
  const bibtex = store.toBibtex(key);
  if (!bibtex) return res.status(404).json({ error: `未找到记录：${key}` });
  res.type('text/plain').send(bibtex);
});

// ---------------- 静态托管前端（Electron 打包时实现同源） ----------------
if (FRONTEND_DIST && existsSync(FRONTEND_DIST)) {
  app.use(express.static(FRONTEND_DIST));
  // SPA fallback：所有非 /api 路径回退到 index.html
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(join(FRONTEND_DIST, 'index.html'));
  });
}

const PORT = process.env.PORT || 8787;

export function startServer() {
  return new Promise((resolvePort) => {
    const server = app.listen(PORT, () => {
      console.log(`[server] listening on http://localhost:${PORT}`);
      ensureReady();
      resolvePort(server);
    });
  });
}

// 直接运行时（node index.js）自动启动
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer();
}
