/**
 * LandingPage.tsx
 * Architectural Systems Catalogue for NORHOLM Wall Panel & Tile Systems.
 * Dynamically driven by the modular TileSystem registry.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { PanelSystem } from '../types/grid';
import { ALL_TILE_SYSTEMS } from '../systems/registry';
import { SystemCategoryId } from '../systems/types';
import { CatalogueZipProgress, exportAllSystemsZipBundle } from '../utils/bundleExporter';
import {
  loadAutosaveSession,
  listSavedProjects,
  SavedProjectRecord,
} from '../utils/projectStorage';
import {
  Archive,
  ArrowRight,
  Clock,
  FolderOpen,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';

interface LandingPageProps {
  onSelectSystem: (system: PanelSystem) => void;
  onResumeProject?: (record: SavedProjectRecord) => void;
}

const CATEGORY_TABS: Array<{ id: SystemCategoryId; label: string }> = [
  { id: 'all', label: 'All Systems' },
  { id: 'modular', label: 'Modular Grids' },
  { id: 'fluted', label: 'Fluted & Kinetic' },
  { id: 'tessellations', label: 'Tessellations & Curves' },
  { id: 'terrains', label: 'Terrains & Relief' },
];

const ACCENT_CLASSES: Record<'slate' | 'cyan' | 'emerald' | 'amber', string> = {
  slate: 'text-slate-400',
  cyan: 'text-cyan-400',
  emerald: 'text-emerald-400',
  amber: 'text-amber-400',
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onSelectSystem,
  onResumeProject,
}) => {
  const [activeCategory, setActiveCategory] = useState<SystemCategoryId>('all');
  const [zipProgress, setZipProgress] = useState<CatalogueZipProgress | null>(null);
  const [zipBanner, setZipBanner] = useState<{
    type: 'success' | 'blocked';
    message: string;
    details?: string[];
  } | null>(null);
  const [autosave, setAutosave] = useState<SavedProjectRecord | null>(null);
  const [savedProjects, setSavedProjects] = useState<SavedProjectRecord[]>([]);

  useEffect(() => {
    setAutosave(loadAutosaveSession());
    setSavedProjects(listSavedProjects());
  }, []);

  const handleExportAllCatalogueZip = async () => {
    if (zipProgress) return;
    setZipBanner(null);
    setZipProgress({ current: 0, total: ALL_TILE_SYSTEMS.length, systemTitle: 'Starting...' });
    try {
      const result = await exportAllSystemsZipBundle((prog) => setZipProgress(prog));
      if (!result.allowed) {
        setZipBanner({
          type: 'blocked',
          message: `Export blocked: ${result.blockedSystems.length} of ${result.totalSystems} systems failed watertight CAD validation.`,
          details: result.blockedSystems.map((b) => `${b.id.toUpperCase()}: ${b.reason}`),
        });
      } else {
        setZipBanner({
          type: 'success',
          message: `Exported ${result.filename} (${result.totalSystems} validated systems packed).`,
        });
      }
    } catch (err: unknown) {
      setZipBanner({
        type: 'blocked',
        message: err instanceof Error ? err.message : 'Failed to package catalogue ZIP.',
      });
    } finally {
      setZipProgress(null);
    }
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<SystemCategoryId, number> = {
      all: ALL_TILE_SYSTEMS.length,
      modular: 0,
      fluted: 0,
      tessellations: 0,
      terrains: 0,
    };
    ALL_TILE_SYSTEMS.forEach((sys) => {
      const cat = sys.meta.filterCategory;
      if (cat && counts[cat] !== undefined) {
        counts[cat] += 1;
      }
    });
    return counts;
  }, []);

  const filteredSystems = useMemo(() => {
    if (activeCategory === 'all') return ALL_TILE_SYSTEMS;
    return ALL_TILE_SYSTEMS.filter((sys) => sys.meta.filterCategory === activeCategory);
  }, [activeCategory]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-cyan-500 selection:text-slate-950">
      {/* Top Nav */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={`${import.meta.env.BASE_URL}assets/aistudio/NORHOLM_N_Icon_Transparent_2061b1b1.png`}
              alt="NORHOLM"
              className="w-8 h-8 object-contain filter drop-shadow"
            />
            <div>
              <span className="text-sm font-black tracking-widest text-white">NORHOLM</span>
              <span className="text-[10px] text-cyan-400 block font-mono -mt-0.5">MODULAR SYSTEMS</span>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono">
            <div className="hidden md:flex items-center gap-2 text-slate-400">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span>3D STUDIO V2.4 ONLINE</span>
            </div>
            <button
              onClick={handleExportAllCatalogueZip}
              disabled={Boolean(zipProgress)}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-emerald-300 hover:text-white font-semibold rounded-lg border border-emerald-500/40 transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-60"
              title={`Export all ${ALL_TILE_SYSTEMS.length} tile systems (3MF + Assembly STL + Config JSON) in one .ZIP archive`}
            >
              <Archive className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {zipProgress
                  ? `Packing ${zipProgress.current}/${zipProgress.total}...`
                  : `Export All ${ALL_TILE_SYSTEMS.length} (.ZIP)`}
              </span>
            </button>
            <button
              onClick={() => onSelectSystem('elevation')}
              className="px-4 py-2 bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold rounded-lg transition-colors flex items-center gap-2 cursor-pointer shadow-lg shadow-cyan-500/10"
            >
              <span>Open Studio</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="px-5 sm:px-6 py-6 max-w-7xl mx-auto w-full border-b border-slate-800/60">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h1 className="text-2xl sm:text-4xl md:text-5xl font-black tracking-tight text-white uppercase leading-tight">
            WALL TILES<br className="hidden md:inline" /> creation tools
          </h1>
          <p className="text-slate-400 text-xs sm:text-sm max-w-md font-normal leading-relaxed md:text-right">
            Generate custom client-side CAD wall panels with interlocking socket mathematics.
            Export watertight multi-color 3MF &amp; binary STL files directly for Bambu Studio, OrcaSlicer, and PrusaSlicer.
          </p>
        </div>
      </section>

      {/* Systems Catalogue Grid (Rendered from TileSystem Registry) */}
      <section className="max-w-7xl mx-auto w-full px-5 sm:px-6 py-6 flex-1 space-y-4">
        {/* Validation / ZIP Status Banner */}
        {zipBanner && (
          <div
            className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 text-xs ${
              zipBanner.type === 'blocked'
                ? 'bg-rose-950/35 border-rose-500/45 text-rose-200'
                : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {zipBanner.type === 'blocked' ? (
                <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-semibold">{zipBanner.message}</div>
                {zipBanner.details && zipBanner.details.length > 0 && (
                  <ul className="list-disc pl-4 mt-1 text-[11px] text-rose-300 space-y-0.5">
                    {zipBanner.details.slice(0, 5).map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setZipBanner(null)}
              className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
              title="Dismiss"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Resume Last Session / Saved Projects Quick-Access Bar */}
        {onResumeProject && (autosave || savedProjects.length > 0) && (
          <div className="p-3 bg-slate-900/75 border border-slate-800 rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <FolderOpen className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="font-semibold text-white">Local Studio Projects</span>
              <span className="text-slate-500 hidden sm:inline">·</span>
              <span className="text-[11px] text-slate-400 hidden sm:inline">
                Resume work stored in your browser
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {autosave && (
                <button
                  type="button"
                  onClick={() => onResumeProject(autosave)}
                  className="px-3 py-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 hover:text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Resume: {autosave.systemTitle}</span>
                </button>
              )}
              {savedProjects.slice(0, 3).map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => onResumeProject(proj)}
                  className="px-2.5 py-1.5 bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 hover:text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                  title={`${proj.systemTitle} · Updated ${new Date(proj.updatedAt).toLocaleString()}`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                  <span className="max-w-[140px] truncate">{proj.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Category Filter Tabs (Single-Line Strip) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
          <div
            className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-1 sm:pb-0"
            role="tablist"
            aria-label="Filter tile systems by category"
          >
            {CATEGORY_TABS.map((tab) => {
              const isActive = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveCategory(tab.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                    isActive
                      ? 'bg-cyan-400 text-slate-950 border-cyan-300 shadow-sm'
                      : 'bg-slate-900/80 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded ${
                      isActive ? 'bg-slate-950/20 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {categoryCounts[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="text-[11px] font-mono text-slate-500 shrink-0">
            {filteredSystems.length} ARCHITECTURAL PROFILES
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-px bg-slate-800/80 border border-slate-800/80 rounded-2xl overflow-hidden shadow-2xl">
          {filteredSystems.map((sys, idx) => {
            const { meta } = sys;
            const Icon = meta.IconComponent;
            const isOddLastCard =
              filteredSystems.length % 2 === 1 && idx === filteredSystems.length - 1;
            return (
              <div
                key={sys.id}
                onClick={() => onSelectSystem(sys.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectSystem(sys.id);
                  }
                }}
                className={`bg-slate-950 p-4 sm:p-5 flex flex-col justify-between hover:bg-slate-900/90 ${meta.hoverBorderClass} transition-all group relative cursor-pointer ${
                  isOddLastCard ? 'md:col-span-2' : ''
                }`}
                role="button"
                tabIndex={0}
                title={meta.tooltip}
              >
                <div>
                  <div className="flex items-center justify-between pb-1">
                    <span
                      className={`text-[11px] font-mono font-semibold tracking-wider uppercase ${
                        ACCENT_CLASSES[meta.categoryAccent]
                      }`}
                    >
                      {meta.categoryTag}
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 group-hover:translate-x-1 transition-all" />
                  </div>

                  <div className="py-2 flex items-center justify-center">
                    <Icon />
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-base sm:text-lg font-bold text-white tracking-wide group-hover:text-cyan-300 transition-colors">
                      {meta.fullTitle}
                    </h3>
                    <p className="text-slate-400 text-xs leading-relaxed">
                      {meta.cardDescription}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Engineering Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950 px-5 sm:px-6 py-4 text-[11px] font-mono text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-bold text-slate-300">NORHOLM ARCHITECTURAL CAD</span>
            <span>·</span>
            <span>100% Client-Side Engine</span>
            <span>·</span>
            <span>Watertight 2-Manifold Guarantee</span>
          </div>

          <div className="flex items-center gap-4 text-slate-400">
            <span>Bambu Studio</span>
            <span>·</span>
            <span>OrcaSlicer</span>
            <span>·</span>
            <span>PrusaSlicer</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
