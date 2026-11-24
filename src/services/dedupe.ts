import type { Publication } from '../types';

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5]+/g, '')
    .trim();
}

/** 生成去重指纹：主键 dblpKey，缺失时用 title + 第一作者 */
function fingerprint(pub: Publication): string {
  if (pub.dblpKey) return `key:${pub.dblpKey}`;
  const firstAuthor = pub.authors[0]?.name ?? '';
  return `fp:${normalizeTitle(pub.title)}|${firstAuthor.toLowerCase()}`;
}

export interface DedupeResult {
  added: Publication[];
  duplicates: Publication[];
}

export function dedupe(
  incoming: Publication[],
  existing: Publication[],
): DedupeResult {
  const seen = new Set<string>();
  for (const pub of existing) seen.add(fingerprint(pub));

  const added: Publication[] = [];
  const duplicates: Publication[] = [];
  for (const pub of incoming) {
    const fp = fingerprint(pub);
    if (seen.has(fp)) {
      duplicates.push(pub);
    } else {
      seen.add(fp);
      added.push(pub);
    }
  }
  return { added, duplicates };
}
