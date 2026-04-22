import type { ISbStoryData } from 'storyblok-js-client';
import { mockBlok } from './mock-blok';

export const mockStory = {
  id: 1,
  uuid: 'mock-story-uuid',
  name: 'Mock Story',
  slug: 'mock',
  full_slug: 'mock',
  created_at: '2026-01-01T00:00:00.000Z',
  published_at: '2026-01-01T00:00:00.000Z',
  first_published_at: '2026-01-01T00:00:00.000Z',
  position: 0,
  is_startpage: false,
  parent_id: null,
  group_id: 'mock-group',
  alternates: [],
  meta_data: null,
  release_id: null,
  lang: 'default',
  default_full_slug: null,
  translated_slugs: null,
  content: mockBlok,
} as unknown as ISbStoryData;
