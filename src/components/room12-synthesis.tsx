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
    question: 'Что указывает на намеренную остановку механизма?',
    hint: 'На общем снимке приблизьте тумбочку у кровати.',
    answers: ['P03'],
    options: ['P07', 'D04', 'P03', 'D05', 'D01'],
  },
  {
    name: 'Пропажа',
    question: 'Где есть след пропавшей вещи или указание на её отсутствие?',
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
  onConfirm: () => void;
};

// Older saves stored an unordered triple. Preserve every valid match in its new slot.
export function orderPicks(picks: string[]) {
  const ordered = steps.map((step) => picks.find((id) => step.answers.includes(id)) ?? '');
  picks.forEach((id, i) => {
    if (!ordered[i] && !ordered.includes(id) && steps[i]?.options.includes(id)) ordered[i] = id;
  });
  return ordered;
}

export function Room12Synthesis({ materials, picks, onPick, onClose, onConfirm }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEscape(true, onClose, 'nested');
  const [index, setIndex] = useState(
    Math.max(
      0,
      picks.findIndex((id) => !id),
    ),
  );
  const [checked, setChecked] = useState(false);
  const step = steps[index];
  const matches = steps.map(
    (s, i) => s.answers.includes(picks[i]) && materials.some((m) => m.id === picks[i]),
  );
  const choices = step.options
    .map((id) => materials.find((m) => m.id === id))
    .filter((m): m is CaseMaterial => !!m);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const choose = (id: string) => {
    setChecked(false);
    const next = picks.map((prev, i) => (i === index ? id : prev === id ? '' : prev));
    onPick(next);
    const empty = next.indexOf('');
    if (empty >= 0) setIndex(empty);
  };
  const check = () => {
    const wrong = matches.indexOf(false);
    if (wrong < 0) onConfirm();
    else {
      setChecked(true);
      setIndex(wrong);
    }
  };

  return (
    <dialog ref={dialog} aria-labelledby="synthesis-title" className="synthesis" onCancel={onClose}>
      <header>
        <div className="stripe">
          <p className="eyebrow">Анализ　/　0{index + 1} из 03</p>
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
            <button key={s.name} aria-pressed={index === i} onClick={() => setIndex(i)}>
              <span>
                0{i + 1}　{s.name} {checked && matches[i] && <Check size={18} />}
              </span>
              <div>
                {img ? <img alt="" src={img} /> : m ? <FileText /> : <Plus />}
                <span>{m?.title.replace(/^.*?: /, '') || 'Выбрать материал'}</span>
              </div>
            </button>
          );
        })}
      </div>
      <p className="choice-instruction">
        Выберите материал для раздела «{step.name}». Если нужного нет, вернитесь к делу и продолжите поиск.
      </p>
      <div className="choices">
        {choices.map((m) => (
          <button key={m.id} onClick={() => choose(m.id)} aria-pressed={picks[index] === m.id}>
            {imageOf(m) ? <img alt="" src={imageOf(m)} /> : <FileText />}
            {m.title}
          </button>
        ))}
      </div>
      {checked && !matches[index] && (
        <p role="status">Эта улика не отвечает на вопрос. Остальные материалы сохранены.</p>
      )}
      <details key={index}>
        <summary>Где искать ещё?</summary>
        <p>{step.hint}</p>
      </details>
      <footer>
        <button onClick={onClose} className="text-link">
          К материалам
        </button>
        <button className="primary" onClick={check} disabled={!picks.every(Boolean)}>
          ПРОВЕРИТЬ СВЯЗЬ
        </button>
      </footer>
    </dialog>
  );
}
