import { accountsEnabled } from '@/lib/auth/availability';
import ArchiveHome from '@/components/ArchiveHome';

export const metadata = {
  title: 'Архив дел — Архив Белмонда',
  description:
    'Интерактивный архив детектива Джеймса Келлера: материалы дел, улики, заметки и карта Белмонда',
  openGraph: {
    title: 'Архив дел — Архив Белмонда',
    description:
      'Изучайте материалы дел, находите несостыковки и делайте собственные выводы.',
  },
};

export default function HomePage() {
  return <ArchiveHome accounts={accountsEnabled()} />;
}
