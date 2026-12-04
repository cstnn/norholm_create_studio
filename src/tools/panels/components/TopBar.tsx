/**
 * TopBar.tsx
 * Header zone with Brand, Catalogue Link, System Badge, Mode Selector,
 * Undo/Redo, Seamless Toggle, Project Saving, Export Actions, and System Telemetry.
 */

import React, { Fragment } from 'react';
import { CameraPreset, CellData, GridConfig } from '../types/grid';
import { SYSTEM_TITLES } from '../systems/defaultsRegistry';
import { computeTileSystemTelemetry } from '../systems/generatorRegistry';
import { PrintabilityValidationResult } from '../engine/parameterValidator';
import {
  Archive,
  Bookmark,
  Box,
  Compass,
  Download,
  FileCode,
  FileJson,
  FolderOpen,
  Link2,
  Redo2,
  RotateCcw,
  ShieldAlert,
  Undo2,
  Upload,
} from 'lucide-react';

interface TopBarProps {
  config: GridConfig;
  cells: CellData[];
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onToggleSeamless: () => void;
  onOpenProjectsModal: () => void;
  onQuickSaveProject: () => void;
  savedProjectsCount: number;
  printability?: PrintabilityValidationResult | null;
  isExportBlocked?: boolean;
  onSetCameraPreset: (preset: CameraPreset) => void;
  onConfigChange: (updates: Partial<GridConfig>) => void;
  onNavigateToLanding: () => void;
  onExportStl: () => void;
  onExport3MF: () => void;
  onExportZip: () => void;
  isExportingZip?: boolean;
  onExportConfig: () => void;
  onImportConfigFile: (file: File) => void;
  onReset: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  config,
  cells,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onToggleSeamless,
  onOpenProjectsModal,
  onQuickSaveProject,
  savedProjectsCount,
  printability,
  isExportBlocked = false,
  onSetCameraPreset,
  onConfigChange,
  onNavigateToLanding,
  onExportStl,
  onExport3MF,
  onExportZip,
  isExportingZip = false,
  onExportConfig,
  onImportConfigFile,
  onReset,
}) => {
  const sysId = config.panelSystem ?? 'elevation';
  const shortTitle = SYSTEM_TITLES[sysId]?.shortTitle ?? sysId;
  const telemetry = computeTileSystemTelemetry(config, cells);
  const hasPrintErrors = printability ? !printability.isPrintable : false;
  const exportDisabled = isExportBlocked || hasPrintErrors;

  return (
    <header className="absolute top-0 left-0 right-0 z-20 flex flex-col pointer-events-none">
      {/* Primary Bar */}
      <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-2 bg-slate-950/85 backdrop-blur-md border-b border-slate-800/80 pointer-events-auto overflow-x-auto scrollbar-none">
        {/* Zone 1: NORHOLM Brand, Catalogue Link & Active System Badge */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={onNavigateToLanding}
            className="flex items-center gap-2 p-1 hover:bg-slate-900 rounded-lg transition-colors cursor-pointer"
            title="Return to Panel Systems Catalogue"
          >
            <img
              src={`${import.meta.env.BASE_URL}assets/aistudio/NORHOLM_N_Icon_Transparent_2061b1b1.png`}
              alt="NORHOLM Logo"
              className="w-7 h-7 object-contain shrink-0 filter drop-shadow"
            />
            <div className="text-left hidden xl:block">
              <span className="text-xs font-black tracking-wider text-white">NORHOLM</span>
              <span className="text-[10px] text-cyan-400 block font-mono -mt-0.5">STUDIO</span>
            </div>
          </button>

          <button
            onClick={onNavigateToLanding}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:text-white bg-slate-900/90 hover:bg-slate-800 border border-slate-800 rounded-lg transition-all group cursor-pointer"
            title="Choose another tile system from the catalogue"
          >
            <Compass className="w-3.5 h-3.5 text-cyan-400 group-hover:rotate-45 transition-transform" />
            <span className="hidden sm:inline">Catalogue</span>
          </button>

          <div
            className="hidden md:flex items-center gap-2 px-2.5 py-1 bg-slate-900/90 rounded-lg border border-slate-800 text-[11px]"
            title="Active Tile System"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            <span className="text-slate-200 font-semibold max-w-[140px] truncate">{shortTitle}</span>
          </div>

          {/* Undo / Redo */}
          <div className="flex items-center bg-slate-900/90 border border-slate-800 rounded-lg p-0.5">
            <button
              onClick={onUndo}
              disabled={!canUndo}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              title="Undo (Ctrl/Cmd + Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={onRedo}
              disabled={!canRedo}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              title="Redo (Ctrl/Cmd + Shift + Z)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Zone 2: Mode Selector, Seamless Panels & Isometric View */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center p-1 bg-slate-900/90 rounded-xl border border-slate-800 shadow-inner">
            <button
              onClick={() => onConfigChange({ mode: 'standard' })}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                config.mode === 'standard'
                  ? 'bg-white text-slate-950 shadow-md font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Generate everything as 1 monolithic solid object"
            >
              <Box className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Standard</span>
            </button>
            <button
              onClick={() => onConfigChange({ mode: 'modular' })}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                config.mode === 'modular'
                  ? 'bg-cyan-400 text-slate-950 shadow-md font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
              title="Generate modular interlocking parts and connectors"
            >
              <FileCode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Modular</span>
            </button>
          </div>

          <button
            onClick={onToggleSeamless}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              config.seamlessPanels
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm'
                : 'bg-slate-900/90 text-slate-300 border-slate-800 hover:bg-slate-800 hover:text-white'
            }`}
            title="Flush zero-gap seams and continuous relief flow across adjacent panel borders"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{config.seamlessPanels ? 'Seamless: ON' : 'Seamless'}</span>
          </button>

          <button
            onClick={() => onSetCameraPreset('iso')}
            className="px-2.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 transition-colors flex items-center gap-1.5 text-xs font-semibold shadow-sm cursor-pointer"
            title="Reset to Isometric 3D View"
          >
            <Compass className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden 2xl:inline">Iso</span>
          </button>
        </div>

        {/* Zone 3: Project Saving, JSON, Reset & Exports */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={onQuickSaveProject}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:text-white bg-slate-900/90 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            title="Save current design locally"
          >
            <Bookmark className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden xl:inline">Save</span>
          </button>

          <button
            onClick={onOpenProjectsModal}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-900/90 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            title="Open saved projects"
          >
            <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden xl:inline">Projects</span>
            {savedProjectsCount > 0 && (
              <span className="text-[10px] font-mono px-1 rounded bg-slate-800 text-cyan-300">
                {savedProjectsCount}
              </span>
            )}
          </button>

          <button
            data-studio-native-action
            onClick={onExportConfig}
            className="p-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-900/80 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors cursor-pointer"
            title={`Export configuration (${sysId}) as JSON`}
          >
            <FileJson className="w-3.5 h-3.5 text-cyan-400" />
          </button>

          <label
            className="p-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-900/80 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors cursor-pointer"
            data-studio-native-action
            title="Import configuration JSON file"
          >
            <Upload className="w-3.5 h-3.5 text-cyan-400" />
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportConfigFile(file);
                  e.target.value = '';
                }
              }}
            />
          </label>

          <button
            onClick={onReset}
            className="p-1.5 text-xs font-medium text-slate-400 hover:text-white bg-slate-900/80 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors cursor-pointer"
            title="Reset to Defaults"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            data-studio-native-action
            onClick={onExport3MF}
            disabled={exportDisabled}
            className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors flex items-center gap-1.5 shadow-lg shadow-cyan-500/20 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            title={
              exportDisabled
                ? 'Export blocked by printability or manifold validation error'
                : 'Export multi-color 3MF file for Bambu Studio, OrcaSlicer, or PrusaSlicer'
            }
          >
            {exportDisabled ? <ShieldAlert className="w-3.5 h-3.5" /> : <FileCode className="w-3.5 h-3.5" />}
            <span>3MF</span>
          </button>

          <details className="studio-panel-more relative">
            <summary className="cursor-pointer rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs">More</summary>
            <div className="absolute right-0 top-full z-30 flex gap-2 rounded-lg border border-slate-200 bg-white p-2 shadow-sm">
          <button
            onClick={onExportStl}
            disabled={exportDisabled}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            title="Download watertight binary STL"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">STL</span>
          </button>

          <button
            onClick={onExportZip}
            disabled={isExportingZip || exportDisabled}
            className="px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:text-white bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-500/40 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            title="Download complete .ZIP bundle (3MF + All STLs + Individual Parts + JSON)"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>{isExportingZip ? 'Packing...' : 'ZIP'}</span>
          </button>
            </div>
          </details>
        </div>
      </div>

      {/* Secondary Bar: System-Accurate Engineering Telemetry */}
      <details className="studio-panel-telemetry pointer-events-auto border-b border-slate-200 bg-white px-4 py-1.5 text-[11px] font-mono text-zinc-600">
        <summary className="cursor-pointer whitespace-nowrap">Plate {config.dimensions.width}×{config.dimensions.depth} mm · {telemetry.items[0]?.label}: {telemetry.items[0]?.value} · Details</summary>
        <div className="flex items-center justify-between gap-4 pt-2">
        <div className="flex items-center gap-2 overflow-x-auto scrollbar-none whitespace-nowrap">
          {telemetry.items.map((chip, idx) => {
            const colorClass =
              chip.accent === 'cyan'
                ? 'text-cyan-400'
                : chip.accent === 'emerald'
                ? 'text-emerald-400'
                : chip.accent === 'amber'
                ? 'text-amber-400'
                : idx === 0
                ? 'text-slate-300 font-medium'
                : '';
            return (
              <Fragment key={`${chip.label}-${idx}`}>
                {idx > 0 && (
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                )}
                <span className={colorClass}>
                  {chip.label}: {chip.value}
                </span>
              </Fragment>
            );
          })}
          {config.seamlessPanels && (
            <>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-emerald-400">Seamless Wall</span>
            </>
          )}
        </div>

        <div className="hidden sm:flex items-center gap-2 text-slate-500 whitespace-nowrap">
          {hasPrintErrors ? (
            <span className="text-rose-400 font-semibold">Print Check Failed</span>
          ) : printability && printability.warnings.length > 0 ? (
            <span className="text-amber-400">{printability.warnings[0].message}</span>
          ) : (
            <>
              <span className="capitalize">{config.mode} Mode</span>
              <span aria-hidden="true">·</span>
              <span>Color: {config.colorAssignmentMode}</span>
            </>
          )}
        </div>
        </div>
      </details>
    </header>
  );
};
