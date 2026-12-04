import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Map, Layers3, Grid3X3, SlidersHorizontal } from 'lucide-react';
const modules = {
  map: lazy(() => import('./tools/map/App')),
  relief: lazy(() => import('./tools/relief/App')),
  panels: lazy(() => import('./tools/panels/App')),
};
type Tool = keyof typeof modules;
const tools: {id: Tool; label: string; detail: string; Icon: typeof Map}[] = [
  {id: 'map', label: 'Map Create', detail: '3D city maps', Icon: Map},
  {id: 'relief', label: 'ChromaLayer', detail: 'Layered image relief', Icon: Layers3},
  {id: 'panels', label: 'Wall Panels', detail: 'Modular surfaces', Icon: Grid3X3},
];
function initialTool(): Tool {
  const key = location.hash.slice(1).split('/')[0];
  return key in modules ? key as Tool : 'map';
}
export default function Studio() {
  const [tool, setTool] = useState<Tool>(initialTool);
  const [reliefPanel, setReliefPanel] = useState<'create'|'layers'>('create');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  useEffect(() => {
    const onHash = () => setTool(initialTool());
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  const Current = modules[tool];
  const active = tools.find(t => t.id === tool)!;
  return <div className="studio-shell">
    <header className="studio-header">
      <a className="studio-brand" href="#map" aria-label="NORHOLM Create Studio home"><img src={`${import.meta.env.BASE_URL}brand/norholm-icon.png`} alt=""/><span>NORHOLM <strong>Create Studio</strong></span></a>
      <nav className="studio-nav" aria-label="Tools">{tools.map(({id,label,Icon}) => <a key={id} href={`#${id}`} className={tool === id ? 'selected' : ''} aria-current={tool === id ? 'page' : undefined}><Icon size={17}/><span>{label}</span></a>)}</nav>
      <button className="studio-config-toggle" onClick={() => setSidebarOpen(v => !v)} aria-label={sidebarOpen ? 'Hide configuration' : 'Show configuration'} aria-pressed={sidebarOpen}><SlidersHorizontal size={17}/><span>Configuration</span></button>
    </header>
    <div className="studio-subhead"><span>{active.label}</span><small>{active.detail}</small>{tool === 'relief' && <div className="studio-section-tabs"><button onClick={() => setReliefPanel('create')} aria-pressed={reliefPanel === 'create'}>Image & colors</button><button onClick={() => setReliefPanel('layers')} aria-pressed={reliefPanel === 'layers'}>Layers & print</button></div>}</div>
    <div className={`tool-host tool-${tool} relief-${reliefPanel} ${sidebarOpen ? '' : 'sidebar-closed'}`} key={tool}><Suspense fallback={<div className="studio-loading">Opening {active.label}…</div>}><Current /></Suspense></div>
  </div>;
}
