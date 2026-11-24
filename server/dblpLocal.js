// DBLP 本地数据层（SQLite + FTS5 版）：
// 流式解析 dblp.xml(.gz)，将记录写入磁盘 SQLite 并建 FTS5 全文索引。
// 首次建库后永久复用 dblp.db，内存占用可控，支持 880 万级记录。

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createGunzip } from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EventEmitter } from 'node:events';

const __dirname = dirname(fileURLToPath(import.meta.url));

// 已知的 publication 元素类型
const PUB_TYPES = new Set([
  'article', 'inproceedings', 'proceedings', 'incollection',
  'phdthesis', 'mastersthesis', 'book', 'www', 'data', 'informal',
]);

// 记录字段
const RECORD_FIELDS = [
  'author', 'editor', 'title', 'booktitle', 'journal', 'pages', 'year',
  'volume', 'number', 'publisher', 'school', 'address', 'series',
  'isbn', 'issn', 'doi', 'ee', 'url', 'month', 'note', 'chapter',
  'crossref',
];

const DEFAULT_DB_PATH = join(__dirname, 'data', 'dblp_index.db');

class DblpLocalStore extends EventEmitter {
  constructor(dbPath = DEFAULT_DB_PATH) {
    super();
    this.dbPath = dbPath;
    this.db = null;
    this.total = 0;
    this.meta = {
      snapshotDate: null,
      total: 0,
    };
  }

  /** 打开（或初始化）数据库 */
  open() {
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this._initSchema();
    const row = this.db.prepare('SELECT COUNT(*) AS c FROM pubs').get();
    this.total = row?.c ?? 0;
    const meta = this.db.prepare('SELECT * FROM meta').get();
    if (meta) this.meta.snapshotDate = meta.snapshot_date;
    this.meta.total = this.total;
  }

