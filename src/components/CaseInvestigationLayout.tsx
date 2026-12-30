'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  FileText,
  Image as ImageIcon,
  Phone,
  User,
  MapPin,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  Search,
  Lightbulb,
  BookText,
  Columns,
  X,
  Terminal,
  RotateCcw,
  Clock,
  MessageSquare,
  FolderOpen,
  Network,
  PencilLine,
  ArrowLeft,
  CircleHelp,
} from 'lucide-react';
import { Report, Ending } from './case-ending';
import { Brand } from './brand';
import { Window, Photograph, Zoom, Comparison, imageOf } from './inspection';
import { CasePhone } from './case-phone';
import { Room12Synthesis, orderPicks } from './room12-synthesis';
import { useEscape } from './use-escape';
import { useCaseEngine } from '@/lib/engine/useCaseEngine';
import { isConditionMet } from '@/lib/engine/evaluator';
import { BackgroundMusic } from '@/components/background-music';
import { InterviewDialog } from '@/components/interview-dialog';
import { CityMap } from '@/components/city-map';
import { InvestigativeTerminal } from '@/components/investigative-terminal';
import { type CaseFile } from '@/lib/archive-data';

export type HotspotItem = {
  id: string;
  name: string;
  x: number; // percentage
  y: number; // percentage
  iconType?: 'dot' | 'user';
  description: string;
  resultEvidenceId?: string;
  targetPhotoId?: string;
};

export type CaseMaterial = {
  id: string;
  type?: 'photo' | 'document' | 'map' | 'call';
  kind?: 'photo' | 'document' | 'map' | 'call';
  title: string;
  subTitle?: string;
  description?: string;
  content?: string;
  mediaUrl?: string;
  image_asset?: string;
  source?: string;
  date?: string;
  author?: string;
  note?: string;
  subNote?: string;
  search_tags?: string[];
  hotspots?: HotspotItem[];
  unlockCondition?: import('@/lib/engine/types').UnlockCondition;
  autoUnlock?: boolean;
  unlockedByDefault?: boolean;
  access_level?: 'unlocked' | 'locked' | 'hidden';
  duration?: string;
  caller?: string;
  recipient?: string;
  summary?: string;
  transcript?: string;
};

export type CaseCharacter = {
  id: string;
  name: string;
  role: string;
  status: string;
  age?: string;
  profession?: string;
  address?: string;
  avatarUrl?: string;
  image_asset?: string;
  description?: string;
  linkedEvidence?: string[];
};

const deskTools = [
  { id: 'phone', label: 'ТЕЛЕФОН', icon: Phone },
  { id: 'interviews', label: 'ДОПРОСЫ', icon: MessageSquare },
  { id: 'map', label: 'КАРТА', icon: MapPin },
  { id: 'terminal', label: 'ТЕРМИНАЛ', icon: Terminal },
] as const;

const TOTAL_INVESTIGATION_TIME = 20 * 60; // 20 минут в секундах (1200 сек)

