import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';

import { news } from '@/lib/archive-data';

export const metadata: Metadata = {
  title: 'Новости архива — Архив Белмонда',
  description: 'Обновления архива: новые дела, документы и локации, добавленные в расследование.',
  openGraph: {
    title: 'Новости архива — Архив Белмонда',
    description: 'Что нового появилось в материалах расследования.',
  },
};

export default function NewsPage() {
  return (
    <div className="scene-page news">
      <section>
        <div className="stripe">
          <div className="eyebrow">Белмонд　/　Октябрь 1999</div>
          <h1>Новости архива</h1>
        </div>
        {news.map((item, i) => (
          <Link key={item.id} href="/cases/001">
            <img
              alt=""
              src={i === 0 ? '/scenes/pinecrest.webp' : '/images/case-001/pinecrest_reception_logbook_ru.jpg'}
            />
            <div>
              <span className="eyebrow">
                {item.date}　/　{item.tag}
              </span>
              <h2>{item.title}</h2>
              <p>{item.excerpt}</p>
            </div>
            <ArrowRight />
          </Link>
        ))}
      </section>
    </div>
  );
}
