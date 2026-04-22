import Link from 'next/link';

const routes = [
  { href: '/control', label: 'control', desc: 'no Storyblok imports (baseline)' },
  { href: '/type-only', label: 'type-only', desc: "only `import type { SbBlokData }` from /rsc" },
  { href: '/editable-only', label: 'editable-only', desc: 'only `storyblokEditable` value import' },
  { href: '/server-component-only', label: 'server-component-only', desc: '`StoryblokServerComponent` + `setComponents`' },
  { href: '/richtext', label: 'richtext', desc: '`StoryblokServerRichText` with one TipTap extension' },
  { href: '/preview', label: 'preview', desc: '`StoryblokStory` (full live-editing path)' },
  { href: '/official', label: 'official', desc: 'docs-faithful: storyblokInit + apiPlugin + StoryblokProvider + real cdn fetch' },
];

export default function Index() {
  return (
    <main style={{ fontFamily: 'system-ui', padding: '2rem', maxWidth: '720px' }}>
      <h1>Storyblok RSC Bundle Leak MVP</h1>
      <p>
        Each route below imports a different slice of <code>@storyblok/react/rsc</code>. After running{' '}
        <code>pnpm test</code>, see <code>results/</code> for the per-route client-chunk measurements.
      </p>
      <ul>
        {routes.map((r) => (
          <li key={r.href} style={{ margin: '0.5rem 0' }}>
            <Link href={r.href}>{r.label}</Link> — {r.desc}
          </li>
        ))}
      </ul>
    </main>
  );
}
