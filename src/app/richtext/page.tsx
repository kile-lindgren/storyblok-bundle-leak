import { setComponents, StoryblokServerRichText } from '@storyblok/react/rsc';
import { Mark } from '@tiptap/core';
import MockComponent from '@/components/MockComponent';
import { mockRichtext } from '@/fixtures/mock-richtext';

setComponents({
  'mock-component': MockComponent,
});

const LinkExtension = Mark.create({
  name: 'link',
  addAttributes() {
    return {
      href: { default: null },
      uuid: { default: null },
      anchor: { default: null },
      target: { default: null },
      linktype: { default: null },
      custom: { default: null },
      story: { default: null },
    };
  },
  renderHTML({ HTMLAttributes }) {
    return ['a', HTMLAttributes, 0];
  },
});

const richTextExtensions = {
  link: LinkExtension,
};

export default function RichtextPage() {
  return (
    <main>
      richtext:
      <StoryblokServerRichText
        doc={mockRichtext as never}
        tiptapExtensions={richTextExtensions}
      />
    </main>
  );
}
