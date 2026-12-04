import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Boxes, ChevronDown, ChevronUp, Download, FileDown, FileUp, Grid3X3, Layers3, Map, SlidersHorizontal } from 'lucide-react';
import { dispatchStudioCommand } from './studioCommands';

const modules = {
  map: lazy(() => import('./tools/map/App')),
  relief: lazy(() => import('./tools/relief/App')),
  panels: lazy(() => import('./tools/panels/App')),
};
type Tool = keyof typeof modules;
type Route = Tool | 'home';
const tools: {id: Tool; label: string; detail: string; description: string; Icon: typeof Map; number: string}[] = [
  {id: 'map', label: 'Map Create', detail: 'City maps', description: 'Turn places into layered, printable 3D maps with terrain, streets, buildings and frames.', Icon: Map, number: '01'},
  {id: 'relief', label: 'ChromaLayer', detail: 'Image relief', description: 'Transform an image into a color-layered relief with filament planning and print-ready plates.', Icon: Layers3, number: '02'},
  {id: 'panels', label: 'Wall Panels', detail: 'Modular surfaces', description: 'Explore 25 parametric tile systems, tune the geometry and compose architectural surfaces.', Icon: Grid3X3, number: '03'},
];
function initialRoute(): Route {
  const key = location.hash.slice(1).split('/')[0];
  return key in modules ? key as Tool : 'home';
}
function Landing() {
  return <main className="studio-landing">
    <div className="landing-intro">
      <div className="landing-eyebrow"><span className="eyebrow-line"/> NORHOLM DIGITAL WORKSHOP</div>
      <h1>Make ideas<br/><em>tangible.</em></h1>
      <p>Three focused creation tools. One place to design, preview and prepare your next print, entirely in your browser.</p>
      <a className="landing-start" href="#map">Explore the tools <ArrowUpRight size={18}/></a>
    </div>
    <div className="landing-grid" id="tools" aria-label="Creation tools">
      {tools.map(({id,label,detail,description,Icon,number}) => <a className={`tool-card card-${id}`} href={`#${id}`} key={id}>
        <div className="card-art" aria-hidden="true"><div className="art-grid"/><div className="art-object"><span/><span/><span/><span/><span/></div></div>
        <div className="card-top"><span>{number} / CREATE TOOL</span><Icon size={20}/></div>
        <div className="card-bottom"><span className="card-category">{detail}</span><h2>{label}</h2><p>{description}</p><span className="card-open">Open tool <ArrowUpRight size={17}/></span></div>
      </a>)}
    </div>
    <footer className="landing-footer"><span><Boxes size={16}/> DESIGNED FOR MAKING</span><span>MAPS · RELIEF · ARCHITECTURAL SURFACES</span><span>CLIENT-SIDE STUDIO</span></footer>
  </main>;
}
export default function Studio() {
  const [route, setRoute] = useState<Route>(initialRoute);
  const [reliefPanel, setReliefPanel] = useState<'create'|'layers'>('create');
  const [sidebarOpen, setSidebarOpen] = useState(() => !window.matchMedia('(max-width:900px)').matches);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onHash = () => { setRoute(initialRoute()); setSidebarOpen(!window.matchMedia('(max-width:900px)').matches); };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  const active = tools.find(t => t.id === route);
  const Current = route === 'home' ? null : modules[route];
  return <div className="studio-shell">
    <header className="studio-header">
      <a className="studio-brand" href="#home" aria-label="NORHOLM Create Studio home"><img src={`${import.meta.env.BASE_URL}brand/norholm-icon.png`} alt=""/><span>NORHOLM <strong>Create Studio</strong></span></a>
      <nav className="studio-nav" aria-label="Tools"><a href="#home" className={route === 'home' ? 'selected' : ''} aria-current={route === 'home' ? 'page' : undefined}>Overview</a>{tools.map(({id,label,Icon}) => <a key={id} href={`#${id}`} className={route === id ? 'selected' : ''} aria-current={route === id ? 'page' : undefined}><Icon size={17}/><span>{label}</span></a>)}</nav>
      {route !== 'home' && <button className="studio-config-toggle" onClick={() => setSidebarOpen(v => !v)} aria-label={sidebarOpen ? 'Hide configuration' : 'Show configuration'} aria-expanded={sidebarOpen}><SlidersHorizontal size={17}/><span>Configuration</span>{sidebarOpen ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}</button>}
    </header>
    {active && <div className="studio-toolbar">
      <div className="studio-tool-title"><span className="studio-tool-icon"><active.Icon size={18}/></span><div><strong>{active.label}</strong><small>{active.detail}</small></div></div>
      <div className="studio-actions">
        <input ref={inputRef} className="sr-only" type="file" accept=".json,application/json" aria-label="Import configuration JSON" onChange={event => {const file=event.target.files?.[0]; if(file) dispatchStudioCommand({action:'importConfig',file}); event.target.value='';}}/>
        <button type="button" onClick={() => inputRef.current?.click()} title="Import configuration JSON"><FileUp size={16}/><span>Import config</span></button>
        <button type="button" onClick={() => dispatchStudioCommand({action:'exportConfig'})} title="Export configuration JSON"><FileDown size={16}/><span>Export config</span></button>
        <button type="button" className="primary" onClick={() => dispatchStudioCommand({action:'export3mf'})} title="Export 3MF"><Download size={16}/><span>Export 3MF</span></button>
      </div>
    </div>}
    {Current && active ? <div className={`tool-host tool-${route} relief-${reliefPanel} ${sidebarOpen ? '' : 'sidebar-closed'}`} key={route}>
      <Suspense fallback={<div className="studio-loading">Opening {active.label}…</div>}><Current /></Suspense>
      {sidebarOpen && <div className="studio-sidebar-header"><span><SlidersHorizontal size={15}/> CONFIGURATION</span><button type="button" onClick={() => setSidebarOpen(false)} aria-label="Collapse configuration"><ChevronDown size={17}/></button></div>}
      {route === 'relief' && sidebarOpen && <div className="studio-sidebar-tabs"><button onClick={() => setReliefPanel('create')} aria-pressed={reliefPanel === 'create'}>Image & colors</button><button onClick={() => setReliefPanel('layers')} aria-pressed={reliefPanel === 'layers'}>Layers & print</button></div>}
    </div> : <Landing/>}
  </div>;
}
