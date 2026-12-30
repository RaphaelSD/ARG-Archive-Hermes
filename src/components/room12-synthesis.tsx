'use client';

import { Check, FileText, Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useEscape } from './use-escape';
import { imageOf } from './inspection';
import type { CaseMaterial } from './CaseInvestigationLayout';

const steps = [
  {
    name: 'Обстановка',
    question: 'Что в комнате специально закрыли от глаз?',
    hint: 'Осмотрите левую часть общего снимка номера.',
    answers: ['P02'],
    options: ['P01', 'P02', 'P04', 'P09', 'D01'],
  },
  {
    name: 'Время',
    question: 'На каком снимке видно, что часы остановили вручную?',
    hint: 'На общем снимке приблизьте тумбочку у кровати.',
    answers: ['P03'],
    options: ['P07', 'D04', 'P03', 'D05', 'D01'],
  },
  {
    name: 'Пропажа',
    question: 'Какой материал подтверждает, что одна из вещей Клары пропала?',
    hint: 'Сравните опись личных вещей с актом вскрытия. Подумайте, кто мог видеть Клару в день фестиваля.',
    answers: ['D03', 'P06', 'clue_ring_confirmed_stolen'],
    options: ['D01', 'P08', 'D03', 'P06', 'clue_ring_confirmed_stolen', 'P07'],
  },
];

type Props = {
  materials: CaseMaterial[];
  picks: string[];
  onPick: (ids: string[]) => void;
  onClose: () => void;
  onInvestigate: (id: string) => void;
  onConfirm: () => void;
};

// Older saves may contain an unordered triple or unverified guesses.
export function orderPicks(picks: string[]) {
  return steps.map(step => picks.find(id => step.answers.includes(id)) ?? '');
}

export function Room12Synthesis({ materials, picks, onPick, onClose, onInvestigate, onConfirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEscape(true, onClose, 'nested');
  const matches = steps.map(
    (s, i) => s.answers.includes(picks[i]) && materials.some(m => m.id === picks[i]),
  );
  const count = matches.filter(Boolean).length;
  const complete = count === steps.length;
  const [index, setIndex] = useState(() => Math.max(0, matches.indexOf(false)));
  const [feedback, setFeedback] = useState('');
  const step = steps[index];
  const choices = step.options
    .map(id => materials.find(m => m.id === id))
    .filter((m): m is CaseMaterial => !!m);
  const canAnswer = choices.some(m => step.answers.includes(m.id));
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const selectStep = (i: number) => {
    setIndex(i);
    setFeedback('');
  };
  const choose = (id: string) => {
    if (!step.answers.includes(id)) {
      setFeedback('Эта улика не отвечает на вопрос. Попробуйте другой материал.');
      return;
    }
    onPick(picks.map((prev, i) => i === index ? id : prev));
    const next = matches.findIndex((matched, i) => !matched && i !== index);
    if (next >= 0) setIndex(next);
    setFeedback(next < 0 ? '' : 'Улика подходит. Выбор сохранён.');
    dialog.current?.scrollTo({ top: 0 });
  };
  const message = feedback || (complete
    ? 'Все три улики собраны. Проверьте связь, чтобы открыть поиск по архиву.'
    : canAnswer ? 'Выберите один материал. Верный ответ сохранится автоматически.'
    : 'Нужной улики пока нет. Вернитесь к материалам дела.');

  return (
    <dialog ref={dialog} aria-labelledby="synthesis-title" className="synthesis" onCancel={onClose}>
      <header>
        <div className="stripe">
          <p className="eyebrow">Подтверждено {count} из 3</p>
          <h2 id="synthesis-title">Синтез улик</h2>
        </div>
        <button className="bare" onClick={onClose} aria-label="Закрыть синтез">
          <X />
        </button>
      </header>
      <p aria-live="polite">{step.question}</p>
      <div className="slots">
        {steps.map((s, i) => {
          const m = materials.find((d) => d.id === picks[i]);
          const img = m && imageOf(m);
          return (
            <button key={s.name} aria-pressed={index === i} onClick={() => selectStep(i)}>
              <span>
                <span className="step-number">0{i + 1}</span>{s.name} {matches[i] && <Check size={15} aria-label="Подтверждено" />}
              </span>
              <div>
                {img ? <img alt="" src={img} /> : m ? <FileText /> : <Plus />}
                <span>{m?.title.replace(/^.*?: /, '') || 'Выбрать материал'}</span>
              </div>
            </button>
          );
        })}
      </div>
      <p role="status" className="choice-instruction">{message}</p>
      {canAnswer ? (
        <div className="choices">
          {choices.map((m) => (
            <button key={m.id} onClick={() => choose(m.id)} aria-pressed={picks[index] === m.id}>
              {imageOf(m) ? <img alt="" src={imageOf(m)} /> : <FileText />}
              {m.title}
            </button>
          ))}
        </div>
      ) : (
        <button className="primary" onClick={() => onInvestigate(index === 2 ? 'D03' : 'P01')}>
          {index === 2 ? 'Открыть опись' : 'Осмотреть номер'}
        </button>
      )}
      <details key={index}>
        <summary>Где искать ещё?</summary>
        <p>{step.hint}</p>
      </details>
      <footer>
        <button onClick={onClose} className="text-link">
          К материалам
        </button>
        <button className="primary" onClick={onConfirm} disabled={!complete}>
          ПРОВЕРИТЬ СВЯЗЬ
        </button>
      </footer>
    </dialog>
  );
}
