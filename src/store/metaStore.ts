import { create } from 'zustand';

export interface DataMeta {
  indexReady: boolean;
  total: number;
  snapshotDate: string | null;
  staleDays: number | null;
  fileMtime: string | null;
  loadedAt: string | null;
  dataDir?: string;
}

interface MetaState {
  meta: DataMeta | null;
  loading: boolean;
  fetchMeta: () => Promise<void>;
}

const BASE = import.meta.env.DEV ? 'http://localhost:8787' : '';

export const useMetaStore = create<MetaState>((set) => ({
  meta: null,
  loading: false,
  fetchMeta: async () => {
    set({ loading: true });
    try {
      const res = await fetch(`${BASE}/api/meta`);
      if (res.ok) {
        const data = (await res.json()) as DataMeta;
        set({ meta: data, loading: false });
      } else {
        set({ meta: null, loading: false });
      }
    } catch {
      set({ meta: null, loading: false });
    }
  },
}));
