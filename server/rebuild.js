// 独立重建脚本：用最新的 recordToBibtex 重新生成 raw 字段。
// 用法：node rebuild.js [xmlPath]
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DblpLocalStore } from './dblpLocal.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, 'data');

const candidates = [
  process.argv[2],
  process.env.DBLP_XML_PATH,
  join(DATA_DIR, 'dblp.xml'),
  join(DATA_DIR, 'dblp.xml.gz'),
].filter(Boolean);

const xmlPath = candidates.find((p) => existsSync(p));
if (!xmlPath) {
  console.error('未找到 DBLP XML 数据文件，请指定路径：node rebuild.js <path>');
  process.exit(1);
}

const store = new DblpLocalStore(join(DATA_DIR, 'dblp_index.db'));
store.open();

console.log(`[rebuild] 开始重建，数据源：${xmlPath}`);
const t0 = Date.now();

store.build(xmlPath).then(() => {
  const secs = ((Date.now() - t0) / 1000).toFixed(0);
  console.log(`[rebuild] 完成：${store.total} 条记录，耗时 ${secs}s`);
  process.exit(0);
}).catch((e) => {
  console.error('[rebuild] 失败：', e);
  process.exit(1);
});
