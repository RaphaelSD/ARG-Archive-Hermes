import '@fontsource-variable/oswald';
import '@fontsource-variable/caveat';
import '@fontsource/pt-sans/400.css';
import '@fontsource/pt-sans/700.css';
import './globals.css';
import './belmond.css';
import './investigation.css';
import type { Metadata } from 'next';

import { accountsEnabled } from '@/lib/auth/availability';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';

// Account availability is a runtime setting, also on the home page.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Архив Белмонда — дела детектива Келлера',
  description:
    'Интерактивный архив отдела внутренних расследований: дела, улики, заметки следователя и карта Белмонда',
  openGraph: {
    title: 'Архив Белмонда — дела детектива Келлера',
    description:
      'Изучайте материалы дел, находите несостыковки и делайте собственные выводы.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className="dark">
      <body>
        <div className="flex min-h-screen flex-col">
          <SiteHeader allowLogin={accountsEnabled()} />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
