import { create } from 'zustand';
import { dblpClient } from '../api/dblpClient';
import type { Publication } from '../types';
import { useSettingStore } from './settingStore';

interface SearchState {
  query: string;
  results: Publication[];
  total: number;
  offset: number;
  loading: boolean;
  error: string | null;
  selectedKeys: string[];
  search: (q: string) => Promise<void>;
  loadMore: () => Promise<void>;
  setSelectedKeys: (keys: string[]) => void;
}

export const useSearchStore = create<SearchState>((set, get) => ({
  query: '',
  results: [],
  total: 0,
  offset: 0,
  loading: false,
  error: null,
  selectedKeys: [],

  search: async (q: string) => {
    set({ loading: true, error: null, query: q, offset: 0, results: [] });
    try {
      const settings = useSettingStore.getState().settings;
      const res = await dblpClient.search({
        query: q,
        offset: 0,
        limit: settings.searchPageSize,
      });
      set({ results: res.items, total: res.total, offset: res.items.length });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : '搜索失败' });
    } finally {
      set({ loading: false });
    }
  },

  loadMore: async () => {
    const { query, offset, loading } = get();
    if (loading) return;
    set({ loading: true, error: null });
    try {
      const settings = useSettingStore.getState().settings;
      const res = await dblpClient.search({
        query,
        offset,
        limit: settings.searchPageSize,
      });
      set((state) => ({
        results: [...state.results, ...res.items],
        total: res.total,
        offset: offset + res.items.length,
      }));
    } catch (e) {
      set({ error: e instanceof Error ? e.message : '加载失败' });
    } finally {
      set({ loading: false });
    }
  },

  setSelectedKeys: (keys) => set({ selectedKeys: keys }),
}));
