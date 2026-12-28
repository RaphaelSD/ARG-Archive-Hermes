import Link from 'next/link';
import { Lock } from 'lucide-react';
import type { CaseFile } from '@/lib/archive-data';
import { BuyCaseButton } from './buy-case-button';

export function CaseLockedView({
  item,
  priceRub,
  isGuest,
}: {
  item: CaseFile;
  priceRub: number | null;
  isGuest: boolean;
}) {
  return (
    <div
      className="scene-page locked-case"
      style={{ backgroundImage: 'url(' + (item.cover || '/scenes/stacks.webp') + ')' }}
    >
      <section>
        <p className="eyebrow flex items-center gap-3">
          <Lock size={16} />
          {item.number}
        </p>
        <h1 className="stripe">{item.title}</h1>
        <p>{item.summary}</p>
        {priceRub && isGuest && <p>Для покупки потребуется вход в аккаунт.</p>}
        <div className="actions">
          <Link href="/" className="primary">
            ← К архиву
          </Link>
          <BuyCaseButton caseId={item.id} priceRub={priceRub} />
        </div>
      </section>
    </div>
  );
}
