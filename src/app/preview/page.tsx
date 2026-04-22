import { setComponents, StoryblokStory } from '@storyblok/react/rsc';
import MockComponent from '@/components/MockComponent';
import { mockStory } from '@/fixtures/mock-story';

setComponents({
  'mock-component': MockComponent,
});

export default function PreviewPage() {
  return (
    <main>
      preview: <StoryblokStory story={mockStory} />
    </main>
  );
}
