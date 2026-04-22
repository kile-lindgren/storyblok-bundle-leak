import { apiPlugin, storyblokInit } from '@storyblok/react/rsc';
import MockComponent from '@/components/MockComponent';
import Page from '@/components/storyblok/Page';
import Teaser from '@/components/storyblok/Teaser';
import Grid from '@/components/storyblok/Grid';
import Feature from '@/components/storyblok/Feature';

export const getStoryblokApi = storyblokInit({
  accessToken: process.env.STORYBLOK_DELIVERY_API_TOKEN,
  use: [apiPlugin],
  components: {
    page: Page,
    teaser: Teaser,
    grid: Grid,
    feature: Feature,
    'mock-component': MockComponent,
  },
  apiOptions: { region: 'eu' },
});
