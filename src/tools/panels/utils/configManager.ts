/**
 * configManager.ts
 * Manages export and import of system configurations (one JSON configuration file per tile system).
 */

import { CellData, GridConfig, PanelSystem } from '../types/grid';
import { SYSTEM_TITLES } from '../systems/defaultsRegistry';
import { triggerTextDownload } from './browserDownload';

export interface NorholmExportedConfig {
  format: 'norholm-system-config';
  version: '2.4';
  timestamp: string;
  panelSystem: PanelSystem;
  systemName: string;
  config: GridConfig;
  cells: CellData[];
}

/**
 * Serializes current system configuration into formatted JSON string + default filename.
 */
export function buildSystemConfigJson(
  config: GridConfig,
  cells: CellData[]
): { jsonString: string; filename: string; systemName: string; panelSystem: PanelSystem } {
  const panelSystem: PanelSystem = config.panelSystem ?? 'elevation';
  const systemName = SYSTEM_TITLES[panelSystem]?.fullTitle ?? panelSystem.toUpperCase();

  const exportPayload: NorholmExportedConfig = {
    format: 'norholm-system-config',
    version: '2.4',
    timestamp: new Date().toISOString(),
    panelSystem,
    systemName,
    config,
    cells,
  };

  return {
    jsonString: JSON.stringify(exportPayload, null, 2),
    filename: `norholm_${panelSystem}_config.json`,
    systemName,
    panelSystem,
  };
}

/**
 * Exports current system configuration to a downloadable JSON file.
 */
export function exportSystemConfig(config: GridConfig, cells: CellData[]): string {
  const { jsonString, filename } = buildSystemConfigJson(config, cells);
  triggerTextDownload(jsonString, filename, 'application/json');
  return filename;
}

/**
 * Parses and validates an uploaded configuration file.
 */
export function parseConfigFile(
  file: File,
  onSuccess: (data: { config: GridConfig; cells: CellData[]; panelSystem: PanelSystem; filename: string }) => void,
  onError: (errorMessage: string) => void
): void {
  const reader = new FileReader();

  reader.onload = (event) => {
    try {
      const content = event.target?.result as string;
      if (!content) {
        onError('Configuration file is empty.');
        return;
      }

      const parsed = JSON.parse(content);

      if (!parsed || typeof parsed !== 'object') {
        onError('Invalid configuration format.');
        return;
      }

      const importedConfig: GridConfig = parsed.config;
      const importedCells: CellData[] = Array.isArray(parsed.cells) ? parsed.cells : [];
      const panelSystem: PanelSystem = parsed.panelSystem || importedConfig?.panelSystem || 'elevation';

      if (!importedConfig || !importedConfig.dimensions) {
        onError('Configuration is missing valid panel dimensions or settings.');
        return;
      }

      onSuccess({
        config: importedConfig,
        cells: importedCells,
        panelSystem,
        filename: file.name,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error parsing JSON';
      onError(`Failed to read configuration: ${msg}`);
    }
  };

  reader.onerror = () => {
    onError('Error reading file from disk.');
  };

  reader.readAsText(file);
}
