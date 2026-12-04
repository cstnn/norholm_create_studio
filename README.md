# NORHOLM Digital Workshop

One static React/Vite frontend with three independent design tools. No application server or account is required.

## Modules

- `src/tools/map`: CartoForm map and terrain tool. Its geocoding, map tiles, and elevation tiles are fetched directly by the browser from third-party services. Live map data requires internet and provider CORS availability.
- `src/tools/relief`: ChromaLayer image relief tool, including its dedicated processing worker and 3MF exporters.
- `src/tools/panels`: modular wall-panel systems, geometry worker, project storage, and exporters.
- `src/Studio.tsx` and `src/studio.css`: shared navigation, visual shell, and unified right-side configuration layout. Tool modules remain independent.

## Build

Use Node.js with npm:

```sh
npm install
npm run build
npm run dev
```

The production artifact is `dist/`. The GitHub Actions workflow builds and deploys `dist/` to GitHub Pages under `/norholm_digital_workshop/`. The app uses hash navigation (`#map`, `#relief`, `#panels`) so direct tool links work on static hosting.

## Migration and verification

Original source is preserved in `../sources`. Map configuration and panel projects use their original localStorage keys. Browser storage is tied to the site origin, so projects saved under an old origin are not automatically transferred; use the original tool's JSON export/import where available.

Before publishing, verify: all three tool routes; map lookup and terrain fetch; image upload and relief worker; wall-panel system selection and geometry worker; tool-specific configuration controls; model exports and downloaded 3MF contents; narrow-screen layout. A successful build alone does not establish printability or prove third-party map availability.
