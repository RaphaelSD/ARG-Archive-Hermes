'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Lock, Play, ArrowUpRight } from 'lucide-react';
import { cases } from '@/lib/archive-data';
import { FREE_CASE_IDS, normalizeCaseId } from '@/lib/payments/config';

export default function ArchiveHome({ accounts = false }: { accounts?: boolean }) {
  const [started, setStarted] = useState(false);
  const [completedCases, setCompletedCases] = useState<Record<string, boolean>>({});

  const [unlockedCases, setUnlockedCases] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(FREE_CASE_IDS.map((id) => [id, true])),
  );

  useEffect(() => {
    let active = true;
    const catalog = accounts
      ? fetch('/api/cases', { cache: 'no-store' }).then((res) => (res.ok ? res.json() : null))
      : Promise.resolve({ isGuest: true, cases: [] });
    catalog
      .then((data) => {
        if (!active || !data?.cases) return;
        if (data.isGuest) {
          try {
            const guest = JSON.parse(localStorage.getItem('arg_case_state_case-001') ?? '{}');
            const done =
              guest.solvedQuestions?.includes('case_completed') ||
              localStorage.getItem('arg_case_001_status') === 'completed' ||
              localStorage.getItem('arg_case_status_001') === 'completed';
            setStarted(!!guest.viewedEvidence?.length);
            setCompletedCases({ '001': Boolean(done) });
          } catch {}
          return;
        }
        const unlocked: Record<string, boolean> = Object.fromEntries(FREE_CASE_IDS.map((id) => [id, true]));
        const completed: Record<string, boolean> = {};
        for (const c of data.cases) {
          const id = normalizeCaseId(c.slug);
          if (c.accessStatus === 'unlocked') unlocked[id] = true;
          if (id === '001') setStarted(c.progress > 0);
          if (c.progress === 100) completed[id] = true;
        }
        setCompletedCases(completed);
        setUnlockedCases(unlocked);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [accounts]);

  return (
    <div className="archive">
      <section className="home-scene">
        <div className="stripe">
          <p className="eyebrow">Отдел внутренних расследований</p>
          <h1>Архив дел</h1>
          <p className="dateline">Белмонд　/　Октябрь 1999</p>
        </div>
        <p className="premise">
          В запертом номере нашли Клару Вэнс. Для молодого следователя Джеймса Келлера это первое
          самостоятельное дело. Что скрывает журнал гостиницы?
        </p>
        <div className="actions">
          <Link className="primary" href="/cases/001">
            <Play size={17} fill="currentColor" />
            {completedCases['001']
              ? 'Итоги расследования'
              : started
                ? 'Продолжить дело'
                : 'Начать расследование'}
          </Link>
          <Link className="text-link" href="/about">
            Демо без регистрации
          </Link>
        </div>
      </section>
      <nav className="covers" aria-label="Дела архива">
        {cases.slice(0, 3).map((item) => {
          const id = normalizeCaseId(item.id);
          return (
            <Link key={id} href={'/cases/' + id} className="cover" data-open={!!unlockedCases[id]}>
              <img src={item.cover} alt="" />
              <span className="cover-state">
                {unlockedCases[id] ? (
                  <ArrowUpRight />
                ) : (
                  <>
                    <Lock size={15} />
                    Скоро
                  </>
                )}
              </span>
              <span className="eyebrow">
                Дело {id} {completedCases[id] && <b>ПРОЙДЕНО</b>}
              </span>
              <h2>{item.title}</h2>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
