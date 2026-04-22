#!/usr/bin/env node
/**
 * measure.mjs — produces a markdown table of per-route client bundle sizes
 * and marker-string presence after `next build --turbopack`.
 *
 * Reads each route's .next/server/app/<route>/page_client-reference-manifest.js
 * to discover which static/chunks/*.js files load when that route's client
 * graph evaluates. Sums raw + gzipped bytes and searches for hallmark strings
 * indicating bridge / TipTap / Storyblok-API leakage.
 *
 * Markers are chosen to survive minification:
 *   - bridgeUrl: the literal URL `storyblok-v2-latest` (slug in the bridge URL constant)
 *   - bridgeScriptId: `storyblok-javascript-bridge` (script element id assigned by the loader)
 *   - proseMirror: literal `ProseMirror` (CSS class names like `ProseMirror-hideselection`)
 *   - schemaNodeType: both `Schema` and `NodeType` substrings present anywhere in the chunk
 *     (TipTap/ProseMirror schema co-presence; no proximity requirement)
 *
 * Note: in Next 16 + Turbopack the global `app-build-manifest.json` is no
 * longer emitted. Per-route information lives in the RSC reference manifests.
 * The framework baseline (rootMainFiles + polyfillFiles + global-error pair)
 * comes from `build-manifest.json` and is reported as its own row so route
 * deltas are read against the actual download size.
 */

import { readFileSync, existsSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, '..');
const NEXT_DIR = join(PROJECT_ROOT, '.next');
const RESULTS_DIR = join(PROJECT_ROOT, 'results');

const ROUTES = [
  '/control',
  '/type-only',
  '/editable-only',
  '/server-component-only',
  '/richtext',
  '/preview',
  '/official',
];

const MARKERS = {
  bridgeUrl: { type: 'literal', value: 'storyblok-v2-latest' },
  bridgeScriptId: { type: 'literal', value: 'storyblok-javascript-bridge' },
  proseMirror: { type: 'literal', value: 'ProseMirror' },
  schemaNodeType: { type: 'both', values: ['Schema', 'NodeType'] },
};

function fmt(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function fileBytes(absPath) {
  const raw = readFileSync(absPath);
  return { raw: raw.length, gz: gzipSync(raw).length, content: raw.toString('utf8') };
}

function searchMarker(content, marker) {
  if (marker.type === 'literal') return content.includes(marker.value);
  if (marker.type === 'both') return marker.values.every((v) => content.includes(v));
  return false;
}

/**
 * Per-route client reference manifest is a JS file that assigns to
 * globalThis.__RSC_MANIFEST. We don't eval it — we extract the JSON object
 * literal from the assignment via a regex.
 *
 * Route groups (e.g. `(official)`) are preserved in the .next/server/app
 * directory tree but erased from the URL. To locate the manifest for a given
 * URL-facing route we walk the tree and match on the `__RSC_MANIFEST[...]`
 * key inside each file (which uses the URL-facing path).
 */
function walkManifestFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    let s;
    try {
      s = statSync(full);
    } catch {
      continue;
    }
    if (s.isDirectory()) {
      walkManifestFiles(full, out);
    } else if (entry === 'page_client-reference-manifest.js') {
      out.push(full);
    }
  }
  return out;
}

/**
 * Strip Next.js route-group segments (e.g. `/(official)/`) from a route key
 * so the index is reachable by the URL-facing path.
 */
function stripRouteGroups(key) {
  return key.replace(/\/\([^)]+\)/g, '');
}

function loadAllManifests() {
  const files = walkManifestFiles(join(NEXT_DIR, 'server', 'app'));
  const byRouteKey = new Map();
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    const keyMatch = text.match(/__RSC_MANIFEST\["([^"]+)"\]/);
    const objMatch = text.match(/__RSC_MANIFEST\["[^"]+"\]\s*=\s*(\{[\s\S]+\});?\s*$/m);
    if (!keyMatch || !objMatch) continue;
    let parsed;
    try {
      parsed = JSON.parse(objMatch[1]);
    } catch {
      continue;
    }
    byRouteKey.set(keyMatch[1], parsed);
    const stripped = stripRouteGroups(keyMatch[1]);
    if (stripped !== keyMatch[1]) byRouteKey.set(stripped, parsed);
  }
  return byRouteKey;
}

const MANIFESTS = loadAllManifests();

function readRouteManifest(routePath) {
  return MANIFESTS.get(`${routePath}/page`) ?? null;
}

