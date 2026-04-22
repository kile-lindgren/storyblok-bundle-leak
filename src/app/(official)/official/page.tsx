import { StoryblokStory } from '@storyblok/react/rsc';
import { getStoryblokApi } from '@/lib/storyblok';

async function fetchStory() {
  const storyblokApi = getStoryblokApi();
  try {
    const { data } = await storyblokApi.get('cdn/stories/home', { version: 'draft' });
    if (data?.story) return data.story;
  } catch {
    // 'home' slug may not exist in this space; fall through to listing.
  }
  const { data } = await storyblokApi.get('cdn/stories', { version: 'draft', per_page: 1 });
  return data.stories?.[0] ?? null;
}

export default async function OfficialPage() {
  const story = await fetchStory();
  return (
    <main>
      <h1>official: docs-faithful setup</h1>
      <p>storyblokInit + apiPlugin + StoryblokProvider + StoryblokStory + real cdn fetch</p>
      {story ? (
        <StoryblokStory story={story} />
      ) : (
        <p>No story available in the configured space.</p>
      )}
    </main>
  );
}
