import type { SbBlokData } from '@storyblok/react/rsc';

export default function MockComponent({ blok }: { blok: SbBlokData }) {
  return <div data-component={blok.component} data-uid={blok._uid}>mock</div>;
}
