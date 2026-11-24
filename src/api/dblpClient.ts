import type {
  Author,
  Publication,
  PublicationType,
} from '../types';

export interface SearchParams {
  query: string;
  offset?: number;
  limit?: number;
}

export interface SearchResult {
  total: number;
  items: Publication[];
}

// 本地后端地址
const BASE = import.meta.env.DEV ? 'http://localhost:8787' : '';

const REQUEST_TIMEOUT = 15000;

// 后端返回的原始命中结构
interface RawHit {
  info?: {
    key?: string;
    title?: string;
    authors?: { author?: string | string[] };
    year?: string;
    venue?: string;
    volume?: string;
    number?: string;
    pages?: string;
    publisher?: string;
    doi?: string;
    ee?: string;
    url?: string;
    type?: string;
  };
}

async function fetchWithTimeout(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function toAuthorList(author: string | string[] | undefined): Author[] {
  if (!author) return [];
  const arr = Array.isArray(author) ? author : [author];
  return arr.map((name) => ({ name }));
}

function toPublicationType(t: string | undefined): PublicationType {
  switch (t) {
    case 'Journal Articles':
    case 'article':
      return 'article';
    case 'Conference and Workshop Papers':
    case 'inproceedings':
      return 'inproceedings';
    case 'Parts in Books or Collections':
    case 'incollection':
      return 'incollection';
    case 'PhD Theses':
      return 'phdthesis';
    case 'Books and Theses':
    case 'book':
      return 'book';
    case 'Editorship':
    case 'proceedings':
      return 'proceedings';
    case 'Informal and Other Publications':
    case 'informal':
      return 'informal';
    default:
      return 'inproceedings';
  }
}

function mapHit(hit: RawHit): Publication {
  const info = hit.info ?? {};
  return {
    dblpKey: info.key ?? '',
    title: info.title ?? '',
    authors: toAuthorList(info.authors?.author),
    year: info.year ? parseInt(info.year, 10) : 0,
    venue: info.venue ?? '',
    type: toPublicationType(info.type),
    volume: info.volume,
    number: info.number,
    pages: info.pages,
    publisher: info.publisher,
    doi: info.doi,
    ee: info.ee,
    url: info.url,
  };
}

class DblpClient {
  /** 检索文献，返回分页结果 */
  async search(params: SearchParams): Promise<SearchResult> {
    const { query, offset = 0, limit = 30 } = params;
    const q = encodeURIComponent(query);
    const url = `${BASE}/api/search?q=${q}&offset=${offset}&limit=${limit}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(
        (body as { error?: string } | null)?.error ?? `搜索失败：HTTP ${res.status}`,
      );
    }
    const data = (await res.json()) as { total: number; hits: RawHit[] };
    return { total: data.total ?? 0, items: (data.hits ?? []).map(mapHit) };
  }

  /** 获取单条记录的原始 BibTeX 文本 */
  async fetchBibtex(dblpKey: string): Promise<string> {
    // key 形如 conf/nips/VaswaniSPUJGKP17，直接拼入路径（后端用通配符路由接收）
    const url = `${BASE}/api/bibtex/${dblpKey}`;
    const res = await fetchWithTimeout(url);
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(
        (body as { error?: string } | null)?.error ?? `获取 BibTeX 失败：HTTP ${res.status}`,
      );
    }
    return res.text();
  }
}

export const dblpClient = new DblpClient();
