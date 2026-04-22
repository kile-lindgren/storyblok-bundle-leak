import type { ReactNode } from 'react';

export const metadata = {
  title: 'Storyblok RSC Bundle Leak MVP',
  description: 'Per-route isolation of @storyblok/react/rsc import patterns',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
