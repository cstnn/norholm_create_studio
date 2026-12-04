/**
 * hooks/useProjectHistory.ts
 * Undo / Redo state stack for NORHOLM parametric { config, cells } snapshots (P2).
 * Supports slider coalescing and keyboard shortcuts (Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, Ctrl+Y).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { CellData, GridConfig } from '../types/grid';

export interface ProjectSnapshot {
  config: GridConfig;
  cells: CellData[];
}

const MAX_HISTORY = 50;

function cloneSnapshot(snap: ProjectSnapshot): ProjectSnapshot {
  return {
    config: {
      ...snap.config,
      dimensions: { ...snap.config.dimensions },
      heightTiers: [...snap.config.heightTiers] as [number, number, number, number],
    },
    cells: snap.cells.map((c) => ({ ...c })),
  };
}

export function useProjectHistory(initial: ProjectSnapshot) {
  const [present, setPresent] = useState<ProjectSnapshot>(() => cloneSnapshot(initial));
  const pastRef = useRef<ProjectSnapshot[]>([]);
  const futureRef = useRef<ProjectSnapshot[]>([]);
  const lastCommitTimeRef = useRef<number>(0);
  const lastCoalesceKeyRef = useRef<string | null>(null);
  const [, forceVersion] = useState(0);

  const presentRef = useRef(present);
  presentRef.current = present;

  const commit = useCallback(
    (
      updater: ProjectSnapshot | ((prev: ProjectSnapshot) => ProjectSnapshot),
      options?: { coalesceKey?: string; recordHistory?: boolean }
    ) => {
      const recordHistory = options?.recordHistory !== false;
      const now = Date.now();
      const prev = presentRef.current;
      const next = typeof updater === 'function' ? updater(prev) : updater;

      if (recordHistory) {
        const shouldCoalesce =
          Boolean(options?.coalesceKey) &&
          options?.coalesceKey === lastCoalesceKeyRef.current &&
          now - lastCommitTimeRef.current < 450 &&
          pastRef.current.length > 0;

        if (!shouldCoalesce) {
          pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), cloneSnapshot(prev)];
        }
        futureRef.current = [];
        lastCommitTimeRef.current = now;
        lastCoalesceKeyRef.current = options?.coalesceKey ?? null;
      }

      const clonedNext = cloneSnapshot(next);
      presentRef.current = clonedNext;
      setPresent(clonedNext);
      forceVersion((v) => v + 1);
    },
    []
  );

  const resetHistory = useCallback((fresh: ProjectSnapshot) => {
    pastRef.current = [];
    futureRef.current = [];
    lastCoalesceKeyRef.current = null;
    const cloned = cloneSnapshot(fresh);
    presentRef.current = cloned;
    setPresent(cloned);
    forceVersion((v) => v + 1);
  }, []);

  const undo = useCallback((): boolean => {
    if (pastRef.current.length === 0) return false;
    const previous = pastRef.current[pastRef.current.length - 1];
    pastRef.current = pastRef.current.slice(0, -1);
    futureRef.current = [cloneSnapshot(presentRef.current), ...futureRef.current.slice(0, MAX_HISTORY - 1)];
    presentRef.current = previous;
    setPresent(previous);
    lastCoalesceKeyRef.current = null;
    forceVersion((v) => v + 1);
    return true;
  }, []);

  const redo = useCallback((): boolean => {
    if (futureRef.current.length === 0) return false;
    const next = futureRef.current[0];
    futureRef.current = futureRef.current.slice(1);
    pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY - 1)), cloneSnapshot(presentRef.current)];
    presentRef.current = next;
    setPresent(next);
    lastCoalesceKeyRef.current = null;
    forceVersion((v) => v + 1);
    return true;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        if ((target as HTMLInputElement).type !== 'range' && (target as HTMLInputElement).type !== 'checkbox') {
          return;
        }
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        redo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  return {
    config: present.config,
    cells: present.cells,
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0,
    undoCount: pastRef.current.length,
    redoCount: futureRef.current.length,
    commit,
    resetHistory,
    undo,
    redo,
  };
}
