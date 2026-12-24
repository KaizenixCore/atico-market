// ─── Modules Context — وضعیت ماژول‌ها برای سایدبار/تب داینامیک ─────────────
// یک‌بار واکشی و کش کردن وضعیت ماژول‌ها (نه polling مداوم).
// وقتی ماژولی روشن/خاموش می‌شود، سایدبار و ریز‌وات بدون رفرش آپدیت می‌شوند.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { getModules, toggleModule } from './modules-api';
import type { ModuleItem } from './modules-api';

interface ModulesContextValue {
  modules: ModuleItem[];
  isLoaded: boolean;
  refresh: () => Promise<void>;
  isModuleActive: (key: string) => boolean;
  toggle: (key: string) => Promise<ModuleItem | null>;
  setActiveLocally: (key: string, active: boolean) => void;
}

const ModulesContext = createContext<ModulesContextValue | null>(null);

export function ModulesProvider({ children }: { children: React.ReactNode }) {
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const lastFetch = useRef(0);

  const refresh = useCallback(async () => {
    const now = Date.now();
    // Debounce سبک: حداکثر هر ۵ ثانیه یک fetch
    if (now - lastFetch.current < 5000) return;
    lastFetch.current = now;
    try {
      const data = await getModules();
      setModules(data.modules || []);
    } catch {
      // در خطا، وضعیت قبلی حفظ می‌شود
    } finally {
      setIsLoaded(true);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const isModuleActive = useCallback(
    (key: string) => {
      const mod = modules.find((m) => m.key === key);
      return Boolean(mod?.is_active);
    },
    [modules]
  );

  const toggle = useCallback(async (key: string): Promise<ModuleItem | null> => {
    let updatedModule: ModuleItem | null = null;
    try {
      const { module } = await toggleModule(key);
      updatedModule = module;
    } catch (err: any) {
      throw err;
    }
    setModules((prev) => {
      const exists = prev.some((m) => m.key === key);
      if (!exists) return [...prev, updatedModule!];
      return prev.map((m) => (m.key === key ? updatedModule! : m));
    });
    return updatedModule;
  }, []);

  const setActiveLocally = useCallback((key: string, active: boolean) => {
    setModules((prev) =>
      prev.map((m) => (m.key === key ? { ...m, is_active: active } : m))
    );
  }, []);

  const value = useMemo<ModulesContextValue>(
    () => ({ modules, isLoaded, refresh, isModuleActive, toggle, setActiveLocally }),
    [modules, isLoaded, refresh, isModuleActive, toggle, setActiveLocally]
  );

  return <ModulesContext.Provider value={value}>{children}</ModulesContext.Provider>;
}

export function useModules(): ModulesContextValue {
  const ctx = useContext(ModulesContext);
  if (!ctx) throw new Error('useModules باید داخل ModulesProvider استفاده شود');
  return ctx;
}