import Link from 'next/link';
import { accountsEnabled, operatorInfo } from '@/lib/auth/availability';
import { CONSENT_VERSION } from '@/lib/auth/consent';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Согласие на обработку персональных данных — Архив Белмонда' };

export default function ConsentPage() {
  const operator = operatorInfo();
  return <article className="mx-auto max-w-3xl px-5 py-10 space-y-5 leading-relaxed">
    <h1 className="font-display text-3xl">Согласие на обработку персональных данных</h1>
    <p className="font-mono text-sm text-primary">{CONSENT_VERSION}</p>
    {!accountsEnabled() ? <p>Вход отключён. Для гостевого демо это согласие не требуется.</p> : !operator ?
      <p>Тестовый вход на компьютере разработчика. Используйте только вымышленные адреса и заметки.</p> :
      <>
        <p>Отмечая отдельное поле согласия и запрашивая код, я добровольно разрешаю оператору {operator.name}
          {' '}({operator.address}) обрабатывать мои данные для отправки кода входа, создания и защиты аккаунта,
          сохранения и восстановления хода игры и заметок.</p>
        <p>Данные включают адрес электронной почты, хеш кода, число попыток и время запросов, идентификаторы аккаунта
          и сеанса, время и версию согласия, игровой прогресс, выбранные материалы, ответы в виде игровых идентификаторов
          и текст моих заметок.</p>
        <p>Разрешаю автоматизированный сбор, запись, систематизацию, накопление, хранение, уточнение, извлечение,
          использование, предоставление исполнителям в пределах их функций, блокирование, удаление и уничтожение.
          Исполнители и функции — {operator.processors}. Согласие не распространяется на рекламу и публикацию данных.</p>
        <p>Согласие действует до достижения целей обработки, удаления аккаунта или отзыва, в зависимости от того,
          что наступит раньше. Для отзыва и удаления направлю обращение по адресу{' '}
          <a className="underline text-primary" href={'mailto:' + operator.contact}>{operator.contact}</a>.
          Гостевое демо доступно без аккаунта.</p>
      </>}
    <Link href="/privacy" className="inline-block underline text-primary">Как хранятся данные</Link>
  </article>;
}
