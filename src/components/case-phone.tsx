'use client';

import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ChevronRight, Phone, PhoneMissed } from 'lucide-react';
import { checkStationCall } from '@/lib/engine/room12-phone';
import type { CallLogRow } from '@/lib/archive-data';

type Props = {
  calls: CallLogRow[];
  viewed: string[];
  note?: string;
  contact?: CallLogRow;
  read: (id: string) => void;
  openMap: () => void;
  dial: () => void;
};

export function CasePhone({ calls, viewed, note, contact, read, openMap, dial }: Props) {
  const [choice, setChoice] = useState<CallLogRow | null>(null);
  const station = calls.filter((c) => c.relatedIds?.includes('D06'));
  const hotel = calls.filter((c) => c.relatedIds?.includes('D05'));
  const mismatch = choice && checkStationCall(choice.time, choice.number);

  return (
    <div className="phone-book">
      <div className="stripe">
        <p className="eyebrow">Служба связи　/　11–12 октября</p>
        <h2>Телефон</h2>
      </div>
      {(station.length > 0 || note || contact) && (
        <section aria-label="Звонки с автостанции">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-2">
            <h3 className="font-display text-base">Старая автостанция · Таксофон №14</h3>
            {station.length > 0 && (
              <button className="underline underline-offset-4 text-primary" onClick={() => read('D06')}>
                Выписка службы связи
              </button>
            )}
          </div>
          {contact ? (
            <button
              onClick={dial}
              className="w-full flex items-center gap-3 bg-primary/10 border border-primary/50 py-3 px-4 text-primary"
            >
              <Phone size={17} className="shrink-0" />
              <span className="text-left">Позвонить Мэгги Брукс</span>
              <span className="ml-auto text-right font-mono whitespace-nowrap">
                {contact.number}
                <small className="block text-zinc-300">
                  {contact.time} · {contact.duration}
                </small>
              </span>
            </button>
          ) : (
            <>
              {note && (
                <p className="bg-[#e8dfca] text-[#223b54] font-hand px-4 py-2 text-[1.35rem] leading-tight">
                  {note}
                </p>
              )}
              {!station.length ? (
                <button className="mt-3 text-primary underline underline-offset-4" onClick={openMap}>
                  Найти таксофон на карте
                </button>
              ) : !note ? (
                <div className="p-3 border border-white/10 text-zinc-300">
                  <p>Кассир помнит девушку у будки. В личных вещах Клары может быть запись о звонке.</p>
                  <button
                    className="mt-2 text-primary underline underline-offset-4"
                    onClick={() => read('D03')}
                  >
                    Открыть опись вещей
                  </button>
                </div>
              ) : (
                <p className="mt-3 text-zinc-300">Какой звонок совпадает с записью в блокноте?</p>
              )}
              {station.length > 0 && (
                <div className="grid gap-2 mt-2 sm:grid-cols-3">
                  {station.map((c) => (
                    <button
                      key={c.id}
                      disabled={!note}
                      aria-pressed={choice?.id === c.id}
                      onClick={() => setChoice(c)}
                      className="flex sm:flex-col items-center justify-between p-3 gap-1 border border-white/15 bg-black/20 font-mono hover:enabled:border-primary aria-pressed:bg-primary/10 aria-pressed:border-primary"
                    >
                      <span className="text-zinc-300 text-sm">{c.time}</span>
                      <span>{c.number}</span>
                      <span className="text-zinc-300 text-sm">{c.duration}</span>
                    </button>
                  ))}
                </div>
              )}
              <div aria-live="polite">
                {mismatch && <p className="mt-2 text-amber-200">{mismatch}</p>}
                {choice && !mismatch && (
                  <button
                    onClick={dial}
                    className="flex items-center justify-center gap-2 w-full mt-3 py-3 bg-primary font-bold text-black hover:bg-white"
                  >
                    <Phone size={16} />
                    Набрать {choice.number}
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      )}
      <section aria-label="Звонки гостиницы">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h3 className="font-display text-base">АТС Pinecrest · 11–12 октября</h3>
          <button className="underline underline-offset-4 text-primary" onClick={() => read('D05')}>
            Выписка АТС
          </button>
        </div>
        <p className="text-zinc-300 mb-3">
          Время на линии включает гудки. Выберите запись, чтобы проверить, состоялся ли разговор.
        </p>
        {hotel.map((c) => {
          const missed = c.status === 'UNANSWERED';
          const Icon = missed ? PhoneMissed : c.direction === 'INCOMING' ? ArrowDownLeft : ArrowUpRight;
          return (
            <button
              key={c.id}
              onClick={() => read(c.id!)}
              className="flex items-center w-full gap-3 py-3 px-2 text-left border-t border-white/10 hover:bg-white/5"
            >
              <span className="font-mono text-sm">{c.time}</span>
              <Icon size={17} className={missed ? 'text-[#ff9584] shrink-0' : 'text-zinc-300 shrink-0'} />
              <span className="flex-1">
                <span className="block">
                  {c.caller} → {c.recipient}
                </span>
                <span className="text-sm text-zinc-300">
                  {missed ? 'Без ответа' : 'Соединение'} · {c.duration}
                </span>
              </span>
              {!viewed.includes(c.id!) && (
                <span className="size-1.5 shrink-0 rounded-full bg-red-400" title="Не изучено" />
              )}
              <ChevronRight size={15} className="text-zinc-500" />
            </button>
          );
        })}
      </section>
    </div>
  );
}