  _initSchema() {
    // 兼容旧版本：若存在 contentless 的 pubs_fts 表（content=''），先删除
    const oldFts = this.db
      .prepare("SELECT sql FROM sqlite_master WHERE name = 'pubs_fts'")
      .get();
    if (oldFts && oldFts.sql && oldFts.sql.includes("content=''")) {
      this.db.exec('DROP TABLE pubs_fts;');
    }
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS pubs (
        key TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        title TEXT,
        year INTEGER,
        venue TEXT,
        authors TEXT,
        editors TEXT,
        volume TEXT,
        number TEXT,
        pages TEXT,
        publisher TEXT,
        school TEXT,
        series TEXT,
        isbn TEXT,
        issn TEXT,
        doi TEXT,
        ee TEXT,
        url TEXT,
        crossref TEXT,
        raw TEXT
      );
      CREATE VIRTUAL TABLE IF NOT EXISTS pubs_fts USING fts5(
        title, authors, venue, key UNINDEXED
      );
      CREATE TABLE IF NOT EXISTS meta (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        snapshot_date TEXT,
        built_at TEXT
      );
    `);
    this.db.exec('CREATE INDEX IF NOT EXISTS idx_pubs_key ON pubs(key);');

    // 迁移：旧库缺少 crossref 列则补上
    try {
      const cols = this.db.prepare('PRAGMA table_info(pubs)').all();
      const hasCrossref = cols.some((c) => c.name === 'crossref');
      if (!hasCrossref) {
        this.db.exec('ALTER TABLE pubs ADD COLUMN crossref TEXT;');
      }
    } catch (e) {
      console.error('[schema] 迁移 crossref 列失败：', e.message);
    }
  }

  /** 判断数据库是否已完整建好（存在、记录数 > 0、且 meta 有 built_at） */
  isBuilt() {
    if (!existsSync(this.dbPath) || this.total <= 0) return false;
    try {
      const meta = this.db.prepare('SELECT built_at FROM meta WHERE id = 1').get();
      return !!meta?.built_at;
    } catch {
      return false;
    }
  }

  /**
   * 从 dblp.xml(.gz) 流式建库。会先删除旧数据再重建。
   */
  async build(xmlPath) {
    if (!existsSync(xmlPath)) throw new Error(`找不到 DBLP 数据文件：${xmlPath}`);

    this.db.exec('DELETE FROM pubs; DELETE FROM pubs_fts;');
    const insert = this.db.prepare(`
      INSERT INTO pubs (key, type, title, year, venue, authors, editors, volume,
        number, pages, publisher, school, series, isbn, issn, doi, ee, url, crossref, raw)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    `);
    const insertFts = this.db.prepare(
      'INSERT INTO pubs_fts (title, authors, venue, key) VALUES (?,?,?,?)'
    );

    const isGz = xmlPath.endsWith('.gz');
    let input = createReadStream(xmlPath);
    if (isGz) input = input.pipe(createGunzip());

    let snapshotDate = null;
    let buffer = '';
    let current = null; // { type, key, fields: Map<field, string[]> }
    let count = 0;
    let failed = 0;
    let batch = 0; // 当前事务内已写入条数
    const BATCH_SIZE = 5000;

    const commitBatch = () => {
      this.db.exec('COMMIT');
      batch = 0;
    };

    // 初始开启一个事务
    this.db.exec('BEGIN');

    const flush = () => {
      if (current && current.key) {
        const f = current.fields;
        const g = (name) => (f.get(name) ?? []).join(' ') || null;
        const g1 = (name) => (f.get(name) ?? [])[0] ?? null;
        const yearRaw = g1('year');
        const year = yearRaw ? parseInt(yearRaw, 10) : null;
        const title = g('title');
        const authors = (f.get('author') ?? []).join('\u0001') || null;
        const editors = (f.get('editor') ?? []).join('\u0001') || null;
        const venue = g1('journal') ?? g1('booktitle') ?? null;
        const crossref = g1('crossref');
        const raw = recordToBibtex(current);

        try {
          insert.run(
            current.key, current.type, title, year, venue, authors, editors,
            g1('volume'), g1('number'), g1('pages'), g('publisher'), g1('school'),
            g('series'), g('isbn'), g('issn'), g1('doi'), g1('ee'), g1('url'),
            crossref, raw,
          );
          insertFts.run(
            title ?? '',
            authors ? authors.replace(/\u0001/g, ' ') : '',
            venue ?? '',
            current.key,
          );
          count += 1;
          batch += 1;
          if (batch >= BATCH_SIZE) commitBatch(), this.db.exec('BEGIN');
        } catch (e) {
          failed += 1;
          if (failed <= 5) {
            console.error('[build] 记录写入失败', current.key, ':', e.message);
          }
        }
      }
      current = null;
    };

    for await (const chunk of input) {
      buffer += chunk.toString('utf8');
      if (!snapshotDate) {
        const m = buffer.match(/<dblp\s+[^>]*mdate="([^"]+)"/);
        if (m) snapshotDate = m[1];
      }
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        current = this._feedLine(current, line, flush);
      }
    }
    if (buffer) current = this._feedLine(current, buffer, flush);
    flush();
    // 提交最后一批
    if (batch > 0) commitBatch();

    // 第二阶段：解析 crossref，把父级 proceedings 的 editor/series/volume/publisher 等合并进子记录
    const resolved = this._resolveCrossrefs();

    this.db.prepare('DELETE FROM meta').run();
    this.db.prepare(
      'INSERT INTO meta (id, snapshot_date, built_at) VALUES (1, ?, ?)'
    ).run(snapshotDate, new Date().toISOString());

    this.total = count;
    this.meta.snapshotDate = snapshotDate;
    this.meta.total = count;
    this.emit('built', { total: count, failed, crossrefResolved: resolved });
  }

  _feedLine(current, line, flush) {
    const buf = line;
    // 开始标签：<type 任意属性 key="..." ...>，属性顺序任意
    const open = buf.match(/<(\w+)\s[^>]*\skey="([^"]+)"/) || buf.match(/<(\w+)\s+key="([^"]+)"/);
    if (open && PUB_TYPES.has(open[1])) {
      flush();
      return { type: open[1], key: open[2], fields: new Map() };
    }
    if (!current) return current;
    // 字段标签：支持带属性（如 <author orcid="...">）和无属性两种形式
    const fm =
      buf.match(/<(\w+)(?:\s[^>]*)?>([^<]*)<\/\1>/) ||
      buf.match(/<(\w+)\/>/);
    if (fm && RECORD_FIELDS.includes(fm[1])) {
      const value = (fm[2] ?? '').trim();
      if (value) {
        if (!current.fields.has(fm[1])) current.fields.set(fm[1], []);
        current.fields.get(fm[1]).push(value);
      }
      return current;
    }
    return current;
  }

  /**
   * 搜索：FTS5 全文匹配。
   * @param {string} query 支持 title: / author: 前缀与普通词
   */
  search(query, limit = 30, offset = 0) {
    const { titleTerms, authorTerms, plainTerms } = parseQuery(query);
    if (titleTerms.length === 0 && authorTerms.length === 0 && plainTerms.length === 0) {
      return { total: 0, hits: [] };
    }

    const conds = [];
    const matchArgs = [];
    if (plainTerms.length > 0) {
      conds.push('pubs_fts MATCH ?');
      matchArgs.push(plainTerms.map(escapeFts).join(' AND '));
    }
    if (titleTerms.length > 0) {
      conds.push('pubs_fts MATCH ?');
      matchArgs.push(titleTerms.map((t) => `title:${escapeFts(t)}`).join(' AND '));
    }
    if (authorTerms.length > 0) {
      conds.push('pubs_fts MATCH ?');
      matchArgs.push(authorTerms.map((t) => `authors:${escapeFts(t)}`).join(' AND '));
    }

    const cond = conds.join(' AND ');
    const totalRow = this.db
      .prepare(`SELECT COUNT(*) AS c FROM pubs_fts WHERE ${cond}`)
      .get(...matchArgs);
    const total = totalRow?.c ?? 0;

    const rows = this.db
      .prepare(
        `SELECT p.* FROM pubs p
         JOIN pubs_fts f ON f.key = p.key
         WHERE ${cond}
         ORDER BY p.year DESC
         LIMIT ? OFFSET ?`
      )
      .all(...matchArgs, limit, offset);

    const hits = rows.map((r) => rowToHit(r));
    return { total, hits };
  }

  /** 获取单条 BibTeX（动态修正 url/ee 映射：url 用 ee 内容填充） */
  toBibtex(key) {
    const row = this.db.prepare('SELECT raw FROM pubs WHERE key = ?').get(key);
    if (!row?.raw) return null;
    return normalizeUrlEe(row.raw);
  }

  /**
   * 第二阶段：解析 crossref。
   * DBLP 中 inproceedings/incollection 通过 <crossref> 指向父级 proceedings，
   * editor/series/volume/publisher/isbn 等字段存于父记录。这里把父记录字段合并进子记录并重写 raw。
   */
  _resolveCrossrefs() {
    const getParent = this.db.prepare(
      'SELECT title, venue, editors, volume, publisher, series, isbn FROM pubs WHERE key = ?'
    );
    const updateRaw = this.db.prepare('UPDATE pubs SET raw = ? WHERE key = ?');
    const countRow = this.db
      .prepare("SELECT COUNT(*) AS c FROM pubs WHERE crossref IS NOT NULL")
      .get();
    const total = countRow?.c ?? 0;

    let resolved = 0;
    const BATCH = 5000;
    const pageStmt = this.db.prepare(
      'SELECT key, type, venue, crossref, editors, volume, publisher, series, isbn, raw FROM pubs WHERE crossref IS NOT NULL LIMIT ? OFFSET ?'
    );

    for (let offset = 0; offset < total; offset += BATCH) {
      const rows = pageStmt.all(BATCH, offset);
      // node:sqlite 无 transaction() 方法，手动 BEGIN/COMMIT
      this.db.exec('BEGIN');
      try {
        for (const child of rows) {
          const parent = getParent.get(child.crossref ?? '');
          if (!parent) continue;
          // 合并：子记录缺失的字段从父记录补，并做值规范化
          const merged = {};
          for (const field of ['editors', 'volume', 'publisher', 'series', 'isbn']) {
            const raw = child[field] ?? parent[field] ?? null;
            merged[field] = normalizeMergedValue(field, raw);
          }
          // booktitle：优先用父 proceedings 的完整 title（会议全名）
          const booktitle = decodeHtmlEntities(parent.title) ?? child.venue ?? parent.venue ?? null;
          updateRaw.run(mergeIntoRaw(child.raw, merged, booktitle), child.key);
          resolved += 1;
        }
        this.db.exec('COMMIT');
      } catch (e) {
        this.db.exec('ROLLBACK');
        throw e;
      }
      if (offset + BATCH < total) {
        console.log(`[crossref] 已处理 ${Math.min(offset + BATCH, total)}/${total}`);
      }
    }
    return resolved;
  }
}

// 规范化合并字段的值：editors 用 and 连接，isbn 多值用逗号分隔
function normalizeMergedValue(field, raw) {
  if (!raw) return null;
  if (field === 'editors') {
    return decodeHtmlEntities(raw.split('\u0001').join(' and '));
  }
  if (field === 'isbn') {
    // 多个 isbn 用 " / " 分隔，或只取首个更稳妥；这里用 " / " 保留全部
    return raw.split(/\s+/).join(', ');
  }
  return decodeHtmlEntities(raw);
}

// ---------------- 工具函数 ----------------

function recordToBibtex(rec) {
  const f = rec.fields;
  const get = (n) => decodeHtmlEntities((f.get(n) ?? []).join(' '));
  const g1 = (n) => decodeHtmlEntities((f.get(n) ?? [])[0] ?? '');
  const type = rec.type === 'www' ? 'misc' : rec.type;
  const key = rec.key.split('/').pop() || rec.key;
  const lines = [`@${type}{${key},`];
  // 作者 / 编者用 " and " 连接（BibTeX 标准）
  const authors = decodeHtmlEntities((f.get('author') ?? []).join(' and '));
  if (authors) lines.push(`  author    = {${authors}},`);
  const title = get('title');
  if (title) lines.push(`  title     = {${title}},`);
  if (type === 'article') {
    const j = get('journal'); if (j) lines.push(`  journal   = {${j}},`);
  } else if (type === 'inproceedings' || type === 'incollection') {
    const bt = get('booktitle'); if (bt) lines.push(`  booktitle = {${bt}},`);
  } else if (type === 'phdthesis' || type === 'mastersthesis') {
    const s = get('school'); if (s) lines.push(`  school    = {${s}},`);
  }
  const editors = decodeHtmlEntities((f.get('editor') ?? []).join(' and '));
  if (editors) lines.push(`  editor    = {${editors}},`);
  const series = get('series'); if (series) lines.push(`  series    = {${series}},`);
  const year = g1('year'); if (year) lines.push(`  year      = {${year}},`);
  const volume = g1('volume'); if (volume) lines.push(`  volume    = {${volume}},`);
  const number = g1('number'); if (number) lines.push(`  number    = {${number}},`);
  const pages = g1('pages'); if (pages) lines.push(`  pages     = {${pages}},`);
  const publisher = get('publisher'); if (publisher) lines.push(`  publisher = {${publisher}},`);
  const address = get('address'); if (address) lines.push(`  address   = {${address}},`);
  const month = g1('month'); if (month) lines.push(`  month     = {${month}},`);
  const isbn = get('isbn'); if (isbn) lines.push(`  isbn      = {${isbn}},`);
  const issn = get('issn'); if (issn) lines.push(`  issn      = {${issn}},`);
  const doi = g1('doi'); if (doi) lines.push(`  doi       = {${doi}},`);
  // url 用 ee（电子版真实链接）填充，符合 BibTeX 编译习惯；
  // ee 不是标准 BibTeX 字段，故不再单独输出，避免与 url 重复。
  const ee = g1('ee');
  const url = ee || g1('url');
  if (url) lines.push(`  url       = {${url}},`);
  const note = get('note'); if (note) lines.push(`  note      = {${note}},`);
  const chapter = g1('chapter'); if (chapter) lines.push(`  chapter   = {${chapter}},`);
  // DBLP 官方 BibTeX 会附带的时间戳 / 来源字段
  lines.push(`  biburl    = {https://dblp.org/rec/${rec.key}.bib},`);
  lines.push('  bibsource = {dblp computer science bibliography, https://dblp.org}');
  lines.push('}');
  return lines.join('\n');
}

// 反转义 HTML/XML 实体：&szlig; -> ß，&#x26; -> &，&amp; -> & 等
const HTML_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  nbsp: '\u00a0', szlig: '\u00df', uuml: '\u00fc', ouml: '\u00f6',
  auml: '\u00e4', Uuml: '\u00dc', Ouml: '\u00d6', Auml: '\u00c4',
  eacute: '\u00e9', Eacute: '\u00c9', agrave: '\u00e0', egrave: '\u00e8',
  ccedil: '\u00e7', ntilde: '\u00f1', aring: '\u00e5', oslash: '\u00f8',
  micro: '\u00b5', middot: '\u00b7', copy: '\u00a9', reg: '\u00ae',
  deg: '\u00b0', plusmn: '\u00b1', times: '\u00d7', divide: '\u00f7',
};

function decodeHtmlEntities(s) {
  return String(s)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-zA-Z][a-zA-Z0-9]*);/g, (m, name) =>
      Object.prototype.hasOwnProperty.call(HTML_ENTITIES, name)
        ? HTML_ENTITIES[name]
        : m,
    );
}

