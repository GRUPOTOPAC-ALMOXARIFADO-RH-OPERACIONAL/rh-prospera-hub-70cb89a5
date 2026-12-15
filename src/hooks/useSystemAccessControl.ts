import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import {
  SYSTEM_ACCESS_MODULES,
  type SystemAccessControl,
  type SystemAccessKey,
} from '@/lib/systemAccessControl';

const emptyState = (): Record<SystemAccessKey, SystemAccessControl> => {
  const all: SystemAccessControl[] = [
    { module_key: 'global', label: 'Todos os acessos', restricted: false },
    ...SYSTEM_ACCESS_MODULES.map(item => ({ module_key: item.key, label: item.label, restricted: false })),
  ];
  return Object.fromEntries(all.map(row => [row.module_key, row])) as Record<SystemAccessKey, SystemAccessControl>;
};

export const useSystemAccessControl = () => {
  const [controls, setControls] = useState<Record<SystemAccessKey, SystemAccessControl>>(emptyState);
  const [loading, setLoading] = useState(true);
  const table = () => supabase.from('system_access_controls');
  const readColumns = 'module_key,label,restricted,updated_at';
  const retryAfter = useRef(0);
  const inFlight = useRef(false);

  const load = useCallback(async () => {
    if (inFlight.current || Date.now() < retryAfter.current) return;
    inFlight.current = true;
    try {
      const { data, error } = await table().select(readColumns).order('module_key');
      if (error) throw error;
      retryAfter.current = 0;
      setControls(prev => {
        const next = { ...prev };
        for (const row of data || []) {
          if (Object.prototype.hasOwnProperty.call(next, row.module_key)) {
            const key = row.module_key as SystemAccessKey;
            next[key] = { ...row, module_key: key };
          }
        }
        return next;
      });
    } catch (error) {
      retryAfter.current = Date.now() + 30000;
      console.error('Falha ao consultar controle de acesso:', error);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();

    // Atualizacao curta e estavel. Evita colisao de canais Realtime quando
    // o gate global e a tela de controle ficam montados ao mesmo tempo.
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 5000);

    const onFocus = () => void load();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void load();
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [load]);

  const restrictedKeys = useMemo(
    () => Object.values(controls).filter(row => row.restricted).map(row => row.module_key),
    [controls],
  );

  const setRestricted = useCallback(async (key: SystemAccessKey, restricted: boolean, userId?: string | null) => {
    const previous = controls[key];
    setControls(prev => ({
      ...prev,
      [key]: { ...prev[key], restricted, updated_at: new Date().toISOString(), updated_by: userId || null },
    }));

    const { data, error } = await table()
      .update({
        restricted,
        updated_at: new Date().toISOString(),
        updated_by: userId || null,
      })
      .eq('module_key', key)
      .select(readColumns)
      .maybeSingle();

    if (error || !data) {
      setControls(prev => ({ ...prev, [key]: previous }));
      throw error || new Error('A alteração não foi gravada no servidor.');
    }

    setControls(prev => ({ ...prev, [key]: data as SystemAccessControl }));
  }, [controls]);

  const restoreAll = useCallback(async (userId?: string | null) => {
    const previous = controls;
    setControls(prev => Object.fromEntries(
      Object.entries(prev).map(([key, row]) => [key, { ...row, restricted: false }]),
    ) as Record<SystemAccessKey, SystemAccessControl>);

    const expectedKeys = ['global', ...SYSTEM_ACCESS_MODULES.map(item => item.key)];
    const { data, error } = await table()
      .update({
        restricted: false,
        updated_at: new Date().toISOString(),
        updated_by: userId || null,
      })
      .in('module_key', expectedKeys)
      .select(readColumns);

    if (error || !Array.isArray(data) || data.length !== expectedKeys.length) {
      setControls(previous);
      throw error || new Error('Nem todos os módulos foram liberados no servidor.');
    }

    const restored = { ...controls };
    for (const row of data as SystemAccessControl[]) restored[row.module_key] = row;
    setControls(restored);
  }, [controls]);

  return { controls, loading, restrictedKeys, load, setRestricted, restoreAll };
};
