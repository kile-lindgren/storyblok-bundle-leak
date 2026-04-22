import type { StoryblokRichTextNode } from '@storyblok/react/rsc';

type RichtextDoc = StoryblokRichTextNode<unknown>;

export const mockRichtext: RichtextDoc = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'A paragraph with a ' },
        {
          type: 'text',
          text: 'link',
          marks: [
            {
              type: 'link',
              attrs: {
                href: 'https://example.com',
                uuid: null,
                anchor: null,
                target: '_self',
                linktype: 'url',
                custom: null,
                story: null,
              },
            },
          ],
        },
        { type: 'text', text: ' inside.' },
      ],
    },
    {
      type: 'image',
      attrs: {
        src: 'https://a.storyblok.com/f/0/0x0/0/sample.jpg',
        alt: 'sample',
        title: 'sample',
      },
    },
    {
      type: 'blok',
      attrs: {
        id: 'mock-blok-id',
        body: [
          {
            _uid: 'embedded-uid',
            component: 'mock-component',
          },
        ],
      },
    },
  ],
} as RichtextDoc;