// 动态修正 url/ee 映射：BibTeX 的 url 字段应指向论文电子版（DBLP 的 ee），而非站内 db/... 路径。
// 仅当存在 ee 行时，才用 ee 的值替换 url；否则保留原样。
function normalizeUrlEe(raw) {
  const lines = raw.split('\n');
  let eeValue = null;
  const out = [];
  for (const line of lines) {
    const eeM = line.match(/^\s*ee\s*=\s*\{([^}]*)\}\s*,?\s*$/);
    if (eeM) {
      eeValue = eeM[1].trim();
      continue; // 删除 ee 行（ee 非标准 BibTeX 字段）
    }
    out.push(line);
  }
  if (!eeValue) return raw; // 无 ee，原样返回（保留原 url）

  // 删除旧的 url 行（通常是站内 db/... 路径），稍后用 ee 值重建
  const filtered = out.filter((l) => !/^\s*url\s*=\s*\{/.test(l));
  const urlLine = `  url       = {${eeValue}},`;
  const anchor = filtered.findIndex((l) => /^\s*biburl\s*=/.test(l));
  if (anchor >= 0) filtered.splice(anchor, 0, urlLine);
  else {
    const closeIdx = filtered.findIndex((l) => l.trim() === '}');
    filtered.splice(closeIdx >= 0 ? closeIdx : filtered.length, 0, urlLine);
  }
  return filtered.join('\n');
}