const formatTime = (seconds: number) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export default function CaseInvestigationLayout({
  caseFile,
  userId,
  playerEmail = '',
}: {
  caseFile: CaseFile;
  userId?: number;
  playerEmail?: string;
}) {
  const firstId = caseFile.intro?.startingClues?.[0]?.evidenceId ?? caseFile.documents[0]?.id ?? 'D01';
  const [materialTrail, setMaterialTrail] = useState([firstId]);
  const selectedItemId = materialTrail[materialTrail.length - 1];
  const [drawer, setDrawer] = useState<'materials' | 'people' | 'diary' | null>(null);
  const [mapStart, setMapStart] = useState<string>();
  const [showHelp, setShowHelp] = useState(false);
  const showMap = (id?: string) => {
    setMapStart(id);
    setActivePanel('map');
  };
  const openMaterial = (id: string, fromHotspot = false) => {
    setMaterialTrail((trail) => {
      // Reopening an earlier item unwinds the trail. Paging through photos
      // stays in one gallery, while a close-up has its own return point.
      const previous = trail.indexOf(id);
      if (previous >= 0) return trail.slice(0, previous + 1);
      const isPhoto = (item: string) => photosList.some((photo) => photo.id === item);
      const paging = !fromHotspot && isPhoto(id) && isPhoto(trail[trail.length - 1]);
      return [...(paging ? trail.slice(0, -1) : trail), id];
    });
    setDrawer(null);
    setUnlockFeedback(null);
  };
  const [selectedCharacterId, setSelectedCharacterId] = useState<string>('char_clara');

  const [synthesisOpen, setSynthesisOpen] = useState(false);

  const [collapsed, setCollapsed] = useState<string[]>(['Планы']);

  // Поиск и ввод ключей разблокировки
  const [keyInput, setKeyInput] = useState('');
  const [unlockFeedback, setUnlockFeedback] = useState<{
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  // Модальные окна
  const [activeHotspotModal, setActiveHotspotModal] = useState<HotspotItem | null>(null);
  const [isInspectModalOpen, setIsInspectModalOpen] = useState(false);
  const [isHintModalOpen, setIsHintModalOpen] = useState(false);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);

  const unlockInputRef = useRef<HTMLInputElement>(null);

  // Игровой движок: допросы, карта, терминал, хотспоты. Хранит состояние расследования
  // (просмотренные улики, заданные вопросы, исследованные места) и проверяет условия разблокировки.
  const engine = useCaseEngine({ caseFile, userId });
  const [activePanel, setActivePanel] = useState<(typeof deskTools)[number]['id'] | null>(null);
  const [activeInterviewId, setActiveInterviewId] = useState<string | null>(null);

  // ----------------------------------------------------------
  // Таймер, черновик и окончание дела
  // ----------------------------------------------------------

  const { state, markEvidenceViewed, isLoaded } = engine;
  const deductionPicks = orderPicks(state.deductionPicks ?? []);
  const notesText = state.notes?.find((n) => n?.id === 'notebook')?.text ?? '';
  const [reviewing, setReviewing] = useState(false);
  const completed = state.solvedQuestions.includes('case_completed');
  const isFinaleActive = completed && !reviewing;
  const [reportOpen, setReportOpen] = useState(false);
  const [reconstruct, setReconstruct] = useState(false);
  const [answers, setAnswers] = useState<string[]>([]);
  const draftKey = 'arg_report_' + engine.scope;
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey) || '[]');
      if (Array.isArray(saved) && saved.every((v) => typeof v === 'string')) setAnswers(saved);
    } catch {}
  }, [draftKey]);
  const changeAnswers = (next: string[]) => {
    setAnswers(next);
    try {
      localStorage.setItem(draftKey, JSON.stringify(next));
    } catch {}
  };
  const timerKey = 'arg_timer_end_' + engine.scope;
  const [deadline, setDeadline] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TOTAL_INVESTIGATION_TIME);
  const isTimerExpired = !completed && timeLeft === 0;
  useEffect(() => {
    if (!isLoaded || completed) return;
    let saved = 0;
    try {
      saved = Number(localStorage.getItem(timerKey));
    } catch {}
    setDeadline(Number.isFinite(saved) && saved > 0 ? saved : Date.now() + TOTAL_INVESTIGATION_TIME * 1000);
  }, [timerKey, isLoaded, completed]);

  useEffect(() => {
    if (!deadline || completed) return;
    try {
      localStorage.setItem(timerKey, String(deadline));
    } catch {}
    const tick = () => setTimeLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [timerKey, deadline, completed]);

  const allDocuments: CaseMaterial[] = useMemo(
    () =>
      caseFile.documents.map((d) => ({
        ...d,
        kind: d.kind as CaseMaterial['kind'],
        description: d.meta,
        hotspots: d.hotspots?.map((h) => ({ ...h, name: h.title, x: h.x * 100, y: h.y * 100 })),
      })),
    [caseFile.documents],
  );

  const callLog = caseFile.callLog?.rows ?? [];
  const phoneRows = callLog.filter((c) => isConditionMet(c.unlockCondition, state));
  const allCalls: CaseMaterial[] = phoneRows.map((c) => ({
    id: c.id!,
    kind: 'call',
    title: `Звонок в ${c.time}`,
    date: `${c.date}.1999`,
    content: `${c.caller} → ${c.recipient}\n${c.number} · ${c.time}\nВремя на линии — ${c.duration}\nСтатус — ${c.status === 'UNANSWERED' ? 'без ответа' : 'соединение установлено'}\n\n${c.summary}`,
  }));
  const knowsMaggie = engine.availableInterviews.some((i) => i.id === 'I01');
  const hasInventory = state.viewedEvidence.includes('D03');
  const hasStationLog = state.viewedEvidence.includes('D06');
  const stationLead = (hasInventory || hasStationLog) && !knowsMaggie;
  const phoneNote = hasInventory ? allDocuments.find((d) => d.id === 'D03')?.description : undefined;

  const allPeople = caseFile.people ?? [];
  const timelineEntries = caseFile.timeline.filter((t) => isConditionMet(t.unlockCondition, state));

  // A tag grants access, but only opening the document counts as reading it.
  const unlocked = new Set([firstId, ...(state.unlockedDocuments ?? []), ...state.viewedEvidence]);
  for (const doc of allDocuments) {
    if (doc.autoUnlock && doc.unlockCondition && isConditionMet(doc.unlockCondition, state))
      unlocked.add(doc.id);
  }
  const isDocUnlocked = (id: string) => unlocked.has(id);
  const canRead = isDocUnlocked(selectedItemId) || allCalls.some((c) => c.id === selectedItemId);
  useEffect(() => {
    if (isLoaded && canRead) markEvidenceViewed(selectedItemId);
  }, [selectedItemId, isLoaded, canRead, markEvidenceViewed]);

  // Открыть материал из окна допроса, карты или терминала
  const openEvidenceFromPanel = (evidenceId: string) => {
    if (isDocUnlocked(evidenceId)) {
      setUnlockFeedback(null);
      openMaterial(evidenceId);
      setActivePanel(null);
    } else {
      setUnlockFeedback({
        message: 'Этот материал пока недоступен. Продолжайте расследование.',
        type: 'info',
      });
    }
  };

  // Разделение материалов по типам
  const docsList = useMemo(() => {
    return allDocuments.filter((d) => d.kind === 'document');
  }, [allDocuments]);

  const photosList = useMemo(() => {
    return allDocuments.filter((d) => d.kind === 'photo');
  }, [allDocuments]);

  const mapsList = useMemo(() => {
    return allDocuments.filter((d) => d.kind === 'map');
  }, [allDocuments]);

  const currentItem: CaseMaterial = (canRead && allDocuments.find((d) => d.id === selectedItemId)) ||
    allCalls.find((c) => c.id === selectedItemId) ||
    allDocuments.find((d) => d.id === firstId) ||
    allDocuments[0] || { id: '', title: '' };
  const inspectionImage = imageOf(currentItem);
  const previewMap = currentItem.id === 'MAP-01';

  // Interview availability isn't evidence of someone's identity. A surname lookup
  // records a single dossier, never a whole document or another person's interview.
  const knownPeople = allPeople.filter((person) =>
    person.id === 'char_maggie'
      ? knowsMaggie
      : ['char_clara', 'char_julia'].includes(person.id) ||
        state.viewedEvidence.includes('person:' + person.id) ||
        person.linkedEvidence?.some((id) => state.viewedEvidence.includes(id)),
  );
  const activeCharacter = knownPeople.find((p) => p.id === selectedCharacterId) ?? knownPeople[0];
  const availableInterviews = engine.availableInterviews.filter((iv) =>
    knownPeople.some((p) => p.id === iv.personId),
  );
  const interview = availableInterviews.find((iv) => iv.personId === activeCharacter?.id);
  const showPerson = (id: string) => {
    setSelectedCharacterId(id);
    setDrawer('people');
  };
  const readFile = (id: string) => {
    const document = allDocuments.find((d) => d.id === id);
    if (document && !isDocUnlocked(id)) {
      if (!isConditionMet(document.unlockCondition, state)) return;
      engine.unlockDocuments([id]);
    }
    setActivePanel(null);
    setUnlockFeedback(null);
    openMaterial(id);
  };
  const openInterview = (id: string) => {
    setActiveInterviewId(id);
    setActivePanel('interviews');
  };
  const deductionCandidates = allDocuments.filter((d) => isDocUnlocked(d.id));
  const deductionConfirmed = engine.isArchiveUnlocked;
  const archiveMatchFound =
    deductionConfirmed &&
    ['archive_hit_A118', 'archive_hit_C204'].every((id) => state.solvedQuestions.includes(id));
  const canFinish = archiveMatchFound && state.solvedQuestions.includes('Q01');
  const finishReport = () => {
    if (!canFinish || !reportOpen) return;
    setReportOpen(false);
    setReconstruct(true);
    engine.solveQuestion('case_completed');
    try {
      localStorage.removeItem(draftKey);
    } catch {}
  };
  const handleRestartTimer = () => setDeadline(Date.now() + TOTAL_INVESTIGATION_TIME * 1000);
  const handleReturnToMainMenu = async () => {
    await engine.flushProgress();
    window.location.href = '/';
  };
  const handleRestartEntireInvestigation = async () => {
    if (await engine.resetProgress()) window.location.reload();
    else window.alert('Не удалось сбросить прогресс. Проверьте соединение и повторите попытку.');
  };

  // Ввод ключа / разблокировка
  const searchCase = (input: string) => {
    const normalize = (value: string) =>
      value
        .trim()
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/вейл/g, 'вэйл')
        .replace(/мегги/g, 'мэгги')
        .replace(/брикс/g, 'брукс')
        .replace(/[.,!?]+$/, '')
        .replace(/\s+/g, ' ');
    // Accept the location as printed in the patrol report, including its floor and room.
    const query = normalize(input)
      .replace(/^(?:комната|номер)?\s*№?\s*12$/, 'номер 12')
      .replace(/^(?:место:\s*)?(?:(?:гостиница|отель)\s+)?[«"]?(?:pinecrest|пайнкрест)[»"]?(?:,?\s+второй этаж)?(?:,?\s+(?:(?:комната|номер)\s*)?№?\s*12)?$/, 'pinecrest')
      .replace(/^([pрdд])\s*[-№]?\s*(\d{2})$/, (_, letter, num) => ('рp'.includes(letter) ? 'p' : 'd') + num);
    if (!query) {
      setUnlockFeedback({ message: 'Введите фамилию, место или номер из документа.', type: 'info' });
      unlockInputRef.current?.focus();
      return;
    }
    unlockInputRef.current?.blur();
    setDrawer(null);
    setUnlockFeedback(null);

    if (['телефон', 'звонки', 'журнал звонков', 'вызовы'].includes(query)) {
      setKeyInput('');
      setActivePanel('phone');
      return;
    }
    const person = allPeople.find((p) => {
      if (p.id === 'char_unknown') return false;
      const name = normalize(p.name);
      const tokens = name.split(' ');
      return tokens.includes(query) || name === query || tokens.reverse().join(' ') === query;
    });
    if (person?.id === 'char_maggie' && !knowsMaggie) {
      setUnlockFeedback({
        message: 'Контакт не подтверждён. Проверьте записи среди личных вещей Клары.',
        type: 'info',
      });
      return;
    }
    if (person) {
      markEvidenceViewed('person:' + person.id);
      showPerson(person.id);
      setKeyInput('');

      return;
    }
    if (query === 'таксофон' || query.includes('автостанци')) {
      setKeyInput('');
      if (hasStationLog) readFile('D06');
      else if (engine.availableLocations.some((l) => l.id === 'loc_bus_booth')) showMap('loc_bus_booth');
      else
        setUnlockFeedback({
          message: 'Проверьте вещи Клары или выясните, куда она направилась с фестиваля.',
          type: 'info',
        });
      return;
    }
    if (phoneRows.some((row) => row.time === query || (row.number.includes('-') && row.number === query))) {
      setKeyInput('');
      setActivePanel('phone');
      return;
    }
    if (['бар', 'the lantern', 'магазин', 'фестиваль', 'riverside'].includes(query)) {
      const destination = engine.availableLocations.find((l) => normalize(l.name).includes(query));
      if (destination) {
        showMap(destination.id);
        return;
      }
    }
    if (query.length < 3) {
      setUnlockFeedback({
        message: 'Введите фамилию, место или номер материала.',
        type: 'error',
      });
      return;
    }

    const matches = allDocuments.filter(
      (doc) =>
        normalize(doc.id) === query ||
        doc.search_tags?.some((tag) => normalize(tag) === query) ||
        normalize(doc.title)
          .split(/[^а-яa-z0-9]+/)
          .includes(query) ||
        normalize(doc.title) === query,
    );
    const fresh = matches.filter((d) => !isDocUnlocked(d.id) && isConditionMet(d.unlockCondition, state));
    // A repeat search must return the same overview instead of jumping to a different photograph.
    const eligible = matches.filter((d) => isDocUnlocked(d.id) || fresh.includes(d));
    const target =
      eligible.find((d) => normalize(d.id) === query || normalize(d.title) === query) ??
      (['часы', 'зеркало', 'тумбочка'].includes(query)
        ? eligible.find((d) => d.id === (query === 'зеркало' ? 'P02' : 'P03'))
        : undefined) ??
      eligible[0];
    if (!target) {
      setUnlockFeedback({
        message: matches.length
          ? 'Нужны дополнительные улики. Проверьте допросы и карту.'
          : 'Совпадений нет. Попробуйте фамилию, предмет или название места.',
        type: 'info',
      });
      return;
    }
    if (fresh.length) {
      engine.unlockDocuments(fresh.map((d) => d.id));
      setCollapsed((prev) =>
        prev.filter(
          (name) =>
            !fresh.some(
              (d) =>
                (name === 'Планы' && d.kind === 'map') ||
                (name === 'Фотографии' && d.kind === 'photo') ||
                (name === 'Документы' && d.kind === 'document'),
            ),
        ),
      );
    }
    openMaterial(target.id);
    setKeyInput('');
    setUnlockFeedback(
      fresh.length > 1
        ? {
            message: `Новых материалов — ${fresh.length}. Неизученные отмечены точкой.`,
            type: 'success',
          }
        : null,
    );
  };

  // Клик по интерактивной точке (hotspot) на фото
  const handleHotspotClick = (hotspot: HotspotItem) => {
    engine.discoverHotspot(selectedItemId, hotspot.id);
    // Если точка открывает улику (например, Зеркало -> P02, Тумбочка -> P03)
    if (hotspot.resultEvidenceId) {
      const targetId = hotspot.resultEvidenceId;
      openMaterial(targetId, true);
      return;
    }

    if (hotspot.targetPhotoId) {
      openMaterial(hotspot.targetPhotoId, true);
      return;
    }

    // Иначе открываем модалку осмотра точки
    setActiveHotspotModal(hotspot);
  };

  const handleNotesChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const other = (state.notes ?? []).filter((n) => n?.id !== 'notebook');
    engine.syncNotes([...other, { id: 'notebook', text: e.target.value }]);
  };

  const handleResetProgress = () => {
    if (confirm('Начать дело заново? Все найденные улики и ваши заметки будут удалены.')) {
      void handleRestartEntireInvestigation();
    }
  };

  // Доступные фотографии для пагинации
  const unlockedPhotos = photosList.filter((p) => isDocUnlocked(p.id));
  const currentPhotoIndex = unlockedPhotos.findIndex((p) => p.id === currentItem.id);

  const comparison = unlockedPhotos.find((p) => p.id !== currentItem.id);
  // Keep the investigative question on the desk. Specific moves are an opt-in hint.
  const journalRead = state.viewedEvidence.includes('D04');
  const porterChecked = state.viewedEvidence.includes('clue_porter_slept');
  const thomasChecked = state.viewedEvidence.includes('clue_thomas_left_bar');
  const timelineSolved = state.solvedQuestions.includes('Q01');
  const roomDetails = Number(isDocUnlocked('P02')) + Number(isDocUnlocked('P03'));
  const inspectingRoom = currentItem.id === 'P01' && roomDetails < 2;
  const task = (() => {
    if (canFinish)
      return {
        text: completed
          ? 'Демо пройдено. Вы можете вернуться к итогам.'
          : 'Обе архивные карточки найдены. Заполните итоговый отчёт.',
        hint: 'Ответы можно сверить с документами прямо из формы отчёта.',
        label: completed ? 'К итогам' : 'К отчёту',
        go: () => (completed ? setReviewing(false) : setReportOpen(true)),
      };
    if (!state.viewedEvidence.includes('P01') && !inspectingRoom)
      return {
        text: 'Прочитайте рапорт и откройте снимок места происшествия.',
        hint: 'Фото можно открыть кнопкой над рапортом или найти по названию гостиницы.',
        label: 'Открыть фото',
        go: () => searchCase('номер 12'),
      };
    if (roomDetails < 2)
      return {
        text: inspectingRoom
          ? roomDetails === 0
            ? 'Что в номере выглядит странно? Нажмите на любую из двух отметок.'
            : 'Осмотрите вторую отметку на снимке.'
          : roomDetails === 1
            ? 'В «Фотографиях» появился крупный план. Вернитесь к общему снимку.'
            : 'На общем снимке номера есть две отметки. Осмотрите обе.',
        hint: 'Нажмите на отметку, чтобы открыть деталь крупным планом. К общему снимку можно вернуться клавишей Esc.',
        label: 'К снимку',
        go: () => readFile('P01'),
      };
    if (!journalRead)
      return {
        text: 'Обе детали осмотрены. Кто поднимался на второй этаж той ночью?',
        hint: 'В материалах гостиницы есть журнал регистрации. Его можно найти по слову «журнал».',
        label: 'К журналу',
        go: () => readFile('D04'),
      };
    if (!porterChecked)
      return {
        text: 'Сверьте запись об обходе в 01:20 с показаниями ночного портье.',
        hint: 'В беседе с портье предъявите журнал регистрации. Уточните, почему запись сделана другой ручкой.',
        label: 'К портье',
        go: () => openInterview('I04'),
      };
    if (!thomasChecked && !state.askedQuestions.includes('q_thomas_02'))
      return {
        text: 'Чья версия вечера расходится с журналом гостиницы?',
        hint: 'Расспросите Вэйла о вечере. Сравните его показания со временем возвращения в гостиницу.',
        label: 'К опросу',
        go: () => openInterview('I03'),
      };
    if (!thomasChecked && !state.exploredLocations.includes('loc_lantern_bar'))
      return {
        text: 'Кто за пределами гостиницы может проверить алиби Вэйла?',
        hint: 'Осмотрите бар The Lantern на карте и прочитайте записку бармена.',
        label: 'На карту',
        go: () => showMap('loc_lantern_bar'),
      };
    if (!thomasChecked)
      return {
        text: 'Как Вэйл объяснит расхождение с показаниями бармена?',
        hint: 'В разговоре с Вэйлом появился вопрос об отлучке из бара.',
        label: 'К опросу',
        go: () => openInterview('I03'),
      };
    if (!timelineSolved)
      return {
        text: 'Кого действительно видели у номера после 00:30? Проверьте версию в терминале.',
        hint: 'В разделе «Телефон» проверьте звонок в 00:31. В терминале отделите то, что можно доказать, от предположений.',
        label: 'В терминал',
        go: () => setActivePanel('terminal'),
      };
    if (!deductionConfirmed && !hasInventory && !knowsMaggie)
      return {
        text: 'Чего не хватает среди вещей Клары?',
        hint: 'Сравните акт вскрытия с описью. Проверьте также запись в блокноте.',
        label: 'К описи',
        go: () => readFile('D03'),
      };
    if (!deductionConfirmed)
      return {
        text: 'Какие детали могли оставить намеренно? Сопоставьте материалы в «Синтезе улик».',
        hint: 'Откройте «Синтез улик». У каждого вопроса есть отдельная подсказка.',
        label: 'К синтезу',
        go: () => setSynthesisOpen(true),
      };
    return {
      text: 'Встречались ли эти признаки в других делах? Проверьте архив в терминале.',
      hint: 'В архивном поиске терминала попробуйте сочетание предметов или материал на зеркале.',
      label: 'В терминал',
      go: () => setActivePanel('terminal'),
    };
  })();

  const closeMaterial = () => {
    setMaterialTrail((trail) => (trail.length > 1 ? trail.slice(0, -1) : trail));
    setUnlockFeedback(null);
    setDrawer(null);
  };
  const canGoBack = materialTrail.length > 1;
  const isPhoto = currentItem.kind === 'photo';
  const interviews = [...availableInterviews].sort((a, b) => Number(a.id === 'I01') - Number(b.id === 'I01'));
  const activeInterview = interviews.find((i) => i.id === activeInterviewId) ?? interviews[0];
  const titles = {
    phone: 'Телефон',
    interviews: activeInterview?.id === 'I01' ? 'Телефон · Мэгги Брукс' : 'Допросы',
    map: 'Карта Белмонда',
    terminal: 'Служебный терминал',
  };
  const closeWindow = () => {
    if (reportOpen) setReportOpen(false);
    else if (activeHotspotModal) setActiveHotspotModal(null);
    else if (isInspectModalOpen) setIsInspectModalOpen(false);
    else if (isCompareModalOpen) setIsCompareModalOpen(false);
    else if (isHintModalOpen) setIsHintModalOpen(false);
    else if (showHelp) setShowHelp(false);
    else setActivePanel(null);
  };
  const back = () => {
    if (drawer) setDrawer(null);
    else if (canGoBack) closeMaterial();
  };
  useEscape(isTimerExpired, handleRestartTimer, 'blocking');
  const deskActive = !isTimerExpired && !isFinaleActive && !synthesisOpen;
  useEscape(
    deskActive &&
      !!(
        reportOpen ||
        activePanel ||
        activeHotspotModal ||
        isCompareModalOpen ||
        isInspectModalOpen ||
        isHintModalOpen ||
        showHelp
      ),
    closeWindow,
  );
  useEscape(deskActive && !!(canGoBack || drawer), back, 'viewer');

  const toggleDrawer = (next: typeof drawer) => {
    setActivePanel(null);
    setDrawer(drawer === next && !activePanel ? null : next);
    if (next === 'materials') document.getElementById('materials')?.scrollTo(0, 0);
    else document.getElementById('dossier')?.scrollTo(0, 0);
    setUnlockFeedback(null);
  };
  const openSynthesis = () => {
    if (canFinish && !completed) {
      setActivePanel(null);
      setReportOpen(true);
    } else if (deductionConfirmed) setActivePanel('terminal');
    else setSynthesisOpen(true);
  };
  const spot = (h: HotspotItem) => {
    if (h.resultEvidenceId || h.targetPhotoId) setIsInspectModalOpen(false);
    handleHotspotClick(h);
  };
  const photo = (enlarge?: () => void) => (
    <Photograph item={currentItem} onSpot={spot} seen={state.discoveredHotspots} enlarge={enlarge} />
  );
  const brief = (
    <div className="brief">
      <span aria-live="polite">
        <span className="brief-heading">
          <strong>Задача Келлера</strong>
          <span className="case-progress">
            Дело {engine.progressPercentage}%
            <progress aria-label="Прогресс расследования" max={100} value={engine.progressPercentage} />
          </span>
        </span>
        {task.text}
      </span>
      {inspectingRoom ? (
        <span className="photo-count" role="status">{roomDetails} из 2</span>
      ) : (
        <button
          type="button"
          className="primary"
          onClick={() => {
            setDrawer(null);
            task.go();
          }}
        >
          {task.label}
        </button>
      )}
    </div>
  );
  const status = engine.syncError ? (
    <p role="alert" className="warning">
      {userId
        ? 'Нет связи с архивом. Серверное сохранение недоступно.'
        : 'Браузер не сохраняет изменения. Не закрывайте вкладку.'}
    </p>
  ) : null;
  const inspect = () => (previewMap ? showMap() : setIsInspectModalOpen(true));
  const inspectTitle =
    currentItem.kind === 'document' && inspectionImage
      ? 'Открыть скан'
      : previewMap
        ? 'Открыть карту'
        : 'Осмотреть';
  const source = (id?: string) => {
    if (!id) return;
    if (id.startsWith('loc_')) showMap(id);
    else if (availableInterviews.some((iv) => iv.id === id)) openInterview(id);
    else if (id.startsWith('C')) setActivePanel('phone');
    else if (isDocUnlocked(id)) readFile(id);
  };

  if (!caseFile.documents.length)
    return (
      <div className="p-8">
        Материалы готовятся к публикации. <Link href="/">Вернуться в архив</Link>
      </div>
    );
  if (!isLoaded)
    return (
      <div className="p-8" role="status">
        Загрузка материалов дела…
      </div>
    );
  if (isFinaleActive)
    return (
      <Ending
        initial={reconstruct ? 0 : -1}
        home={handleReturnToMainMenu}
        review={() => {
          setReconstruct(false);
          setReviewing(true);
        }}
        reset={handleResetProgress}
      />
    );

  return (
    <div className="case-app" data-drawer={drawer || 'none'} data-panel={activePanel || 'desk'}>
      <header className="case-head">
        <Brand number={caseFile.number} />
        <nav className="case-nav" aria-label="Инструменты дела">
          {deskTools.map(({ id, label, icon: Icon }) => (
            <React.Fragment key={id}>
              <button
                aria-pressed={activePanel === id}
                aria-label={label}
                onClick={() => {
                  setUnlockFeedback(null);
                  if (activePanel === id) setActivePanel(null);
                  else if (id === 'map') showMap();
                  else setActivePanel(id);
                }}
              >
                <Icon size={18} />
                <span>{label.toLowerCase()}</span>
                {id === 'phone' && stationLead && <i className="new" title="Новая зацепка" />}
              </button>
              {id === 'phone' && (
                <button
                  aria-expanded={drawer === 'people' && !activePanel}
                  aria-pressed={drawer === 'people' && !activePanel}
                  aria-label="Люди"
                  onClick={() => toggleDrawer('people')}
                >
                  <User size={18} />
                  Люди
                </button>
              )}
            </React.Fragment>
          ))}
        </nav>
        <div className="time">
          {completed ? (
            <button className="text-link" onClick={() => setReviewing(false)}>
              Итоги
            </button>
          ) : (
            <span title="Осталось до перерыва. Время можно продлить.">
              <Clock size={15} />
              {formatTime(timeLeft)}
            </span>
          )}
          {process.env.NEXT_PUBLIC_CASE_MUSIC === 'true' && <BackgroundMusic />}
          <button
            className="bare"
            aria-label="Как играть"
            title="Как играть"
            onClick={() => setShowHelp(true)}
          >
            <CircleHelp size={21} />
          </button>
          {activePanel ? (
            <button title="Закрыть" aria-label="Закрыть" className="bare" onClick={closeWindow}>
              <X />
            </button>
          ) : (
            <button className="bare" onClick={handleReturnToMainMenu} aria-label="В архив" title="В архив">
              <X />
            </button>
          )}
        </div>
      </header>

      <div className="play-area">
        {status}
        <div className="workspace" hidden={!!activePanel}>
          <div className="index-head">
            <div className="stripe">
              <p className="eyebrow">{caseFile.number}</p>
              <h1>{caseFile.title}</h1>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                searchCase(keyInput);
              }}
              className="search-case"
            >
              <Search size={17} />
              <input
                ref={unlockInputRef}
                aria-label="Поиск по материалам и людям"
                autoComplete="off"
                maxLength={90}
                value={keyInput}
                placeholder="Поиск по делу"
                onChange={(e) => {
                  setKeyInput(e.target.value);
                  setUnlockFeedback(null);
                }}
              />
              <button type="submit">Найти</button>
            </form>
            {unlockFeedback && (
              <div className="notice" role="status">
                <span>{unlockFeedback.message}</span>
                <button aria-label="Скрыть сообщение" onClick={() => setUnlockFeedback(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
          </div>
          <aside id="materials">
            <div className="drawer-title">
              <h2>Материалы</h2>
              <button className="bare" onClick={back} aria-label="Скрыть материалы">
                <X />
              </button>
            </div>
            {[
              { name: 'Документы', icon: FileText, items: docsList },
              { name: 'Фотографии', icon: ImageIcon, items: photosList },
              { name: 'Планы', icon: MapPin, items: mapsList },
            ].map(({ name, icon: Icon, items }) => {
              const open = !collapsed.includes(name);
              const shown = items.filter((m) => isDocUnlocked(m.id));
              return (
                <div key={name}>
                  <button
                    className="case-group"
                    aria-expanded={open}
                    onClick={() =>
                      setCollapsed(open ? [...collapsed, name] : collapsed.filter((n) => n !== name))
                    }
                  >
                    <Icon size={17} />
                    {name}
                    <small>{shown.length}</small>
                    {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>
                  {open &&
                    (shown.length ? (
                      shown.map((m) => (
                        <button
                          className="case-row"
                          key={m.id}
                          title={m.title}
                          aria-pressed={currentItem.id === m.id}
                          onClick={() => openMaterial(m.id)}
                        >
                          {m.kind === 'photo' ? (
                            <img alt="" src={imageOf(m)} />
                          ) : (
                            <small>{m.id.length > 6 ? 'ОВР' : m.id}</small>
                          )}
                          <span>{m.title.replace(/^(?:Макро-фото|Фото|Звонок): /, '')}</span>
                          {!state.viewedEvidence.includes(m.id) && <i className="new" title="Не изучено" />}
                        </button>
                      ))
                    ) : (
                      <p className="aside-note">Ищите по названию места или предмета из рапорта.</p>
                    ))}
                </div>
              );
            })}
            <button className="case-group" aria-label="Звонки" onClick={() => setActivePanel('phone')}>
              <Phone size={17} />
              Звонки<small>{allCalls.length}</small>
              <ChevronRight size={15} />
            </button>
            <p className="aside-note">
              <i className="new" /> Новый материал
            </p>
          </aside>
          <section id="desk">
            {brief}
            <div id="case-viewer" key={currentItem.id}>
              <header className="viewer-title">
                <small>{currentItem.id.length <= 6 ? currentItem.id : 'ОВР'}</small>
                <h2>{currentItem.title.replace(/^(?:Макро-фото|Фото): /, '')}</h2>
                {canGoBack && (
                  <button
                    className="bare"
                    aria-label={isPhoto ? 'Закрыть фотографию' : 'Закрыть материал'}
                    title="Назад (Esc)"
                    onClick={closeMaterial}
                  >
                    <ArrowLeft size={18} /> Назад
                  </button>
                )}
              </header>
              <div className="sheet-scroll">
                {isPhoto ? (
                  <>
                    <div className="photo-frame">{photo(inspect)}</div>
                    <p className="caption">{currentItem.description}</p>
                    {currentItem.source && (
                      <p className="credit">
                        {currentItem.source} · {currentItem.date}
                      </p>
                    )}
                  </>
                ) : previewMap ? (
                  <CityMap
                    compact
                    locations={engine.availableLocations}
                    exploredLocationIds={state.exploredLocations}
                    onExploreLocation={engine.exploreLocation}
                    onSelectEvidence={openEvidenceFromPanel}
                  />
                ) : currentItem.kind === 'map' ? (
                  <button onClick={inspect}>
                    <img src={inspectionImage} alt={currentItem.title} />
                  </button>
                ) : (
                  <article className="case-paper">
                    <header>
                      <span>{currentItem.kind === 'call' ? 'Служба связи' : 'Белмонд　/　ОВР'}</span>
                      <span>{currentItem.date || 'Копия ОВР'}</span>
                    </header>
                    <div>{currentItem.content || currentItem.description}</div>
                    {(currentItem.id === 'D03' ||
                      currentItem.description?.startsWith('Пометка Келлера.')) && (
                      <p>{currentItem.description}</p>
                    )}
                  </article>
                )}
              </div>
              <div className="context-actions">
                <button className="outline-btn" onClick={inspect}>
                  <Search size={17} />
                  {inspectTitle}
                </button>
                {isPhoto && comparison && (
                  <button className="outline-btn" onClick={() => setIsCompareModalOpen(true)}>
                    <Columns size={17} />
                    Сравнить
                  </button>
                )}
                {isPhoto && unlockedPhotos.length > 1 && (
                  <div className="pager">
                    <button
                      className="bare"
                      disabled={currentPhotoIndex <= 0}
                      aria-label="Предыдущее фото"
                      onClick={() => openMaterial(unlockedPhotos[currentPhotoIndex - 1].id)}
                    >
                      <ChevronLeft />
                    </button>
                    {currentPhotoIndex + 1}/{unlockedPhotos.length}
                    <button
                      className="bare"
                      disabled={currentPhotoIndex >= unlockedPhotos.length - 1}
                      aria-label="Следующее фото"
                      onClick={() => openMaterial(unlockedPhotos[currentPhotoIndex + 1].id)}
                    >
                      <ChevronRight />
                    </button>
                  </div>
                )}
                {currentItem.id === 'D01' && (
                  <button className="primary" onClick={() => searchCase('номер 12')}>
                    <ImageIcon size={17} />
                    Фото номера
                  </button>
                )}
                {(['D03', 'D04', 'D05', 'D06'].includes(currentItem.id) || currentItem.kind === 'call') && (
                  <button className="outline-btn" onClick={() => setActivePanel('phone')}>
                    <Phone size={16} />К звонкам
                  </button>
                )}
                {['D03', 'D07'].includes(currentItem.id) && (
                  <button className="outline-btn" onClick={() => showMap('loc_bus_booth')}>
                    Проверить на карте
                  </button>
                )}
                {['D01', 'D02', 'D06'].includes(currentItem.id) && (
                  <button className="outline-btn" onClick={() => readFile('D03')}>
                    Открыть опись вещей
                  </button>
                )}
                {currentItem.id === 'D02' && (
                  <button className="outline-btn" onClick={() => readFile('P06')}>
                    Снимок руки
                  </button>
                )}
                {currentItem.id === 'D07' && (
                  <button className="outline-btn" onClick={() => readFile('P08')}>
                    Фото с фестиваля
                  </button>
                )}
                {currentItem.id === 'D04' && (
                  <button className="primary" onClick={() => openInterview('I04')}>
                    Опросить портье
                  </button>
                )}
              </div>
            </div>
          </section>
          <aside id="dossier">
            {drawer && drawer !== 'materials' && (
              <header className="drawer-title">
                <h2>{drawer === 'diary' ? 'Дневник' : 'Люди'}</h2>
                <button className="bare" onClick={back} aria-label="Скрыть раздел">
                  <X />
                </button>
              </header>
            )}
            {drawer === 'diary' ? (
              <div className="chronology">
                <section>
                  <h3 className="stripe">Хронология</h3>
                  {!timelineEntries.length && (
                    <p>События появятся после изучения журнала или осмотра мест.</p>
                  )}
                  {timelineEntries.map((t, i) => {
                    const id = t.sourceId;
                    const clickable =
                      id &&
                      (id.startsWith('loc_') ||
                        id.startsWith('C') ||
                        isDocUnlocked(id) ||
                        availableInterviews.some((iv) => iv.id === id));
                    return (
                      <button key={i} disabled={!clickable} onClick={() => source(id)}>
                        <time><small className="block">{t.date}</small>{t.time}</time>
                        {t.text}
                        {clickable && <ChevronRight size={16} />}
                      </button>
                    );
                  })}
                </section>
              </div>
            ) : (
              activeCharacter && (
                <div className="profiles">
                  {drawer === 'people' && (
                    <div className="person-list">
                      {knownPeople.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => showPerson(p.id)}
                          aria-pressed={p.id === activeCharacter.id}
                        >
                          {p.avatarUrl && <img alt="" src={p.avatarUrl} />}
                          {p.name}
                        </button>
                      ))}
                    </div>
                  )}
                  <section className="person">
                    <p className="eyebrow stripe">Досье</p>
                    {activeCharacter.avatarUrl && (
                      <img className="portrait" src={activeCharacter.avatarUrl} alt={activeCharacter.name} />
                    )}
                    <h2>{activeCharacter.name}</h2>
                    <p>
                      {[
                        activeCharacter.role,
                        activeCharacter.age === '21' ? '21 год' : activeCharacter.age,
                        activeCharacter.profession,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p>{activeCharacter.description}</p>
                    {interview ? (
                      <button className="primary" onClick={() => openInterview(interview.id)}>
                        <MessageSquare size={17} />
                        {interview.id === 'I01' ? 'Позвонить снова' : 'Начать допрос'}
                      </button>
                    ) : (
                      ['char_leo', 'char_thomas', 'char_edward'].includes(activeCharacter.id) && (
                        <button className="outline-btn" onClick={() => readFile('D04')}>
                          Изучить журнал портье
                        </button>
                      )
                    )}
                    <div className="headshots" aria-label="Известные лица">
                      {knownPeople.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => setSelectedCharacterId(p.id)}
                          aria-label={'Досье · ' + p.name}
                          title={p.name}
                          aria-pressed={activeCharacter.id === p.id}
                        >
                          {p.avatarUrl ? <img src={p.avatarUrl} alt="" /> : <User />}
                        </button>
                      ))}
                    </div>
                  </section>
                </div>
              )
            )}
            <div className="notebook">
              <label htmlFor="notebook">
                <PencilLine size={17} />
                Заметки <small>{userId ? 'В профиле' : 'В браузере'}</small>
              </label>
              <textarea
                id="notebook"
                maxLength={12000}
                value={notesText}
                onChange={handleNotesChange}
                placeholder="Версии, вопросы, связи… Без личных данных."
              />
            </div>
          </aside>
        </div>
        {activePanel && (
          <section
            className={'tool tool-' + activePanel}
            key={activePanel}
            role="dialog"
            aria-label={titles[activePanel]}
          >
            {activePanel === 'phone' && (
              <CasePhone
                calls={phoneRows}
                viewed={state.viewedEvidence}
                note={phoneNote}
                contact={knowsMaggie ? callLog.find((c) => c.id === 'C01') : undefined}
                read={readFile}
                openMap={() => showMap('loc_bus_booth')}
                dial={() => {
                  if (!knowsMaggie) {
                    markEvidenceViewed('C01');
                    engine.solveQuestion('phone_contact_01');
                  }
                  setSelectedCharacterId('char_maggie');
                  openInterview('I01');
                }}
              />
            )}
            {activePanel === 'interviews' && (
              <>
                <nav className="witnesses" aria-label="Собеседники">
                  {interviews.map((iv) => (
                    <button
                      key={iv.id}
                      onClick={() => setActiveInterviewId(iv.id)}
                      aria-pressed={activeInterview?.id === iv.id}
                      aria-label={iv.title}
                    >
                      {iv.title.replace(/^.*?: /, '').replace(' (портье)', '')}
                    </button>
                  ))}
                </nav>
                {activeInterview ? (
                  <InterviewDialog
                    key={activeInterview.id}
                    interview={activeInterview}
                    availableQuestions={activeInterview.questions.filter((q) => {
                      const presentedClues = state.presentedClues
                        .filter((c) => c.startsWith(activeInterview.id + ':'))
                        .flatMap((c) => [c, c.split(':').pop()!]);
                      return isConditionMet(q.unlockCondition, { ...state, presentedClues });
                    })}
                    askedQuestionIds={state.askedQuestions}
                    onAskQuestion={engine.askQuestion}
                    onPresentClue={engine.presentClue}
                    allUnlockedDocuments={caseFile.documents.filter((d) => isDocUnlocked(d.id))}
                    onOpenEvidence={openEvidenceFromPanel}
                  />
                ) : (
                  <p className="p-8">Прочитайте рапорт, чтобы открыть первый разговор.</p>
                )}
              </>
            )}
            {activePanel === 'map' && (
              <CityMap
                start={mapStart}
                locations={engine.availableLocations}
                exploredLocationIds={state.exploredLocations}
                onExploreLocation={engine.exploreLocation}
                onSelectEvidence={openEvidenceFromPanel}
              />
            )}
            {activePanel === 'terminal' && (
              <>
                {canFinish && (
                  <div className="finish">
                    <span>Хронология проверена. Найдены оба архивных дела.</span>
                    <button
                      className="primary"
                      onClick={() => {
                        setActivePanel(null);
                        if (completed) setReviewing(false);
                        else setReportOpen(true);
                      }}
                    >
                      {completed ? 'К итогам' : 'Итоговый отчёт'}
                    </button>
                  </div>
                )}
                <InvestigativeTerminal
                  caseId={caseFile.id}
                  terminalConfig={
                    caseFile.terminal
                      ? { ...caseFile.terminal, questions: engine.availableQuestions }
                      : undefined
                  }
                  solvedQuestionIds={state.solvedQuestions}
                  onSolveQuestion={engine.solveQuestion}
                  isArchiveUnlocked={engine.isArchiveUnlocked}
                  viewedEvidenceIds={state.viewedEvidence}
                  onOpenEvidence={openEvidenceFromPanel}
                />
              </>
            )}
          </section>
        )}
      </div>

      <nav className="dock" aria-label="Рабочий стол">
        <button
          aria-pressed={drawer === 'materials' && !activePanel}
          onClick={() => toggleDrawer('materials')}
        >
          <FolderOpen size={19} />
          Материалы
        </button>
        <button aria-pressed={drawer === 'diary' && !activePanel} onClick={() => toggleDrawer('diary')}>
          <BookText size={19} />
          Дневник
        </button>
        <button id="synthesis" data-ready={canFinish && !completed} onClick={openSynthesis}>
          <Network size={19} />
          {canFinish && !completed ? (
            'Итоговый отчёт'
          ) : deductionConfirmed ? (
            'ОТКРЫТЬ АРХИВ'
          ) : (
            <>
              Синтез улик <span>{deductionPicks.filter(Boolean).length}/3</span>
            </>
          )}
        </button>
        <button className="dock-hint" aria-label="Подсказка" onClick={() => setIsHintModalOpen(true)}>
          <Lightbulb size={18} />
          Подсказка
        </button>
        {(activePanel || drawer || canGoBack) && (
          <button className="dock-back" onClick={activePanel ? closeWindow : back}>
            <kbd>Esc</kbd>Закрыть
          </button>
        )}
      </nav>

      {reportOpen && (
        <Report
          answers={answers}
          change={changeAnswers}
          close={closeWindow}
          read={(id) => {
            setReportOpen(false);
            readFile(id);
          }}
          finish={finishReport}
        />
      )}
      {synthesisOpen && (
        <Room12Synthesis
          materials={deductionCandidates}
          picks={deductionPicks}
          onPick={engine.setDeductionPicks}
          onInvestigate={(id) => {
            setSynthesisOpen(false);
            if (id === 'P01') searchCase('номер 12');
            else readFile(id);
          }}
          onClose={() => setSynthesisOpen(false)}
          onConfirm={() => {
            engine.solveQuestion('archive_unlocked');
            setSynthesisOpen(false);
            setActivePanel(null);
            setDrawer(null);
            setUnlockFeedback({
              message: 'Три признака совпали. Поиск похожих дел открыт в терминале.',
              type: 'success',
            });
          }}
        />
      )}
      {isInspectModalOpen && (
        <Window title="Полный осмотр" large close={closeWindow}>
          {inspectionImage ? (
            <Zoom item={currentItem}>{isPhoto ? photo() : null}</Zoom>
          ) : (
            <article className="case-paper">{currentItem.content}</article>
          )}
          {currentItem.id === 'D03' && phoneNote && <p>{phoneNote}</p>}
        </Window>
      )}
      {activeHotspotModal && (
        <Window title={activeHotspotModal.name} close={closeWindow}>
          <p>{activeHotspotModal.description}</p>
          <button onClick={closeWindow} className="primary">
            К снимку
          </button>
        </Window>
      )}
      {isCompareModalOpen && comparison && (
        <Comparison photos={unlockedPhotos} current={currentItem} close={closeWindow} />
      )}
      {isHintModalOpen && (
        <Window title="Подсказка Келлера" close={closeWindow}>
          <p>{task.hint}</p>
          {stationLead && (
            <p>
              По следу из блокнота можно выйти на свидетеля. Сверьте время и последние цифры в разделе
              «Телефон».
            </p>
          )}
          <button className="primary" onClick={closeWindow}>
            Понятно
          </button>
        </Window>
      )}
      {showHelp && (
        <Window title="Как вести дело" close={closeWindow}>
          <p>
            Читайте документы и вводите имена, места или номера в поиск по делу. Нажимайте на белые метки на
            снимках. Красная точка отмечает новый материал.
          </p>
          <p>
            Предъявляйте улики на допросах. Новые показания открывают места на карте. В «Телефоне» можно
            сверить время звонков и связаться со свидетелем.
          </p>
          <p>
            Заметки и хронология хранятся в дневнике. В «Синтезе улик» соберите три материала. В терминале
            проверьте хронологию и найдите два старых дела. Затем сдайте итоговый отчёт.
          </p>
          <p>Esc возвращает на шаг назад. Каждые 20 минут можно продлить сеанс без потери прогресса.</p>
          <small>
            {playerEmail || 'Гостевой режим'} ·{' '}
            <Link href="/privacy" className="text-link">
              Как хранятся данные
            </Link>
          </small>
          <div className="actions">
            <button className="primary" onClick={closeWindow}>
              К делу
            </button>
            <button className="bare" onClick={handleResetProgress}>
              <RotateCcw size={16} />
              Начать заново
            </button>
          </div>
        </Window>
      )}
      {isTimerExpired && (
        <Window title="Перерыв в расследовании" close={handleRestartTimer}>
          <p>Прошло 20 минут. Можно продолжить с этого же места.</p>
          <button className="primary" onClick={handleRestartTimer}>
            ПРОДЛИТЬ НА 20 МИНУТ
          </button>
          <button className="text-link" onClick={handleReturnToMainMenu}>
            Главное меню
          </button>
        </Window>
      )}
    </div>
  );
}

export { CaseInvestigationLayout };
