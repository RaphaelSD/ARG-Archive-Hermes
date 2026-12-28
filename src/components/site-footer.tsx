'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function SiteFooter() {
  const path = usePathname();
  if (path.startsWith('/cases/')) return null;
  return (
    <footer className="site-end">
      {path === '/' ? <span>Архив Белмонда</span> : <Link href="/">← К архиву</Link>}
      <Link href="/privacy">Как хранятся данные</Link>
    </footer>
  );
}