// 把父记录字段合并进已有 raw BibTeX 文本：
// 1) booktitle 覆盖为父 proceedings 的完整会议名（若提供）
// 2) editor/volume/publisher/series/isbn 等缺失字段插入到 biburl/bibsource 之前
function mergeIntoRaw(raw, merged, booktitle) {
  if (!raw) return raw;
  // 找出已有字段名，避免重复插入
  const existing = new Set();
  for (const m of raw.matchAll(/^\s*([a-zA-Z0-9_-]+)\s*=/gm)) {
    existing.add(m[1].toLowerCase());
  }
  const extra = [];
  // booktitle：若已有，用父记录完整名覆盖；否则插入（仅当非 article）
  if (booktitle && !existing.has('journal')) {
    if (existing.has('booktitle')) {
      raw = raw.replace(/^(\s*booktitle\s*=\s*\{)[^}]*(\},?)$/m, `$1${booktitle}$2`);
    } else {
      extra.push(`  booktitle = {${booktitle}},`);
    }
  }
  const fieldNames = {
    editors: 'editor',
    volume: 'volume',
    publisher: 'publisher',
    series: 'series',
    isbn: 'isbn',
  };
  for (const [src, dst] of Object.entries(fieldNames)) {
    const val = merged[src];
    if (val && !existing.has(dst)) {
      extra.push(`  ${dst.padEnd(10)} = {${val}},`);
    }
  }
  if (extra.length === 0) return raw;
  // 插入到 biburl / bibsource 行之前（若无则插到最后一个 } 前）
  const anchor = raw.search(/^\s*biburl\s*=/m);
  const idx = anchor >= 0 ? anchor : raw.lastIndexOf('}');
  const head = raw.slice(0, idx);
  const tail = raw.slice(idx);
  return `${head}${extra.join('\n')}\n${tail}`;
}

