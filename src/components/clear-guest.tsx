'use client';

import { clearGuestCase } from '@/lib/engine/progress';
import { useState } from 'react';

export function ClearGuest() {
  const [message, setMessage] = useState('');
  function clear() {
    if (!window.confirm('Удалить гостевой прогресс, таймер и все заметки «Комнаты 12» в этом браузере?')) return;
    try {
      clearGuestCase('case-001');
      setMessage('Гостевые данные дела удалены из этого браузера.');
    } catch {
      setMessage('Нет доступа к хранилищу. Удалите данные сайта в настройках браузера.');
    }
  }
  return <div className="space-y-2">
    <button type="button" className="border border-primary/60 px-4 py-2 text-primary hover:bg-primary/10" onClick={clear}>
      Удалить гостевые данные дела
    </button>
    <p role="status">{message}</p>
  </div>;
}
