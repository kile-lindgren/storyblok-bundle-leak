import type { SbBlokData } from '@storyblok/react/rsc';

function describe(blok: SbBlokData): string {
  return `${blok.component}/${blok._uid}`;
}

export default function TypeOnlyPage() {
  const fake = { _uid: 'x', component: 'y' } as SbBlokData;
  return <main>type-only: {describe(fake)}</main>;
}
