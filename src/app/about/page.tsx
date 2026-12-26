import type { Metadata } from 'next';

import { Panel } from '@/components/archive-ui';

export const metadata: Metadata = {
  title: 'О проекте — Архив Белмонда',
  description:
    'Как устроен архив Белмонда: правила доступа к материалам, заметки следователя и порядок расследования.',
  openGraph: {
    title: 'О проекте — Архив Белмонда',
    description: 'Как пользоваться архивом дел и вести собственное расследование.',
  },
};

const steps = [
  {
    title: '1. Откройте дело',
    text: 'Начните с «Комнаты 12». Демо доступно без регистрации. Гостевой прогресс сохраняется в этом браузере.',
  },
  {
    title: '2. Изучите материалы',
    text: 'Прочитайте рапорт. Введите название гостиницы или номер комнаты в консоль. Осмотрите отметки на снимке. Esc закрывает осмотр или возвращает к предыдущему материалу.',
  },
  {
    title: '3. Проверьте показания',
    text: 'Предъявляйте свидетелям документы. Возвращайтесь к допросам после осмотра новых мест на карте.',
  },
  {
    title: '4. Сопоставьте улики',
    text: 'В «Синтезе улик» подберите по одному материалу на каждый вопрос. Проверьте хронологию в терминале и попробуйте найти в архиве похожие дела.',
  },
] as const;

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-[1000px] px-4 py-6 sm:px-6">
      <Panel title="О проекте" back="Назад к архиву" backTo="/">
        <p className="-mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          «Архив Белмонда» — интерактивное расследование. Вы получаете доступ к материалам архива и ведёте дело вместе со следователем Джеймсом Келлером.
        </p>

        <ol className="mt-6 grid gap-4 sm:grid-cols-2">
          {steps.map((step) => (
            <li key={step.title} className="border border-border/60 bg-secondary/30 p-4">
              <h3 className="font-display text-base uppercase tracking-[0.06em] text-primary">{step.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{step.text}</p>
            </li>
          ))}
        </ol>

        <p className="mt-6 font-hand text-xl text-primary">
          «Истина редко лежит на поверхности. Её приходится вытаскивать из грязи.»
        </p>
      </Panel>
    </div>
  );
}
