import type { ReactNode } from 'react';
import StoryblokProvider from '@/components/StoryblokProvider';

export default function OfficialGroupLayout({ children }: { children: ReactNode }) {
  return <StoryblokProvider>{children}</StoryblokProvider>;
}
