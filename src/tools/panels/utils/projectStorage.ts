/**
 * utils/projectStorage.ts
 * Local project persistence & automatic session recovery for NORHOLM Studio (P2).
 */

import { CellData, GridConfig, PanelSystem } from '../types/grid';
import { SYSTEM_TITLES } from '../systems/defaultsRegistry';

export interface SavedProjectRecord {
  id: string;
  name: string;
  panelSystem: PanelSystem;
  systemTitle: string;
  updatedAt: string;
  config: GridConfig;
  cells: CellData[];
}

const AUTOSAVE_KEY = 'norholm_autosave_v1';
const SAVED_PROJECTS_KEY = 'norholm_saved_projects_v1';

export function saveAutosaveSession(config: GridConfig, cells: CellData[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const sys: PanelSystem = config.panelSystem ?? 'elevation';
  const payload: SavedProjectRecord = {
    id: 'autosave',
    name: `Last Session (${SYSTEM_TITLES[sys]?.shortTitle ?? sys})`,
    panelSystem: sys,
    systemTitle: SYSTEM_TITLES[sys]?.shortTitle ?? sys,
    updatedAt: new Date().toISOString(),
    config,
    cells,
  };
  try {
    window.localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota exceeded
  }
}

export function loadAutosaveSession(): SavedProjectRecord | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedProjectRecord;
    if (!parsed || !parsed.config || !Array.isArray(parsed.cells)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function listSavedProjects(): SavedProjectRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(SAVED_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveNamedProject(
  name: string,
  config: GridConfig,
  cells: CellData[],
  existingId?: string
): { projects: SavedProjectRecord[]; saved: SavedProjectRecord } {
  const sys: PanelSystem = config.panelSystem ?? 'elevation';
  const existing = listSavedProjects();
  const id = existingId || `proj-${Date.now()}`;
  const record: SavedProjectRecord = {
    id,
    name: name.trim() || `${SYSTEM_TITLES[sys]?.shortTitle ?? sys} Project`,
    panelSystem: sys,
    systemTitle: SYSTEM_TITLES[sys]?.shortTitle ?? sys,
    updatedAt: new Date().toISOString(),
    config,
    cells,
  };

  const filtered = existing.filter((p) => p.id !== id);
  const projects = [record, ...filtered].slice(0, 30);
  try {
    window.localStorage.setItem(SAVED_PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // Ignore quota errors
  }
  return { projects, saved: record };
}

export function deleteSavedProject(id: string): SavedProjectRecord[] {
  const projects = listSavedProjects().filter((p) => p.id !== id);
  try {
    window.localStorage.setItem(SAVED_PROJECTS_KEY, JSON.stringify(projects));
  } catch {
    // Ignore
  }
  return projects;
}
