import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Compass,
  Download,
  FileJson,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Search,
  Square,
  Upload,
} from 'lucide-react';
import {
  LOCATION_PRESETS,
  NUDGE_STEPS_METERS,
  type CameraPreset,
  type LocationPreset,
  type MapLocation,
  type NudgeDirection,
  type NudgeStepMeters,
} from '../types/map';

interface TopBarProps {
  activePresetId: string | null;
  onSelectPreset: (preset: LocationPreset) => void;
  location: MapLocation;
  onSearchLocation: (query: string) => void;
  onStopBuilding: () => void;
  onFetchLiveChicago: () => void;
  nudgeStepMeters: NudgeStepMeters;
  onChangeNudgeStep: (step: NudgeStepMeters) => void;
  onNudgeLocation: (dir: NudgeDirection) => void;
  isLoading: boolean;
  loadingMessage: string;
  errorMessage: string | null;
  onCameraPreset: (preset: CameraPreset) => void;
  onImportConfig: (jsonText: string) => void;
  onExportConfig: () => void;
  onQuickExport3mf: () => void;
  isExporting: boolean;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}

export function TopBar({
  activePresetId,
  onSelectPreset,
  location,
  onSearchLocation,
  onStopBuilding,
  onFetchLiveChicago,
  nudgeStepMeters,
  onChangeNudgeStep,
  onNudgeLocation,
  isLoading,
  loadingMessage,
  errorMessage,
  onCameraPreset,
  onImportConfig,
  onExportConfig,
  onQuickExport3mf,
  isExporting,
  sidebarCollapsed,
  onToggleSidebar,
}: TopBarProps) {
  const [searchInput, setSearchInput] = useState(location.queryText);
  const configFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSearchInput(location.queryText);
  }, [location.queryText]);

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (q) onSearchLocation(q);
  };

  const handleConfigFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    onImportConfig(text);
  };

  const latLabel = `${Math.abs(location.lat).toFixed(4)}° ${location.lat >= 0 ? 'N' : 'S'}`;
  const lngLabel = `${Math.abs(location.lng).toFixed(4)}° ${location.lng >= 0 ? 'E' : 'W'}`;

  return (
    <header className="relative z-20 w-full shrink-0 border-b border-[#454c59] bg-[#2d323b]">
      {/* Row 1: Brand, Featured Cities, Camera Presets & Primary Quick 3MF */}
      <div className="flex h-12 items-center justify-between gap-4 border-b border-[#3e4552] px-5">
        <div className="flex items-center gap-6 min-w-0">
          <a
            href="#top"
            onClick={(e) => e.preventDefault()}
            className="font-display text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap shrink-0"
          >
            CartoForm
          </a>

          <nav aria-label="Featured cities" className="hidden lg:flex items-center gap-5">
            {LOCATION_PRESETS.map((preset) => {
              const isActive = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  className={`text-xs font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer border-b-2 py-1 ${
                    isActive
                      ? 'border-blue-500 text-white'
                      : 'border-transparent text-zinc-300 hover:text-white hover:border-zinc-500'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </nav>

          {/* Compact preset selector for narrower viewports */}
          <div className="flex lg:hidden items-center">
            <select
              aria-label="Featured city presets"
              value={activePresetId ?? ''}
              onChange={(e) => {
                const found = LOCATION_PRESETS.find((p) => p.id === e.target.value);
                if (found) onSelectPreset(found);
              }}
              className="h-7 rounded border border-[#4b5362] bg-[#252931] px-2 text-xs font-medium text-zinc-100 focus:border-blue-500 focus:outline-none"
            >
              <option value="" disabled>
                Featured cities...
              </option>
              {LOCATION_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Quick Camera Views */}
          <div className="hidden sm:flex items-center rounded-md border border-[#454c59] bg-[#252931] p-0.5">
            {(['iso', 'top', 'angle'] as CameraPreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onCameraPreset(preset)}
                className="rounded px-2 py-1 text-[11px] font-medium text-zinc-300 hover:bg-[#3b414d] hover:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                {preset === 'iso' ? 'Iso' : preset === 'top' ? 'Top' : 'Low Angle'}
              </button>
            ))}
          </div>

          <input
            ref={configFileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleConfigFileChange}
            className="hidden"
            aria-label="Upload configuration JSON file"
          />

          <button
            type="button"
            data-studio-native-action
            onClick={() => configFileInputRef.current?.click()}
            title="Import a saved CartoForm configuration JSON (migrates deprecated options & fills defaults)"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#4b5362] bg-[#383e49] px-3 text-xs font-medium text-zinc-100 hover:bg-[#434a57] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Import Config</span>
          </button>

          <button
            type="button"
            data-studio-native-action
            onClick={onExportConfig}
            title="Export current location, map, frame, and slicer configuration as JSON"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#4b5362] bg-[#383e49] px-3 text-xs font-medium text-zinc-100 hover:bg-[#434a57] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Export Config</span>
          </button>

          <button
            type="button"
            data-studio-native-action
            onClick={onQuickExport3mf}
            disabled={isExporting}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-blue-600 px-3.5 text-xs font-semibold text-white transition-colors duration-150 hover:bg-blue-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isExporting ? 'Exporting...' : 'Export 3MF'}</span>
          </button>

          <button
            type="button"
            data-studio-native-action
            onClick={onToggleSidebar}
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? 'Show right sidebar (H)' : 'Hide right sidebar (H)'}
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#4b5362] bg-[#383e49] px-2.5 text-xs font-medium text-zinc-200 hover:bg-[#434a57] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {sidebarCollapsed ? (
              <>
                <PanelRightOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Controls</span>
              </>
            ) : (
              <>
                <PanelRightClose className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Hide Panel</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Row 2: Location Search + Generate 3D Map + Live Coordinates + Nudge Frame */}
      <div className="studio-map-search-row flex flex-wrap items-center justify-between gap-x-4 gap-y-2 bg-[#343a44] px-5 py-2">
        <form
          onSubmit={handleSubmitSearch}
          className="flex min-w-0 flex-1 items-center gap-2 max-w-[680px]"
        >
          <div className="relative min-w-[180px] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Address, landmark, lat/lng, or Google Maps URL..."
              aria-label="Address or coordinates"
              className="h-8 w-full rounded-md border border-[#4b5362] bg-[#252931] pl-8 pr-2.5 text-xs text-zinc-100 placeholder:text-zinc-400 focus:border-blue-500 focus:bg-[#20242b] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isLoading || !searchInput.trim()}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-zinc-100 px-3.5 text-xs font-semibold text-zinc-900 hover:bg-white disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>Building...</span>
              </>
            ) : (
              <>
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Generate</span>
              </>
            )}
          </button>

          {isLoading && (
            <button
              type="button"
              onClick={onStopBuilding}
              title="Stop resolving address or building map"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-red-500/50 bg-[#4b2d32] px-3 text-xs font-semibold text-red-100 hover:bg-red-600 hover:border-red-500 hover:text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Stop</span>
            </button>
          )}

          {location.source === 'sample' && !isLoading && (
            <button
              type="button"
              onClick={onFetchLiveChicago}
              disabled={isLoading}
              title="Fetch live OpenStreetMap vector geometry for Chicago Loop"
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-[#4b5362] bg-[#3b414d] px-2.5 text-xs font-medium text-zinc-100 hover:bg-[#464d5b] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span className="hidden sm:inline">Live OSM</span>
            </button>
          )}
        </form>

        {/* Coordinates Status + Nudge Frame Controls */}
        <div className="studio-map-position flex flex-wrap items-center gap-3 shrink-0">
          {isLoading && loadingMessage ? (
            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <span className="hidden xl:inline font-mono tabular-nums text-zinc-200">
                {latLabel}, {lngLabel}
              </span>
              <span aria-hidden="true" className="hidden xl:inline text-zinc-500">·</span>
              <span className="font-medium text-blue-300 max-w-[220px] truncate">
                {loadingMessage}
              </span>
            </div>
          ) : (
            <div className="hidden xl:flex items-center gap-2 text-[11px] text-zinc-400">
              <span className="font-mono tabular-nums text-zinc-200">
                {latLabel}, {lngLabel}
              </span>
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-zinc-300 whitespace-nowrap">
              Nudge Frame
            </span>

            <div className="flex items-center gap-0.5 rounded-md border border-[#454c59] bg-[#252931] p-0.5">
              {(
                [
                  { dir: 'W' as NudgeDirection, label: 'W', Icon: ArrowLeft, title: 'Shift west' },
                  { dir: 'N' as NudgeDirection, label: 'N', Icon: ArrowUp, title: 'Shift north' },
                  { dir: 'S' as NudgeDirection, label: 'S', Icon: ArrowDown, title: 'Shift south' },
                  { dir: 'E' as NudgeDirection, label: 'E', Icon: ArrowRight, title: 'Shift east' },
                ]
              ).map(({ dir, label, Icon, title }) => (
                <button
                  key={dir}
                  type="button"
                  title={`${title} by ${nudgeStepMeters}m`}
                  aria-label={`${title} by ${nudgeStepMeters} meters`}
                  disabled={isLoading}
                  onClick={() => onNudgeLocation(dir)}
                  className="inline-flex items-center gap-0.5 rounded bg-[#3b414d] px-2 py-1 text-[11px] font-semibold text-zinc-100 hover:bg-blue-600 hover:text-white disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Icon className="h-3 w-3" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 rounded-md bg-[#252931] p-0.5 border border-[#454c59]">
              {NUDGE_STEPS_METERS.map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => onChangeNudgeStep(step)}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-mono tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                    nudgeStepMeters === step
                      ? 'bg-[#434a58] text-white font-semibold shadow-xs'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {step}m
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Inline Geocode / Overpass Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 border-t border-red-500/40 bg-[#42282b] px-5 py-1.5 text-xs text-red-200"
        >
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}
    </header>
  );
}
