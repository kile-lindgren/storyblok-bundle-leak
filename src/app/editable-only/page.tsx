import { storyblokEditable } from '@storyblok/react/rsc';
import { mockBlok } from '@/fixtures/mock-blok';

export default function EditableOnlyPage() {
  return (
    <main>
      <div {...storyblokEditable(mockBlok)}>editable-only: storyblokEditable applied</div>
    </main>
  );
}
