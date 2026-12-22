import type { Metadata } from 'next';
import WrappedStory from '@/components/season/WrappedStory';

export const metadata: Metadata = { title: 'Wrapped' };

// Toàn màn hình nên nằm ngoài layout (main)
export default function WrappedPage() {
  return <WrappedStory />;
}
