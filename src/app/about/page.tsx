import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { Metadata } from 'next';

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
    text: 'Прочитайте рапорт. Введите название гостиницы или номер комнаты в поиск по делу. Осмотрите отметки на снимке. Esc закрывает осмотр или возвращает к предыдущему материалу.',
  },
  {
    title: '3. Проверьте показания',
    text: 'Предъявляйте свидетелям документы. Возвращайтесь к допросам после осмотра новых мест на карте.',
  },
  {
    title: '4. Сопоставьте улики',
    text: 'В «Синтезе улик» подберите по одному материалу на каждый вопрос. Проверьте хронологию в терминале и найдите в архиве похожие дела. Сдайте итоговый отчёт, чтобы увидеть реконструкцию событий.',
  },
] as const;

export default function AboutPage() {
  return (
    <div className="scene-page guide">
      <section>
        <div className="stripe">
          <div className="eyebrow">О проекте</div>
          <h1>Как вести дело</h1>
        </div>
        <ol>
          {steps.map((step, i) => (
            <li key={step.title}>
              <span>0{i + 1}</span>
              <div>
                <h2>{step.title.slice(3)}</h2>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link className="primary" href="/cases/001">
          Начать расследование <ArrowRight />
        </Link>
      </section>
    </div>
  );
}
