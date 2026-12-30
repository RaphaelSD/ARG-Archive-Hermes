'use client';

import { useState, useRef } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Window } from './inspection';
import { checkReport, reportQuestions } from '@/lib/engine/room12-report';

export function Report({
  answers,
  change,
  close,
  read,
  finish,
}: {
  answers: string[];
  change: (answers: string[]) => void;
  close: () => void;
  read: (id: string) => void;
  finish: () => void;
}) {
  const [errors, setErrors] = useState<number[]>([]);
  const fields = useRef<(HTMLInputElement | null)[]>([]);
  return (
    <Window title="Итоговый отчёт" close={close}>
      <form
        className="report"
        onSubmit={(e) => {
          e.preventDefault();
          const wrong = checkReport(answers).flatMap((ok, i) => (ok ? [] : [i]));
          if (!wrong.length) {
            finish();
            return;
          }
          setErrors(wrong);
          fields.current[wrong[0]]?.focus();
        }}
      >
        <p>Ответьте коротко. Можно вернуться к уликам, не теряя ответов. Не вводите личные данные.</p>
        {reportQuestions.map((q, i) => (
          <section key={q.source + i}>
            <label htmlFor={'answer-' + i}>
              0{i + 1}　{q.text}
            </label>
            <input
              id={'answer-' + i}
              ref={(node) => {
                fields.current[i] = node;
              }}
              autoComplete="off"
              maxLength={90}
              value={answers[i] || ''}
              placeholder={q.format}
              aria-invalid={errors.includes(i)}
              onChange={(e) => {
                const next = answers.slice();
                next[i] = e.target.value;
                change(next);
                setErrors(errors.filter((id) => id !== i));
              }}
            />
            {errors.includes(i) && <p role="alert">Проверьте вывод или сократите ответ. {q.hint}</p>}
            <button type="button" className="text-link" onClick={() => read(q.source)}>
              {q.label}
            </button>
            {i === 2 && (
              <button type="button" className="text-link" onClick={() => read('A02')}>
                Карточка C-204
              </button>
            )}
          </section>
        ))}
        <footer>
          <button type="button" onClick={close}>
            К материалам
          </button>
          <button className="primary" type="submit">
            Сдать отчёт <ArrowRight size={17} />
          </button>
        </footer>
      </form>
    </Window>
  );
}

const chapters = [
  {
    time: '11 октября　/　22:15',
    title: 'Возвращение',
    image: '/scenes/pinecrest.webp',
    text: 'Клара вернулась в Pinecrest со спутником. В 22:25 портье услышал, как хлопнула входная дверь. Кто именно вышел, он не видел.',
  },
  {
    time: '12 октября　/　00:31',
    title: 'Без ответа',
    image: '/scenes/phone.webp',
    text: 'На звонок в номер 12 никто не ответил. По оценке эксперта, Клара погибла от удушения около часа ночи. Запись об обходе в 01:20 портье внёс позже. Подтвердить, что в коридоре никого не было, он не мог.',
  },
  {
    time: 'Архив ОВР　/　A-118 и C-204',
    title: 'Третья отметка',
    image: '/images/case-001/macro_watch.jpg',
    text: 'У Мелиссы Кейн стрелки застыли на единице. У Софи Миллер — на двойке. У Клары — на тройке. В каждом деле зеркало закрыто чёрной тканью и исчезло кольцо. Келлер просит вновь открыть оба дела.',
  },
];

export function Ending({
  initial,
  review,
  home,
  reset,
}: {
  initial: number;
  review: () => void;
  home: () => void;
  reset: () => void;
}) {
  const [index, setIndex] = useState(initial);
  const page = chapters[index];
  return (
    <div
      className="scene-page locked-case finale"
      style={page ? { backgroundImage: 'url(' + page.image + ')' } : undefined}
    >
      <section aria-live="polite" key={index}>
        <div className="stripe">
          <p className="eyebrow">
            {page ? 'Реконструкция　/　0' + (index + 1) + ' из 03' : 'Дело 001　/　Комната 12　/　100%'}
          </p>
          <h1>{page?.title ?? 'Демо пройдено'}</h1>
          {page && <p>{page.time}</p>}
        </div>
        <p>
          {page?.text ??
            'Отчёт принят. Келлер обнаружил связь между тремя делами. Личность преступника пока не установлена.'}
        </p>
        {!page && <p className="signature">«Почему он ведёт счёт?»</p>}
        <div className="actions">
          {page ? (
            <>
              {index > 0 && (
                <button className="bare" onClick={() => setIndex(index - 1)}>
                  <ArrowLeft />
                  Назад
                </button>
              )}
              <button className="primary" onClick={() => setIndex(index + 1)}>
                {index === chapters.length - 1 ? 'К итогам' : 'Дальше'} <ArrowRight />
              </button>
              {index < chapters.length - 1 && (
                <button className="text-link" onClick={() => setIndex(chapters.length)}>
                  Пропустить
                </button>
              )}
            </>
          ) : (
            <>
              <button className="primary" onClick={home}>
                Вернуться в архив <ArrowRight />
              </button>
              <button className="text-link" onClick={review}>
                К материалам дела
              </button>
              <button className="text-link" onClick={() => setIndex(0)}>
                Повторить реконструкцию
              </button>
              <button className="text-link text-sm" onClick={reset}>
                Начать заново
              </button>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
