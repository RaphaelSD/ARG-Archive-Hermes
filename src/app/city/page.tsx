import type { Metadata } from 'next';

import { CityMap } from '@/components/city-map';

export const metadata: Metadata = {
  title: 'Белмонд — карта расследования',
  description:
    'Карта Белмонда: гостиница Pinecrest, фестиваль Riverside, бар The Lantern и другие локации расследования.',
  openGraph: {
    title: 'Белмонд — карта расследования',
    description: 'Локации, связанные с делами детектива Келлера.',
  },
};

export default function CityPage() {
  return (
    <div className="city-page">
      <CityMap />
    </div>
  );
}
