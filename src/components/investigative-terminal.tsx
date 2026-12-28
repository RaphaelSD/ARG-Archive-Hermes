'use client';

import { useState, useEffect } from 'react';
import { Search, ArrowRight } from 'lucide-react';
import { evidenceTitle } from '@/lib/evidence-title';
import type { CaseTerminalConfig, HypothesisQuestion, TerminalQuery } from '@/lib/archive-data';
import { getCaseById } from '@/lib/cases/loader';

export function InvestigativeTerminal({
  caseId = '001',
  terminalConfig,
  onOpenEvidence,
  solvedQuestionIds,
  onSolveQuestion,
  isArchiveUnlocked = false,
  viewedEvidenceIds = [],
}: {
  caseId?: string;
  terminalConfig?: CaseTerminalConfig;
  onOpenEvidence?: (evidenceId: string) => void;
  solvedQuestionIds?: string[];
  onSolveQuestion?: (questionId: string) => void;
  isArchiveUnlocked?: boolean;
  viewedEvidenceIds?: string[];
}) {
  const activeConfig = terminalConfig ?? getCaseById(caseId)?.terminal;
  const questions = activeConfig?.questions ?? [];
  const databaseIndex = activeConfig?.databaseIndex ?? {};
  const queries: TerminalQuery[] = activeConfig?.queries ?? [];
  const storageKey = `arg_terminal_solved_${caseId}`;
  const [solvedIds, setSolvedIds] = useState<string[]>(solvedQuestionIds ?? []);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, { status: 'correct' | 'wrong'; message: string }>>(
    {},
  );

  // Free search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ key: string; title: string; record: string; classification: string; relatedEvidenceId?: string }>
  >([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [submitted, setSubmitted] = useState('');
  const [isArchiveBlockedNotice, setIsArchiveBlockedNotice] = useState(false);

  // Sync with external solvedQuestionIds if provided
  useEffect(() => {
    if (solvedQuestionIds) {
      setSolvedIds(solvedQuestionIds);
    }
  }, [solvedQuestionIds]);

  // Load solved state from localStorage if not provided via props
  useEffect(() => {
    if (solvedQuestionIds) return;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        setSolvedIds(JSON.parse(saved));
      }
    } catch {
      // Ignore
    }
  }, [solvedQuestionIds, storageKey]);

  const handleCheckAnswer = (q: HypothesisQuestion) => {
    const input = (answers[q.id] ?? '').trim().toLowerCase();
    if (!input) return;

    // A keyword alone also matches its negation («не кольцо»).
    const normalize = (s: string) =>
      s
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/[^а-яa-z0-9]+/g, ' ')
        .trim()
        .replace(/^это /, '');
    const normalized = normalize(input);
    const isMatch = q.acceptedKeywords.some((kw) => normalized === normalize(kw));

    if (isMatch) {
      const updated = Array.from(new Set([...solvedIds, q.id]));
      setSolvedIds(updated);
      try {
        if (!solvedQuestionIds) localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch {
        // Ignore
      }
      onSolveQuestion?.(q.id);
      setFeedback((prev) => ({
        ...prev,
        [q.id]: {
          status: 'correct',
          message:
            q.id === 'Q01'
              ? 'Открыто аналитическое заключение следователя.'
              : 'Вывод добавлен к материалам дела.',
        },
      }));
    } else {
      setFeedback((prev) => ({
        ...prev,
        [q.id]: {
          status: 'wrong',
          message: 'Проверьте вывод по материалам дела. Введите короткий ответ без пояснений.',
        },
      }));
    }
  };

  const executeSearch = (rawSearchText: string) => {
    const rawQuery = rawSearchText.trim().toLowerCase();
    if (!rawQuery) return;

    setHasSearched(true);
    setSubmitted(rawSearchText.trim());

    const queryTokens = rawQuery
      .replace(/[.,/#!$%^&*;:{}=\-_`~()?"«»]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2);

    const matches: Array<{
      key: string;
      title: string;
      record: string;
      classification: string;
      relatedEvidenceId?: string;
    }> = [];
    let blockedArchiveMatches = 0;

    // 1. Запросы из terminal.json: сопоставление по основам слов (порядок слов не важен),
    //    побеждает самый конкретный (длинный) шаблон. «часы» дают шум, «часы 1» — конкретное дело.
    const stem = (w: string) => (/^\d+$/.test(w) ? w : w.replace(/ё/g, 'е').slice(0, 3));
    const qStems = new Set(
      rawQuery
        .replace(/ё/g, 'е')
        .replace(/[^a-zа-я0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .map(stem),
    );
    const scored: Array<{ q: TerminalQuery; score: number }> = [];
    for (const q of queries) {
      let best = 0;
      for (const alias of q.aliases) {
        const aStems = alias
          .toLowerCase()
          .replace(/ё/g, 'е')
          .replace(/[^a-zа-я0-9\s]/g, ' ')
          .split(/\s+/)
          .filter(Boolean)
          .map(stem);
        if (aStems.length > 0 && aStems.every((st) => qStems.has(st))) {
          best = Math.max(best, aStems.length);
        }
      }
      if (best > 0) scored.push({ q, score: best });
    }
    const topScore = scored.reduce((m, x) => Math.max(m, x.score), 0);
    for (const { q, score } of scored) {
      if (score !== topScore) continue;
      let unlocked = true;
      if (q.unlockCondition && q.unlockCondition.type !== 'ALWAYS') {
        if (q.unlockCondition.type === 'EVIDENCE_VIEWED') {
          const target = q.unlockCondition.evidenceId ?? q.unlockCondition.targetId;
          unlocked = target ? viewedEvidenceIds.includes(target) : isArchiveUnlocked;
        } else {
          unlocked = isArchiveUnlocked;
        }
      }
      if (unlocked) {
        matches.push({
          key: q.id,
          title: q.command,
          record: q.responseText,
          classification: q.isCritical ? 'СОВПАДЕНИЕ АРХИВА // КРИТИЧЕСКИЙ МАРКЕР' : 'РЕЗУЛЬТАТ ЗАПРОСА ОВР',
        });
        q.archiveHits?.forEach((hit) => onSolveQuestion?.(hit));
      } else {
        blockedArchiveMatches++;
      }
    }

    // 2. Check legacy / structured databaseIndex
    for (const [key, val] of Object.entries(databaseIndex)) {
      const normalizedKey = key.toLowerCase();
      const normalizedTitle = val.title.toLowerCase();
      const normalizedRecord = val.record.toLowerCase();

      // Direct phrase substring match
      const directMatch =
        normalizedKey.includes(rawQuery) ||
        rawQuery.includes(normalizedKey) ||
        normalizedTitle.includes(rawQuery) ||
        normalizedRecord.includes(rawQuery);

      // Token match: all non-trivial tokens match in either key, title, or record
      const tokenMatch =
        queryTokens.length > 0 &&
        queryTokens.every(
          (token) =>
            normalizedKey.includes(token) ||
            normalizedTitle.includes(token) ||
            normalizedRecord.includes(token),
        );

      if (directMatch || tokenMatch) {
        const isEntryArchive = (val as any).isArchive || val.classification?.includes('АРХИВ');
        if (isEntryArchive && !isArchiveUnlocked) {
          blockedArchiveMatches++;
        } else {
          matches.push({ key, ...val });
        }
      }
    }

    setSearchResults(matches);
    setIsArchiveBlockedNotice(blockedArchiveMatches > 0 && matches.length === 0);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSearch(searchQuery);
  };

  return (
    <div className="terminal">
      <header className="stripe">
        <p className="eyebrow">Отдел внутренних расследований</p>
        <h2>Служебный терминал</h2>
      </header>
      <section>
        <h3>Поиск по архиву</h3>
        <form onSubmit={handleSearchSubmit}>
          <Search size={20} />
          <input
            aria-label="Поиск по архиву"
            placeholder="Предмет или сочетание улик"
            value={searchQuery}
            maxLength={100}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="submit">Найти</button>
        </form>
        {!isArchiveUnlocked && (
          <p>Чтобы получить доступ к закрытым делам, сопоставьте три материала в разделе «Синтез улик».</p>
        )}
        {isArchiveUnlocked && (
          <div className="hits">
            {['archive_hit_A118', 'archive_hit_C204'].map(
              (hit, i) =>
                solvedIds.includes(hit) && (
                  <button
                    className="outline-btn"
                    key={hit}
                    onClick={() => onOpenEvidence?.(i ? 'A02' : 'A01')}
                  >
                    {i ? 'C-204　Софи Миллер' : 'A-118　Мелисса Кейн'}
                    <ArrowRight size={17} />
                  </button>
                ),
            )}
          </div>
        )}
        {hasSearched && (
          <div role="status">
            {isArchiveBlockedNotice ? (
              <p>Совпадения есть в закрытой части архива. Сначала проверьте связь улик.</p>
            ) : searchResults.length ? (
              searchResults.map((item) => (
                <article key={item.key}>
                  <small>{item.title.replace(/^SEARCH: /, '')}</small>
                  <p>{item.record}</p>
                  {item.relatedEvidenceId && (
                    <button className="text-link" onClick={() => onOpenEvidence?.(item.relatedEvidenceId!)}>
                      Открыть материал
                    </button>
                  )}
                </article>
              ))
            ) : (
              <p>По запросу «{submitted}» совпадений нет. Попробуйте другие слова.</p>
            )}
          </div>
        )}
      </section>
      <section>
        <h3>Проверка выводов</h3>
        {!questions.length && (
          <p>
            Чтобы проверить версию, изучите журнал гостиницы. Сверьте показания портье и Вэйла с другими
            материалами.
          </p>
        )}
        {questions.map((q) => (
          <div key={q.id}>
            <p>{q.question}</p>
            {solvedIds.includes(q.id) ? (
              <>
                <p>{q.solvedContent}</p>
                {q.sourceEvidenceId && (
                  <button className="outline-btn" onClick={() => onOpenEvidence?.(q.sourceEvidenceId!)}>
                    Открыть: {evidenceTitle(q.sourceEvidenceId)}
                  </button>
                )}
              </>
            ) : (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleCheckAnswer(q);
                  }}
                >
                  <input
                    autoComplete="off"
                    aria-label={q.question}
                    placeholder="Ваш ответ"
                    maxLength={120}
                    value={answers[q.id] ?? ''}
                    onChange={(e) => {
                      const value = e.target.value;
                      setAnswers((prev) => ({ ...prev, [q.id]: value }));
                      setFeedback((prev) => {
                        const next = { ...prev };
                        delete next[q.id];
                        return next;
                      });
                    }}
                  />
                  <button type="submit">Проверить</button>
                </form>
                <p role="status">{feedback[q.id]?.message}</p>
                <details>
                  <summary>Подсказка к вопросу</summary>
                  {q.hint}
                </details>
              </>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