function rowToHit(r) {
  return {
    info: {
      key: r.key,
      type: typeToHuman(r.type),
      title: r.title ?? '',
      authors: { author: r.authors ? r.authors.split('\u0001') : [] },
      year: r.year ? String(r.year) : undefined,
      venue: r.venue ?? '',
      volume: r.volume,
      number: r.number,
      pages: r.pages,
      publisher: r.publisher,
      doi: r.doi,
      ee: r.ee,
      url: r.url,
    },
  };
}

function typeToHuman(type) {
  switch (type) {
    case 'article': return 'Journal Articles';
    case 'inproceedings': return 'Conference and Workshop Papers';
    case 'incollection': return 'Parts in Books or Collections';
    case 'proceedings': return 'Editorship';
    case 'phdthesis': return 'PhD Theses';
    case 'mastersthesis': return 'Master Theses';
    case 'book': return 'Books and Theses';
    case 'www': return 'WWW';
    default: return 'Informal and Other Publications';
  }
}

function parseQuery(query) {
  const titleTerms = [];
  const authorTerms = [];
  const plainTerms = [];
  for (const p of query.split(/\s+/).filter(Boolean)) {
    const lower = p.toLowerCase();
    if (lower.startsWith('title:')) titleTerms.push(p.slice(6));
    else if (lower.startsWith('author:')) authorTerms.push(p.slice(7));
    else plainTerms.push(p);
  }
  return { titleTerms, authorTerms, plainTerms };
}

// FTS5 查询词转义：包裹双引号并转义内部引号
function escapeFts(term) {
  return '"' + term.replace(/"/g, '""') + '"';
}

export { DblpLocalStore };
export default DblpLocalStore;
