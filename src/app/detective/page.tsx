import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';

import { detective } from '@/lib/archive-data';

export const metadata: Metadata = {
  title: 'Следователь Джеймс Келлер — Архив Белмонда',
  description:
    'Личное дело следователя Джеймса Келлера: биография, дела в производстве и следственные материалы.',
  openGraph: {
    title: 'Следователь Джеймс Келлер — Архив Белмонда',
    description: 'Личное дело следователя Джеймса Келлера.',
  },
};

export default function DetectivePage() {
  return (
    <div className="scene-page detective">
      <section>
        <div className="stripe">
          <div className="eyebrow">Личное дело　/　ОВР</div>
          <h1>{detective.name}</h1>
          <p>{detective.role}</p>
        </div>
        <dl>
          {[
            ['Возраст', detective.age],
            ['Стаж', detective.experience],
            ['Отдел', 'Внутренние расследования'],
          ].map(([field, value]) => (
            <div key={field}>
              <dt>{field}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p>{detective.bio}</p>
        <span className="signature">Дж. Келлер</span>
      </section>
      <Link className="assignment" href="/cases/001">
        <img alt="" src="/scenes/room.webp" />
        <div className="stripe">
          <div className="eyebrow">В производстве</div>
          <h2>001　Комната 12</h2>
        </div>
        <span>Открыть дело</span>
        <ArrowRight />
      </Link>
    </div>
  );
}
