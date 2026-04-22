# Storyblok RSC Bundle Leak — Minimum Reproduction

A test harness that measures whether `@storyblok/react/rsc` causes Next.js (16, App Router, Turbopack) to ship the live-editing bridge and the TipTap/ProseMirror runtime into the client bundle of routes that import from it.

Each run writes a per-route bundle measurement to `results/run-<timestamp>.md`.

## What this project tests

| Route | Imports from `@storyblok/react/rsc` | Tests |
|---|---|---|
| `/control` | nothing | No-Storyblok baseline. Other routes' deltas are attributable to Storyblok. |
| `/type-only` | `import type { SbBlokData }` | Whether erased type imports survive into the client graph. |
| `/editable-only` | `storyblokEditable` (value) | Whether the smallest value import — a pure data-formatting helper — leaks runtime code. Most common pattern in real apps. |
| `/server-component-only` | `setComponents`, `StoryblokServerComponent` | Whether the server component renderer leaks the bridge. |
| `/richtext` | `StoryblokServerRichText` + one `@tiptap/core` extension | Whether the richtext renderer ships TipTap/ProseMirror. |
| `/preview` | `StoryblokStory` (full live-editing path) | Recommended live-editing route — expected to legitimately ship the bridge. |
| `/official` | docs-faithful: `storyblokInit` + `apiPlugin` + `<StoryblokProvider>` + real `cdn/stories` fetch + `<StoryblokStory>` | Whether the leak persists when the package is used per the [Storyblok Next.js docs](https://www.storyblok.com/docs/guides/nextjs). |

The bare routes (`/control` through `/preview`) omit `storyblokInit` and use hardcoded mocks — any bridge or TipTap code in their chunks is import-graph-attributable, not runtime-init-attributable. `/official` is the counterpoint: it does both.

## How to run

```bash
pnpm install
cp .env.example .env.local      # paste a Storyblok delivery token (eu region)
pnpm test                        # = pnpm build && pnpm measure
```

Output is printed to stdout and written to `results/run-<ISO timestamp>.md`.

### Token requirements

`/official` makes a real CDN call. Token must be from a space matching `apiOptions.region` in [src/lib/storyblok.ts](src/lib/storyblok.ts) (defaults to `eu`). The fetch tries `cdn/stories/home` then falls back to the first available story. The story's content type and blocks must be among `page`, `teaser`, `grid`, `feature`, or `mock-component` — adjust the registration in [src/lib/storyblok.ts](src/lib/storyblok.ts) if your space differs.

The other seven routes need no token; they use hardcoded mocks.

### Verifying installed versions

`package.json` pins `@storyblok/react@6.1.2` exactly and forces `@storyblok/js@5.1.2` and `@storyblok/richtext@4.1.2` via `pnpm.overrides` so the dependency tree matches a real production app:

```bash
ls node_modules/.pnpm | grep -E "^@storyblok\+(js|react|richtext)@|^storyblok-js-client@"
```

Expected:

```
@storyblok+js@5.1.2
@storyblok+react@6.1.2_next_<hash>
@storyblok+richtext@4.1.2
storyblok-js-client@7.3.0
```

If any drift, edit `package.json` and reinstall — different versions measure different code paths.

## How to read the results

Each run produces three sections: a summary table, a `Bare vs Official` comparison, and a per-route chunk breakdown.

### Summary table columns

```
| Route | Chunks | Raw (route only) | Gz (route only) | Bridge URL | Bridge script-id | ProseMirror | Schema+NodeType |
```

- **Chunks** — count of distinct client `.js` files in the route's `entryJSFiles` beyond the framework baseline.
- **Raw / Gz (route only)** — sum of those chunks' bytes. **Deltas, not totals** (see baseline below).
- **Markers** — minification-safe literal-string searches; see *Marker meanings*.

### The `(framework baseline)` row

Every Next App Router page loads a fixed set of chunks regardless of content: React client runtime, App Router runtime, Turbopack module loader, polyfills, framework error boundaries. The baseline row sums these so per-route rows can be reported as deltas.

Built from:

1. **`rootMainFiles`** from `.next/build-manifest.json` — App Router framework + Turbopack runtime.
2. **`polyfillFiles`** from the same manifest.
3. **The `global-error` entry chunk pair** — appears in every route's `page_client-reference-manifest.js` under `next/dist/client/components/builtin/global-error`, including `/control`, so it's effectively unavoidable.

All three are framework-internal — the marker columns on the baseline row are `no`.

### Reading per-route rows as deltas

`Raw / Gz (route only)` are bytes added on top of the baseline:

- `0 B` → route adds nothing beyond baseline. A real visitor still downloads the baseline.
- non-zero gz → route adds that many gzipped bytes of route-specific code. Total transfer ≈ baseline gz + route gz.
- Two routes with the same chunk filenames in the breakdown are loading byte-for-byte identical code (Turbopack deduplicates).

### Marker meanings

All chosen to survive minification.

- **Bridge URL** — `storyblok-v2-latest` (slug in the bridge URL constant). Bridge loader is in the chunk.
- **Bridge script-id** — `storyblok-javascript-bridge` (id assigned to the injected `<script>`). Independent confirmation.
- **ProseMirror** — `ProseMirror` (TipTap class names like `ProseMirror-hideselection`).
- **Schema+NodeType** — both `Schema` and `NodeType` substrings present anywhere in the chunks. ProseMirror schema co-presence.

`loadBridge` and `sb-js-client` columns were removed: their literals get mangled / tree-shaken.

### How to interpret a row

| Pattern | Meaning |
|---|---|
| `Chunks: 0`, `Raw: 0 B` | No `entryJSFiles` key for the route's source path. Adds zero beyond baseline. |
| All markers `no`, `Chunks > 0` | Route ships its own client code, no Storyblok markers detected. |
| `Bridge URL: YES` and/or `Bridge script-id: YES` | Live-editing bridge loader is in the chunk. |
| `ProseMirror: YES`, `Schema+NodeType: YES` | ProseMirror runtime ships in the chunk. |
| Two routes share chunk filenames in the breakdown | Same chunk file, byte-identical. |

### `Bare vs Official setup comparison`

Reports whether `/preview` (bare) and `/official` (docs-faithful) reference the same client chunks. Identical → leak is intrinsic to importing from `@storyblok/react/rsc`. Divergent → lists which chunks each route uniquely references.

### Per-route chunk file breakdown

Every chunk filename per route with raw + gzipped sizes. Useful for cross-checking summary numbers and confirming shared chunk identity.

## Project layout

```
storyblok-bundle-leak-mvp/
  package.json                                # pinned versions
  next.config.ts                              # productionBrowserSourceMaps: true
  tsconfig.json
  .env.example                                # shape only; copy to .env.local
  src/
    app/
      layout.tsx                              # bare layout, no Storyblok imports
      page.tsx                                # index linking to test routes
      control/page.tsx                        # zero Storyblok imports
      type-only/page.tsx                      # only `import type` from /rsc
      editable-only/page.tsx                  # only `storyblokEditable` value import
      server-component-only/page.tsx          # StoryblokServerComponent + setComponents
      richtext/page.tsx                       # StoryblokServerRichText + 1 TipTap extension
      preview/page.tsx                        # StoryblokStory (full live-editing path)
      (official)/
        layout.tsx                            # wraps subtree in <StoryblokProvider>
        official/page.tsx                     # docs-faithful: real cdn fetch + StoryblokStory
    lib/
      storyblok.ts                            # storyblokInit + apiPlugin + components map
    fixtures/
      mock-blok.ts
      mock-richtext.ts
      mock-story.ts
    components/
      MockComponent.tsx                       # leaf for setComponents registration
      StoryblokProvider.tsx                   # server component, calls getStoryblokApi()
      storyblok/{Page,Teaser,Grid,Feature}.tsx
  scripts/
    measure.mjs                               # produces the results table
  results/
    run-<timestamp>.md
```

## Out of scope

- Turbopack only (the Next 16 default). For a Webpack pass, change the `build` script to `next build --webpack` and re-run.
- Next 16 only.
