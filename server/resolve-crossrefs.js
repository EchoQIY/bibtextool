// 独立脚本：仅执行 crossref 合并（第二阶段），不复读 XML。
// 用于第一阶段建库已完成、但 crossref 合并失败时快速续跑。
// 用法：node resolve-crossrefs.js
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DblpLocalStore } from './dblpLocal.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const store = new DblpLocalStore(join(__dirname, 'data', 'dblp_index.db'));
store.open();

const t0 = Date.now();
const resolved = store._resolveCrossrefs();
console.log(`[resolve-crossrefs] 完成：合并 ${resolved} 条，耗时 ${((Date.now() - t0) / 1000).toFixed(0)}s`);
process.exit(0);