/**
 * The route's own client chunks live under entryJSFiles, keyed by the
 * source path. For ungrouped routes that's `[project]/src/app<route>/page`.
 * For routes inside a route group that's `[project]/src/app/(<group>)<route>/page`.
 * We probe known shapes and fall back to scanning entryJSFiles values for any
 * key ending in `<route>/page` so future groups don't need a code change.
 */
function clientChunksForRoute(manifest, route) {
  if (!manifest?.entryJSFiles) return [];
  const direct = manifest.entryJSFiles[`[project]/src/app${route}/page`];
  if (direct && direct.length) return [...new Set(direct)];
  for (const key of Object.keys(manifest.entryJSFiles)) {
    if (key.startsWith('[project]/src/app/') && key.endsWith(`${route}/page`)) {
      return [...new Set(manifest.entryJSFiles[key])];
    }
  }
  return [];
}

function readBuildManifest() {
  const p = join(NEXT_DIR, 'build-manifest.json');
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Framework baseline = chunks every route loads regardless of content:
 *   rootMainFiles  + polyfillFiles  (from build-manifest.json)
 *   + the global-error entry chunks (which appear in every route's manifest)
 */
function collectBaselineChunks() {
  const bm = readBuildManifest();
  const baseline = new Set();
  if (bm) {
    for (const f of bm.rootMainFiles ?? []) baseline.add(f);
    for (const f of bm.polyfillFiles ?? []) baseline.add(f);
  }
  // global-error appears as an entryJSFiles key in every page_client-reference-manifest.js;
  // pull from /control (which has no other client modules) to get just those files.
  const ctrl = readRouteManifest('/control');
  if (ctrl?.entryJSFiles) {
    for (const key of Object.keys(ctrl.entryJSFiles)) {
      if (key.includes('global-error')) {
        for (const f of ctrl.entryJSFiles[key] ?? []) baseline.add(f);
      }
    }
  }
  return [...baseline];
}

function measureChunks(chunkPaths) {
  let raw = 0;
  let gz = 0;
  let combined = '';
  const fileDetails = [];
  for (const rel of chunkPaths) {
    const abs = join(NEXT_DIR, rel);
    if (!existsSync(abs)) {
      fileDetails.push({ rel, missing: true });
      continue;
    }
    const { raw: r, gz: g, content } = fileBytes(abs);
    raw += r;
    gz += g;
    combined += `\n${content}`;
    fileDetails.push({ rel, raw: r, gz: g });
  }
  return { raw, gz, combined, fileDetails };
}

function evaluateMarkers(combined, hadAnyChunk) {
  const out = {};
  for (const [name, marker] of Object.entries(MARKERS)) {
    out[name] = hadAnyChunk ? searchMarker(combined, marker) : false;
  }
  return out;
}

function collectMeasurements() {
  const baselinePaths = collectBaselineChunks();
  const baseline = measureChunks(baselinePaths);
  const baselineRow = {
    route: '(framework baseline)',
    chunkCount: baselinePaths.length,
    raw: baseline.raw,
    gz: baseline.gz,
    markerHits: evaluateMarkers(baseline.combined, baselinePaths.length > 0),
    fileDetails: baseline.fileDetails,
    isBaseline: true,
  };

  const rows = [];
  for (const route of ROUTES) {
    const manifest = readRouteManifest(route);
    const chunkPaths = manifest ? clientChunksForRoute(manifest, route) : [];
    const { raw, gz, combined, fileDetails } = measureChunks(chunkPaths);
    rows.push({
      route,
      chunkCount: chunkPaths.length,
      raw,
      gz,
      markerHits: evaluateMarkers(combined, chunkPaths.length > 0),
      fileDetails,
    });
  }
  return { baselineRow, rows };
}

function renderTable(baselineRow, rows) {
  const header =
    '| Route | Chunks | Raw (route only) | Gz (route only) | Bridge URL | Bridge script-id | ProseMirror | Schema+NodeType |';
  const sep = '|---|---|---|---|---|---|---|---|';
  const yn = (b) => (b ? 'YES' : 'no');
  const renderRow = (r) =>
    `| \`${r.route}\` | ${r.chunkCount} | ${fmt(r.raw)} | ${fmt(r.gz)} | ${yn(r.markerHits.bridgeUrl)} | ${yn(r.markerHits.bridgeScriptId)} | ${yn(r.markerHits.proseMirror)} | ${yn(r.markerHits.schemaNodeType)} |`;
  return [header, sep, renderRow(baselineRow), ...rows.map(renderRow)].join('\n');
}

function renderDetailsAppendix(baselineRow, rows) {
  const renderSection = (r) => {
    const fileLines = r.fileDetails
      .map((f) =>
        f.missing
          ? `  - MISSING: \`${f.rel}\``
          : `  - \`${f.rel}\` — ${fmt(f.raw)} raw / ${fmt(f.gz)} gz`,
      )
      .join('\n');
    return `### \`${r.route}\`\n${fileLines || '  (no route-specific chunks listed in entryJSFiles)'}`;
  };
  return `## Per-route chunk file breakdown\n\n${[baselineRow, ...rows]
    .map(renderSection)
    .join('\n\n')}`;
}

function renderBareVsOfficial(rows) {
  const preview = rows.find((r) => r.route === '/preview');
  const official = rows.find((r) => r.route === '/official');
  if (!preview || !official) return '';

  const previewSet = new Set(preview.fileDetails.filter((f) => !f.missing).map((f) => f.rel));
  const officialSet = new Set(official.fileDetails.filter((f) => !f.missing).map((f) => f.rel));
  const same =
    previewSet.size === officialSet.size && [...previewSet].every((p) => officialSet.has(p));
  const onlyInPreview = [...previewSet].filter((p) => !officialSet.has(p));
  const onlyInOfficial = [...officialSet].filter((p) => !previewSet.has(p));

  const verdict = same
    ? '**Identical chunk references.** The official setup ships the exact same client chunks as the bare `/preview` route. The leak is independent of `storyblokInit` / `apiPlugin` / `StoryblokProvider`; it is intrinsic to importing from `@storyblok/react/rsc`.'
    : '**Diverged.** The official setup references different chunks than the bare `/preview` route — see lists below.';

  const lines = [
    '## Bare vs Official setup comparison',
    '',
    '`/preview` is the bare-import path (no `storyblokInit`, no provider). `/official` mirrors the [Storyblok Next.js docs](https://www.storyblok.com/docs/guides/nextjs) (lib/storyblok init, route-group `<StoryblokProvider>` layout, real `cdn/stories` fetch).',
    '',
    verdict,
    '',
    `| Route | Chunks (route-only) | Raw | Gz |`,
    `|---|---|---|---|`,
    `| \`/preview\` | ${preview.chunkCount} | ${fmt(preview.raw)} | ${fmt(preview.gz)} |`,
    `| \`/official\` | ${official.chunkCount} | ${fmt(official.raw)} | ${fmt(official.gz)} |`,
  ];

  if (!same) {
    lines.push('', '**Only in `/preview`:**');
    lines.push(...(onlyInPreview.length ? onlyInPreview.map((p) => `- \`${p}\``) : ['- (none)']));
    lines.push('', '**Only in `/official`:**');
    lines.push(
      ...(onlyInOfficial.length ? onlyInOfficial.map((p) => `- \`${p}\``) : ['- (none)']),
    );
  }
  return lines.join('\n');
}

function main() {
  const { baselineRow, rows } = collectMeasurements();
  const table = renderTable(baselineRow, rows);
  const bareVsOfficial = renderBareVsOfficial(rows);
  const details = renderDetailsAppendix(baselineRow, rows);

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const md = [
    `# MVP measurement run — ${new Date().toISOString()}`,
    '',
    'Built with: `next build` (Next 16, Turbopack default).',
    '',
    'Source: per-route `entryJSFiles` from `.next/server/app/<route>/page_client-reference-manifest.js`. The `(framework baseline)` row sums chunks every route loads regardless of content: `rootMainFiles` + `polyfillFiles` from `build-manifest.json`, plus the `global-error` entry chunks. Per-route rows show only the chunks that route adds *beyond* the baseline.',
    '',
    '**Marker meanings:**',
    '- `Bridge URL` — literal `storyblok-v2-latest` (slug in the bridge URL constant; minification-safe)',
    '- `Bridge script-id` — literal `storyblok-javascript-bridge` (id assigned to the injected `<script>` element by the bridge loader)',
    '- `ProseMirror` — literal `ProseMirror` (TipTap/ProseMirror class names like `ProseMirror-hideselection`)',
    '- `Schema+NodeType` — both `Schema` and `NodeType` substrings present anywhere in the route\'s chunks (ProseMirror schema co-presence)',
    '',
    '## Summary',
    '',
    table,
    '',
    bareVsOfficial,
    '',
    details,
    '',
  ].join('\n');

  console.log(md);

  if (!existsSync(RESULTS_DIR)) mkdirSync(RESULTS_DIR, { recursive: true });
  const outPath = join(RESULTS_DIR, `run-${ts}.md`);
  writeFileSync(outPath, md, 'utf8');
  console.log(`\nWrote: ${outPath}`);
}

main();
