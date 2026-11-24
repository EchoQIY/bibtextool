import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Settings } from '../types';
import { DEFAULT_SETTINGS } from '../types';

interface SettingState {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  setExportField: (field: string, value: boolean) => void;
}

export const useSettingStore = create<SettingState>()(
  persist(
    (set) => ({
      settings: DEFAULT_SETTINGS,
      update: (patch) =>
        set((state) => ({ settings: { ...state.settings, ...patch } })),
      setExportField: (field, value) =>
        set((state) => ({
          settings: {
            ...state.settings,
            exportFields: {
              ...state.settings.exportFields,
              [field]: value,
            },
          },
        })),
    }),
    { name: 'dblp-tool:settings' },
  ),
);
