'use client';

import { Check, FileText, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useEscape } from './use-escape';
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
    <dialog ref={dialog} aria-labelledby="synthesis-title" onCancel={onClose}
      className="m-auto max-h-[90dvh] w-[min(94vw,620px)] overflow-y-auto border border-[#796543] bg-[#12161e] text-zinc-100 shadow-2xl backdrop:bg-black/80">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
        <h2 id="synthesis-title" className="font-display text-xl uppercase tracking-wide">Синтез улик</h2>
        <button type="button" onClick={onClose} className="p-2 hover:text-primary" aria-label="Закрыть синтез"><X size={18}/></button>
      </div>
      <div className="space-y-4 p-4 sm:p-5">
        <p className="text-sm text-zinc-300">Подтверждено {count} из 3</p>
        <div className="grid grid-cols-3 gap-1.5">
          {steps.map((s, i) => (
            <button key={s.name} type="button" aria-pressed={index === i} onClick={() => selectStep(i)}
              className="min-w-0 border-b-2 border-white/10 bg-black/20 px-1 py-2 sm:px-2 text-left text-sm aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary">
              <span className="flex items-center gap-1 text-xs sm:text-sm">{matches[i] && <Check size={13} aria-label="Подтверждено"/>}{s.name}</span>
              <span className="block truncate text-xs text-zinc-400">{materials.find(m => m.id === picks[i])?.title.replace(/^.*?: /,'') ?? 'Выбрать'}</span>
            </button>
          ))}
        </div>
        <h3 aria-live="polite" className="font-display text-lg">{step.question}</h3>
        <p role="status" className="text-sm text-amber-100">{message}</p>
        {canAnswer ? <div className="grid gap-2 sm:grid-cols-2">
          {choices.map(m => (
            <button key={m.id} type="button" onClick={() => choose(m.id)} aria-pressed={picks[index] === m.id}
              className="flex items-center gap-3 border border-white/10 bg-[#0c0f14] p-2 text-left text-sm hover:border-primary/50 aria-pressed:border-primary">
              {m.kind === 'photo' ? <img alt="" src={m.mediaUrl || m.image_asset || m.content} className="h-11 w-16 shrink-0 object-cover" />
                : <FileText className="mx-5 size-6 shrink-0 text-zinc-400"/>}
              {m.title}
            </button>
          ))}
        </div> : (
          <button type="button" className="w-full bg-[#d3b071] px-3 py-3 text-sm font-bold text-black"
            onClick={() => onInvestigate(index === 2 ? 'D03' : 'P01')}>
            {index === 2 ? 'Открыть опись' : 'Осмотреть номер'}
          </button>
        )}
        <details key={index} className="text-sm text-zinc-300">
          <summary className="text-primary cursor-pointer">Где искать ещё?</summary>
          <p className="pt-1">{step.hint}</p>
        </details>
        <div className="flex items-center justify-between gap-2">
          <button onClick={onClose} type="button" className="text-sm text-zinc-300 hover:text-white">К материалам</button>
          <button onClick={onConfirm} type="button" disabled={!complete}
            className="bg-[#d3b071] px-4 py-2 font-display text-sm text-black disabled:opacity-50">ПРОВЕРИТЬ СВЯЗЬ</button>
        </div>
      </div>
    </dialog>
  );
}
