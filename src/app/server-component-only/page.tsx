import { setComponents, StoryblokServerComponent } from '@storyblok/react/rsc';
import MockComponent from '@/components/MockComponent';
import { mockBlok } from '@/fixtures/mock-blok';

setComponents({
  'mock-component': MockComponent,
});

export default function ServerComponentOnlyPage() {
  return (
    <main>
      server-component-only: <StoryblokServerComponent blok={mockBlok} />
    </main>
  );
}
