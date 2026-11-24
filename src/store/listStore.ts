import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { dblpClient } from '../api/dblpClient';
import { dedupe } from '../services/dedupe';
import type { Publication } from '../types';

interface ListState {
  items: Publication[];
  lastMessage: string | null;
  addItems: (pubs: Publication[]) => Promise<void>;
  removeItem: (key: string) => void;
  clear: () => void;
  clearMessage: () => void;
}

export const useListStore = create<ListState>()(
  persist(
    (set, get) => ({
      items: [],
      lastMessage: null,

      // 加入前先批量获取 BibTeX 原文，去重后写入
      addItems: async (pubs) => {
        const { added, duplicates } = dedupe(pubs, get().items);

        const enriched: Publication[] = [];
        for (const pub of added) {
          try {
            const bibtex = await dblpClient.fetchBibtex(pub.dblpKey);
            enriched.push({ ...pub, bibtex });
          } catch {
            // 获取失败则保留无 bibtex 字段，导出时降级组装
            enriched.push(pub);
          }
        }

        if (enriched.length > 0) {
          set((state) => ({ items: [...state.items, ...enriched] }));
        }

        let msg: string | null = null;
        if (enriched.length > 0) {
          msg = `已加入 ${enriched.length} 篇文献`;
        } else {
          msg = '所选文献均已在列表中';
        }
        if (duplicates.length > 0) {
          msg = `${msg}，其中 ${duplicates.length} 篇重复已跳过`;
        }
        set({ lastMessage: msg });
      },

      removeItem: (key) =>
        set((state) => ({
          items: state.items.filter((p) => p.dblpKey !== key),
        })),

      clear: () => set({ items: [] }),

      clearMessage: () => set({ lastMessage: null }),
    }),
    { name: 'dblp-tool:export-list' },
  ),
);
