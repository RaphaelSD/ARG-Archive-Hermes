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
  Crosshair,
  Lightbulb,
  BookText,
  Columns,
  X,
  Terminal,
  RotateCcw,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Home,
  Sparkles,
} from 'lucide-react';


import { CasePhone } from './case-phone';
import { Room12Synthesis, orderPicks } from './room12-synthesis';
import { useEscape } from './use-escape';
import { useCaseEngine } from '@/lib/engine/useCaseEngine';
import { isConditionMet } from '@/lib/engine/evaluator';
import { BackgroundMusic } from '@/components/background-music';
import { InterviewDialog } from '@/components/interview-dialog';
import { CityMap } from '@/components/city-map';
import { InvestigativeTerminal } from '@/components/investigative-terminal';
import { detective, type CaseFile } from '@/lib/archive-data';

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
  { id: 'interviews', label: 'ДОПРОСЫ', icon: User },
  { id: 'map', label: 'КАРТА', icon: MapPin },
  { id: 'terminal', label: 'ТЕРМИНАЛ', icon: Terminal },
] as const;

const TOTAL_INVESTIGATION_TIME = 20 * 60; // 20 минут в секундах (1200 сек)

const FINALE_TEXT_PARAGRAPHS = [
  'АНАЛИЗ ЗАВЕРШЁН.',
  'Совпадают три признака: завешенное зеркало, забранное кольцо, числовая отметка на часах — 1, 2, 3.',
  'Вероятная связь между тремя делами.',
  'Личность исполнителя не установлена.',
  'Расследование продолжается.',
];

const FINALE_FULL_TEXT = FINALE_TEXT_PARAGRAPHS.join('\n\n');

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
  // ==========================================================
  // 1. СНАЧАЛА ВСЕ ХУКИ (useState, useEffect, useMemo, useRef)
  // ==========================================================

  const firstId = caseFile.intro?.startingClues?.[0]?.evidenceId ?? caseFile.documents[0]?.id ?? 'D01';
  const [materialTrail, setMaterialTrail] = useState([firstId]);
  const selectedItemId = materialTrail[materialTrail.length - 1];
  const scrollTo = (id: string) => requestAnimationFrame(() => {
    const target = document.getElementById(id);
    if (target && (window.innerWidth < 1024 || target.getBoundingClientRect().top < 56)) {
      target.scrollIntoView({ block: 'start' });
    }
  });
  const openMaterial = (id: string, fromHotspot = false) => {
    setMaterialTrail(trail => {
      // Reopening an earlier item unwinds the trail. Paging through photos
      // stays in one gallery, while a close-up has its own return point.
      const previous = trail.indexOf(id);
      if (previous >= 0) return trail.slice(0, previous + 1);
      const isPhoto = (item: string) => photosList.some(photo => photo.id === item);
      const paging = !fromHotspot && isPhoto(id) && isPhoto(trail[trail.length - 1]);
      return [...(paging ? trail.slice(0, -1) : trail), id];
    });
    scrollTo(['P01', 'P02', 'P03', 'D04', 'clue_porter_slept'].includes(id) ? 'desk' : 'case-viewer');
  };
  const [activeTab, setActiveTab] = useState<'people' | 'keller' | 'diary'>('people');
  const [selectedCharacterId, setSelectedCharacterId] = useState<string>('char_clara');

  const [synthesisOpen, setSynthesisOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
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
  const [activePanel, setActivePanel] = useState<typeof deskTools[number]['id'] | null>(null);
  const [activeInterviewId, setActiveInterviewId] = useState<string | null>(null);

  // ----------------------------------------------------------
  // СОСТОЯНИЯ ТАЙМЕРА И ФИНАЛЬНОЙ КАТ-СЦЕНЫ
  // ----------------------------------------------------------

  const { state, markEvidenceViewed, isLoaded } = engine;
  const deductionPicks = orderPicks(state.deductionPicks ?? []);
  const notesText = state.notes?.find(n => n?.id === 'notebook')?.text ?? '';
  const isFinaleActive = state.solvedQuestions.includes('case_completed');
  const [finaleCharIndex, setFinaleCharIndex] = useState(FINALE_FULL_TEXT.length);
  const [isFinaleTypingDone, setIsFinaleTypingDone] = useState(true);
  const audioContext = useRef<AudioContext | null>(null);
  useEffect(() => () => { void audioContext.current?.close(); }, []);
  const playKeyClickSound = () => {
    const ctx = audioContext.current;
    if (!ctx || ctx.state !== 'running') return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 320 + Math.random() * 80;
    gain.gain.setValueAtTime(0.015, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.04);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.04);
  };

  const timerKey = 'arg_timer_end_' + engine.scope;
  const [deadline, setDeadline] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TOTAL_INVESTIGATION_TIME);
  const isTimerExpired = timeLeft === 0;
  useEffect(() => {
    if (!isLoaded || isFinaleActive) return;
    let saved = 0;
    try { saved = Number(localStorage.getItem(timerKey)); } catch {}
    setDeadline(Number.isFinite(saved) && saved > 0 ? saved : Date.now() + TOTAL_INVESTIGATION_TIME * 1000);
  }, [timerKey, isLoaded, isFinaleActive]);

  useEffect(() => {
    if (!deadline || isFinaleActive) return;
    try { localStorage.setItem(timerKey, String(deadline)); } catch {}
    const tick = () => setTimeLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [timerKey, deadline, isFinaleActive]);

  // Эффект печатной машинки для финальной кат-сцены TEXT-05
  useEffect(() => {
    if (!isFinaleActive) return;

    if (finaleCharIndex < FINALE_FULL_TEXT.length) {
      const char = FINALE_FULL_TEXT[finaleCharIndex];
      const delay = char === '\n' ? 260 : char === '.' ? 180 : 32;
      const timer = setTimeout(() => {
        setFinaleCharIndex((prev) => prev + 1);
        playKeyClickSound();
      }, delay);
      return () => clearTimeout(timer);
    } else {
      setIsFinaleTypingDone(true);
    }
  }, [isFinaleActive, finaleCharIndex]);

  // 2. ДИНАМИЧЕСКИЕ ДАННЫЕ И ВЫЧИСЛЕНИЯ
  // ==========================================================

  const allDocuments: CaseMaterial[] = useMemo(() => caseFile.documents.map(d => ({
    ...d,
    kind: d.kind as CaseMaterial['kind'],
    description: d.meta,
    hotspots: d.hotspots?.map(h => ({ ...h, name: h.title, x: h.x * 100, y: h.y * 100 })),
  })), [caseFile.documents]);

  const callLog = caseFile.callLog?.rows ?? [];
  const phoneRows = callLog.filter(c => isConditionMet(c.unlockCondition, state));
  const allCalls: CaseMaterial[] = phoneRows.map(c => ({
    id: c.id!,
    kind: 'call',
    title: `Звонок в ${c.time}`,
    date: `${c.date}.1999`,
    content: `${c.caller} → ${c.recipient}\n${c.number} · ${c.time}\nВремя на линии — ${c.duration}\nСтатус — ${c.status === 'UNANSWERED' ? 'без ответа' : 'соединение установлено'}\n\n${c.summary}`,
  }));
  const knowsMaggie = engine.availableInterviews.some(i => i.id === 'I01');
  const hasInventory = state.viewedEvidence.includes('D03');
  const hasStationLog = state.viewedEvidence.includes('D06');
  const stationLead = (hasInventory || hasStationLog) && !knowsMaggie;
  const phoneNote = hasInventory ? allDocuments.find(d => d.id === 'D03')?.description : undefined;

  const allPeople = caseFile.people ?? [];
  const timelineEntries = caseFile.timeline.filter(t => isConditionMet(t.unlockCondition, state));

  // A tag grants access, but only opening the document counts as reading it.
  const unlocked = new Set([firstId, ...(state.unlockedDocuments ?? []), ...state.viewedEvidence]);
  for (const doc of allDocuments) {
    if (doc.autoUnlock && doc.unlockCondition && isConditionMet(doc.unlockCondition, state)) unlocked.add(doc.id);
  }
  const isDocUnlocked = (id: string) => unlocked.has(id);
  const canRead = isDocUnlocked(selectedItemId) || allCalls.some(c => c.id === selectedItemId);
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
      setUnlockFeedback({ message: 'Этот материал пока недоступен. Продолжайте расследование.', type: 'info' });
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

  const currentItem: CaseMaterial = (canRead && allDocuments.find(d => d.id === selectedItemId))
    || allCalls.find(c => c.id === selectedItemId)
    || allDocuments.find(d => d.id === firstId) || allDocuments[0] || { id: '', title: '' };
  const inspectionImage = currentItem.mediaUrl || currentItem.image_asset ||
    (currentItem.content?.startsWith('/images/') ? currentItem.content : undefined);
  const previewMap = currentItem.id === 'MAP-01';

  // Interview availability isn't evidence of someone's identity. A surname lookup
  // records a single dossier, never a whole document or another person's interview.
  const knownPeople = allPeople.filter(person =>
    person.id === 'char_maggie' ? knowsMaggie :
    ['char_clara', 'char_julia'].includes(person.id) ||
    state.viewedEvidence.includes('person:' + person.id) ||
    person.linkedEvidence?.some(id => state.viewedEvidence.includes(id))
  );
  const activeCharacter = knownPeople.find(p => p.id === selectedCharacterId) ?? knownPeople[0];
  const availableInterviews = engine.availableInterviews.filter(iv => knownPeople.some(p => p.id === iv.personId));
  const interview = availableInterviews.find(iv => iv.personId === activeCharacter?.id);
  const showPerson = (id: string) => {
    const dossier = document.getElementById('dossier');
    if (dossier) dossier.scrollTop = 0;
    setSelectedCharacterId(id);
    setActiveTab('people');
    scrollTo('dossier');
  };
  const readFile = (id: string) => {
    const document = allDocuments.find(d => d.id === id);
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
  const deductionCandidates = allDocuments.filter(d => isDocUnlocked(d.id));
  const deductionConfirmed = engine.isArchiveUnlocked;
  const archiveMatchFound = deductionConfirmed && ['archive_hit_A118', 'archive_hit_C204'].every(id => state.solvedQuestions.includes(id));
  const canFinish = archiveMatchFound && state.solvedQuestions.includes('Q01');
  const handleTriggerFinale = () => {
    if (!canFinish) return;
    try { audioContext.current = new AudioContext(); } catch {}
    setFinaleCharIndex(0);
    setIsFinaleTypingDone(false);
    engine.solveQuestion('case_completed');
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

  const handleSkipTyping = () => {
    setFinaleCharIndex(FINALE_FULL_TEXT.length);
    setIsFinaleTypingDone(true);
  };

  // Ввод ключа / разблокировка
  const searchCase = (input: string) => {
    const normalize = (value: string) => value.trim().toLowerCase().replace(/ё/g, 'е')
      .replace(/вейл/g, 'вэйл').replace(/мегги/g, 'мэгги').replace(/брикс/g, 'брукс').replace(/[.,!?]+$/, '').replace(/\s+/g, ' ');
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

    if (['телефон', 'звонки', 'журнал звонков', 'вызовы'].includes(query)) {
      setKeyInput('');
      setActivePanel('phone');
      return;
    }
    const person = allPeople.find(p => {
      if (p.id === 'char_unknown') return false;
      const name = normalize(p.name);
      const tokens = name.split(' ');
      return tokens.includes(query) || name === query || tokens.reverse().join(' ') === query;
    });
    if (person?.id === 'char_maggie' && !knowsMaggie) {
      setUnlockFeedback({ message: 'Контакт не подтверждён. Проверьте записи среди личных вещей Клары.', type: 'info' });
      return;
    }
    if (person) {
      markEvidenceViewed('person:' + person.id);
      showPerson(person.id);
      setPeopleOpen(true);
      setKeyInput('');
      setUnlockFeedback({ message: 'Открыто досье · ' + person.name, type: 'success' });
      return;
    }
    if (query === 'таксофон' || query.includes('автостанци')) {
      setKeyInput('');
      if (hasStationLog) readFile('D06');
      else if (engine.availableLocations.some(l => l.id === 'loc_bus_booth')) setActivePanel('map');
      else setUnlockFeedback({ message: 'Проверьте вещи Клары или выясните, куда она направилась с фестиваля.', type: 'info' });
      return;
    }
    if (phoneRows.some(row => row.time === query || (row.number.includes('-') && row.number === query))) {
      setKeyInput('');
      setActivePanel('phone');
      return;
    }
    if (query.length < 3) {
      setUnlockFeedback({
        message: 'Введите фамилию, место или номер материала.',
        type: 'error',
      });
      return;
    }

    const matches = allDocuments.filter(doc =>
      normalize(doc.id) === query || doc.search_tags?.some(tag => normalize(tag) === query) ||
      normalize(doc.title).split(/[^а-яa-z0-9]+/).includes(query) || normalize(doc.title) === query
    );
    const fresh = matches.filter(d => !isDocUnlocked(d.id) && isConditionMet(d.unlockCondition, state));
    const eligible = matches.filter(d => isDocUnlocked(d.id) || fresh.includes(d));
    const target = eligible.find(d => normalize(d.id) === query || normalize(d.title) === query) ?? eligible[0];
    if (!target) {
      setUnlockFeedback({
        message: matches.length ? 'Нужны дополнительные улики. Проверьте допросы и карту.' : 'Совпадений нет. Попробуйте фамилию, предмет или название места.',
        type: 'info',
      });
      return;
    }
    if (fresh.length) {
      engine.unlockDocuments(fresh.map(d => d.id));
      setCollapsed(prev => prev.filter(name => !fresh.some(d =>
        (name === 'Планы' && d.kind === 'map') || (name === 'Фотографии' && d.kind === 'photo') ||
        (name === 'Документы' && d.kind === 'document')
      )));
    }
    openMaterial(target.id);
    setKeyInput('');
    setUnlockFeedback(fresh.length > 1 ? {
      message: `Новых материалов — ${fresh.length}. Неизученные отмечены точкой.`,
      type: 'success',
    } : null);
  };

  // Клик по интерактивной точке (hotspot) на фото
  const handleHotspotClick = (hotspot: HotspotItem) => {
    engine.discoverHotspot(selectedItemId, hotspot.id);
    // Если точка открывает улику (например, Зеркало -> P02, Тумбочка -> P03)
    if (hotspot.resultEvidenceId) {
      const targetId = hotspot.resultEvidenceId;
      if (!isDocUnlocked(targetId)) {
        setUnlockFeedback({
          message: 'Новая улика добавлена в материалы дела.',
          type: 'success',
        });
      }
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
    const other = (state.notes ?? []).filter(n => n?.id !== 'notebook');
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

  const comparison = unlockedPhotos.find(p => p.id !== currentItem.id);
  // Keep the investigative question on the desk. Specific moves are an opt-in hint.
  const journalRead = state.viewedEvidence.includes('D04');
  const porterChecked = state.viewedEvidence.includes('clue_porter_slept');
  const thomasChecked = state.viewedEvidence.includes('clue_thomas_left_bar');
  const timelineSolved = state.solvedQuestions.includes('Q01');
  const roomDetails = Number(isDocUnlocked('P02')) + Number(isDocUnlocked('P03'));
  const inspectingRoom = currentItem.id === 'P01' && roomDetails < 2;
  const task = (() => {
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
    if (!journalRead) return {
      text: 'Обе детали осмотрены. Кто поднимался на второй этаж той ночью?',
      hint: 'В материалах гостиницы есть журнал регистрации. Его можно найти по слову «журнал».',
      label: 'К журналу',
      go: () => readFile('D04'),
    };
    if (!porterChecked) return {
      text: 'Сверьте запись об обходе в 01:20 с показаниями ночного портье.',
      hint: 'В беседе с портье предъявите журнал регистрации. Уточните, почему запись сделана другой ручкой.',
      label: 'К портье',
      go: () => openInterview('I04'),
    };
    if (!thomasChecked && !state.askedQuestions.includes('q_thomas_02')) return {
      text: 'Чья версия вечера расходится с журналом гостиницы?',
      hint: 'Расспросите Вэйла о вечере. Сравните его показания со временем возвращения в гостиницу.',
      label: 'К опросу',
      go: () => openInterview('I03'),
    };
    if (!thomasChecked && !state.exploredLocations.includes('loc_lantern_bar')) return {
      text: 'Кто за пределами гостиницы может проверить алиби Вэйла?',
      hint: 'Осмотрите бар The Lantern на карте и прочитайте записку бармена.',
      label: 'На карту',
      go: () => setActivePanel('map'),
    };
    if (!thomasChecked) return {
      text: 'Как Вэйл объяснит расхождение с показаниями бармена?',
      hint: 'В разговоре с Вэйлом появился вопрос об отлучке из бара.',
      label: 'К опросу',
      go: () => openInterview('I03'),
    };
    if (!timelineSolved) return {
      text: 'Кого действительно видели у номера после 00:30?',
      hint: 'В разделе «Телефон» проверьте звонок в 00:31. В терминале отделите то, что можно доказать, от предположений.',
      label: 'В терминал',
      go: () => setActivePanel('terminal'),
    };
    if (!deductionConfirmed && !hasInventory && !knowsMaggie) return {
      text: 'Чего не хватает среди вещей Клары?',
      hint: 'Сравните акт вскрытия с описью. Проверьте также запись в блокноте.',
      label: 'К описи',
      go: () => readFile('D03'),
    };
    if (!deductionConfirmed) return {
      text: 'Какие три детали могут связывать это дело с другими?',
      hint: 'Откройте «Синтез улик». У каждого вопроса есть отдельная подсказка.',
      label: 'К синтезу',
      go: () => setSynthesisOpen(true),
    };
    return {
      text: archiveMatchFound ? 'Сопоставьте архивные карточки и завершите расследование.' : 'Встречались ли эти признаки в других делах?',
      hint: 'В архивном поиске терминала попробуйте сочетание предметов или материал на зеркале.',
      label: 'В терминал',
      go: () => setActivePanel('terminal'),
    };
  })();

  const closeMaterial = () => {
    setMaterialTrail(trail => trail.length > 1 ? trail.slice(0, -1) : trail);
    setUnlockFeedback(null);
    scrollTo('case-viewer');
  };
  const canGoBack = materialTrail.length > 1;
  const isOverlay = !!(activePanel || activeHotspotModal || isCompareModalOpen || isInspectModalOpen || isHintModalOpen);
  const deskActive = !isTimerExpired && !isFinaleActive && !synthesisOpen;
  useEscape(deskActive && isOverlay, () => {
    if (activeHotspotModal) setActiveHotspotModal(null);
    else if (isInspectModalOpen) setIsInspectModalOpen(false);
    else if (isCompareModalOpen) setIsCompareModalOpen(false);
    else if (isHintModalOpen) setIsHintModalOpen(false);
    else setActivePanel(null);
  });
  useEscape(deskActive && (canGoBack || peopleOpen), () => {
    if (canGoBack) closeMaterial();
    else setPeopleOpen(false);
  }, 'viewer');
  useEffect(() => {
    if (!(isOverlay || synthesisOpen || isTimerExpired || isFinaleActive)) return;
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = old; };
  }, [isOverlay, synthesisOpen, isTimerExpired, isFinaleActive]);

  if (!caseFile.documents.length) return <div className="p-8 text-primary">Материалы готовятся к публикации. <Link href="/">Вернуться в архив</Link></div>;
  if (!isLoaded) return <div className="p-8 font-mono text-primary">Загрузка материалов дела…</div>;

  return (
    <div className="min-h-screen [overflow-anchor:none] bg-[#0e1015] text-[#e2e8f0] font-sans antialiased flex flex-col selection:bg-[#c5a059]/30 selection:text-white relative">
      {/* ======================================================== */}
      {/* 1. ВЕРХНИЙ БАР (HEADER)                                  */}
      {/* ======================================================== */}
      <header className="h-14 border-b border-[#1e232d] bg-[#0e1015] px-4 flex items-center justify-between shrink-0 sticky top-0 z-40">
        {/* Логотип с гербом слева */}
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-3 group transition-opacity hover:opacity-90">
            {/* SVG Герб Отдела Внутренних Расследований */}
            <svg
              width="32"
              height="38"
              viewBox="0 0 34 40"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="shrink-0 transition-transform group-hover:scale-105"
            >
              <path
                d="M17 1.5 L31.5 5.5 V18 C31.5 28.5 22 36.5 17 38.5 C12 36.5 2.5 28.5 2.5 18 V5.5 L17 1.5 Z"
                stroke="#c5a059"
                strokeWidth="1.5"
                fill="none"
              />
              <path
                d="M17 4.5 L28.5 7.8 V17.5 C28.5 26 21 33.2 17 35 C13 33.2 5.5 26 5.5 17.5 V7.8 L17 4.5 Z"
                stroke="#c5a059"
                strokeWidth="0.8"
                strokeOpacity="0.6"
                fill="none"
              />
              <line x1="17" y1="8" x2="17" y2="30" stroke="#c5a059" strokeWidth="1.2" />
              <circle cx="17" cy="8" r="1.2" fill="#c5a059" />
              <line x1="13" y1="12" x2="21" y2="12" stroke="#c5a059" strokeWidth="1.2" />
              <path
                d="M11 15 C11 20, 14 24, 17 26 C20 24, 23 20, 23 15"
                stroke="#c5a059"
                strokeWidth="1"
                fill="none"
              />
              <path
                d="M8.5 13 C8.5 21, 13 27, 17 29 C21 27, 25.5 21, 25.5 13"
                stroke="#c5a059"
                strokeWidth="0.8"
                strokeOpacity="0.7"
                fill="none"
              />
            </svg>
            <div className="hidden min-[420px]:flex flex-col">
              <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-zinc-100 leading-tight">
                АРХИВ БЕЛМОНДА
              </span>
              <span className="text-[11px] text-zinc-400 font-normal leading-tight">
                <span className="xl:hidden">{caseFile.title}</span>
                <span className="hidden xl:inline">Отдел внутренних расследований</span>
              </span>
            </div>
            <span className="hidden min-[365px]:block min-[420px]:hidden font-display text-sm">{caseFile.title}</span>
          </Link>
        </div>

        {/* По центру: "Дело №001 / Комната 12" + Терминальный таймер расследования */}
        <div className="flex items-center gap-3">
          <div className="hidden xl:flex items-center text-xs tracking-wide">
            <span className="text-zinc-500 font-medium">{caseFile?.number || 'Дело №001'}</span>
            <span className="text-zinc-600 mx-2.5">/</span>
            <span className="text-zinc-200 font-medium">{caseFile?.title || 'Комната 12'}</span>
          </div>

          {/* Стилизованный под терминал таймер обратного отсчета на 20:00 */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xs font-mono text-xs border tracking-wider uppercase transition-all shadow-sm ${
              timeLeft <= 180
                ? 'bg-red-950/70 border-red-500/80 text-red-400 animate-pulse shadow-[0_0_12px_rgba(239,68,68,0.4)]'
                : 'bg-[#141820] border-[#c5a059]/40 text-[#c5a059]'
            }`}
            title="Оставшееся время следственной сессии: 20:00"
          >
            <Clock className={`size-3.5 ${timeLeft <= 180 ? 'text-red-400' : 'text-[#c5a059]'}`} />
            <span className="font-bold tabular-nums text-xs sm:text-sm tracking-widest">{formatTime(timeLeft)}</span>
            <span className="text-[9px] opacity-70 hidden sm:inline">СЕССИЯ ОВР</span>
          </div>

          {/* Инструменты расследования: допросы, карта, терминал */}
          <div className="hidden lg:flex items-center gap-1.5">
            {deskTools.map(tool => (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActivePanel(tool.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 border hover:border-primary hover:text-primary rounded-xs font-mono text-xs tracking-wider transition-colors ${
                  tool.id === 'phone' ? 'border-primary/50 bg-primary/10 text-primary' : 'border-[#1e232d] bg-[#12151b] text-zinc-300'
                }`}
              >
                <tool.icon className="size-3.5" />
                <span>{tool.label}
                  {tool.id === 'phone' && stationLead && <i aria-hidden="true" className="ml-1 inline-block size-1.5 rounded-full bg-primary align-middle" title="Новая зацепка" />}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Справа: статус доступа, поиск, кнопка сброса и настройки */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Индикатор статуса доступа */}
          {playerEmail && (
            <div className="hidden 2xl:flex items-center gap-1.5 border border-emerald-500/40 bg-emerald-950/30 px-2 py-1 rounded-xs text-[10px] font-mono text-emerald-400">
              <ShieldCheck className="size-3 text-emerald-400" />
              <span className="truncate max-w-[130px]" title={playerEmail}>
                {playerEmail}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleResetProgress}
            title="Начать дело заново"
            className="text-zinc-400 hover:text-amber-400 transition-colors p-1.5 rounded-sm hover:bg-[#181c24] flex items-center gap-1"
          >
            <RotateCcw className="size-3.5" />
          </button>

          <button type="button" aria-label="Подсказка" title="Подсказка" className="p-1.5 text-[#c5a059]" onClick={() => setIsHintModalOpen(true)}>
            <Lightbulb className="size-4" />
          </button>
          {process.env.NEXT_PUBLIC_CASE_MUSIC === 'true' && <BackgroundMusic />}
        </div>
      </header>

      {engine.syncError && <p role="alert" className="bg-amber-950 p-2 text-center text-sm text-amber-100">
        {userId ? 'Нет связи с архивом. Серверное сохранение недоступно.' : 'Браузер не сохраняет изменения. Не закрывайте вкладку.'}
      </p>}
      {/* Нижняя панель инструментов для телефонов и планшетов (в шапке кнопки видны только на широком экране) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-4 border-t border-[#1e232d] bg-[#0e1015]/95 backdrop-blur">
        {deskTools.map(tool => (
          <button
            key={tool.id}
            type="button"
            onClick={() => setActivePanel(tool.id)}
            className={`flex flex-col items-center gap-1 py-2.5 active:text-primary font-mono text-[10px] tracking-wider ${
              tool.id === 'phone' ? 'text-primary bg-primary/10 border-t-2 border-primary/60' : 'text-zinc-300'
            }`}
          >
            <tool.icon className="size-4" />
            <span>{tool.label}
              {tool.id === 'phone' && stationLead && <i aria-hidden="true" className="ml-1 inline-block size-1.5 rounded-full bg-primary align-middle" title="Новая зацепка" />}
            </span>
          </button>
        ))}
      </nav>

      {/* ======================================================== */}
      {/* ОСНОВНОЙ КОНТЕНТ: СЕТКА ИЗ 3 ПАНЕЛЕЙ (GRID LAYOUT)        */}
      {/* ======================================================== */}
      <div
        className={`flex-1 p-3 pb-20 lg:pb-4 sm:p-4 sm:pb-20 grid grid-cols-1 lg:grid-cols-[224px_minmax(0,1fr)_244px] xl:grid-cols-[252px_minmax(0,1fr)_280px] gap-3 items-start max-w-[1720px] mx-auto w-full transition-all duration-300 ${
          isTimerExpired ? 'filter blur-[2px] pointer-events-none select-none opacity-40' : ''
        }`}
      >
        <aside id="materials" className="case-side scroll-mt-16">
          <div className="flex items-center justify-between px-3 pb-3">
            <h2 className="font-display text-lg uppercase tracking-wide">Материалы дела</h2>
            <span className="font-mono text-xs text-primary">{deductionCandidates.length} / {allDocuments.length}</span>
          </div>
          <button type="button" className="case-group" aria-label="Люди" aria-expanded={peopleOpen} aria-controls="people-list" onClick={() => setPeopleOpen(v => !v)}>
            <User size={16}/><span>Люди</span><small>{knownPeople.length}</small>{peopleOpen ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          </button>
          <div id="people-list" hidden={!peopleOpen}>
            {knownPeople.map(p => <button type="button" key={p.id} className="case-row" aria-pressed={p.id === activeCharacter?.id && activeTab === 'people'}
              onClick={() => showPerson(p.id)}>{p.name}<ChevronRight className="ml-auto shrink-0" size={14}/></button>)}
          </div>
          <button type="button" className="case-group" aria-label="Звонки" onClick={() => setActivePanel('phone')}>
            <Phone size={16}/><span>Звонки</span><small>{allCalls.length}</small><ChevronRight size={14}/>
          </button>
          {[
            {name:'Документы', icon:FileText, items:docsList},
            {name:'Фотографии', icon:ImageIcon, items:photosList},
            {name:'Планы', icon:MapPin, items:mapsList},
          ].map(({name, icon:Icon, items}) => {
            const open = !collapsed.includes(name);
            const shown = items.filter(mat => isDocUnlocked(mat.id));
            return <div key={name}>
              <button type="button" className="case-group" aria-expanded={open} onClick={() => setCollapsed(open ? [...collapsed,name] : collapsed.filter(n => n !== name))}>
                <Icon size={16}/><span>{name}</span><small>{shown.length}/{items.length}</small>{open ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
              </button>
              {open && (shown.length ? shown.map(mat => (
                <button type="button" key={mat.id} className="case-row" title={mat.title}
                  aria-pressed={currentItem.id === mat.id} onClick={() => { setUnlockFeedback(null); openMaterial(mat.id); }}>
                  {mat.kind === 'photo' ? <img src={mat.mediaUrl || mat.image_asset || mat.content} alt="" className="h-8 w-11 shrink-0 object-cover"/>
                    : <span className="text-[11px] font-mono text-zinc-400">{mat.id.length <= 6 ? mat.id : 'ОВР'}</span>}
                  <span>{mat.title.replace(/^(?:Макро-фото|Фото|Звонок): /, '')}</span>
                  {!state.viewedEvidence.includes(mat.id) && <span className="ml-auto size-1.5 shrink-0 rounded-full bg-primary" title="Не изучено"/>}
                </button>
              )) : <p className="px-3 py-2 text-sm text-zinc-400">Пока нет материалов</p>)}
            </div>;
          })}
          <button className="lg:hidden px-3 pt-3 text-sm text-primary" onClick={() => scrollTo('desk')}>↑ К расследованию</button>
          <div className="mt-3 px-3 text-xs leading-relaxed text-zinc-400">
            Золотая точка отмечает новые материалы. Ищите по фамилии, месту или предмету.
          </div>
        </aside>

        <section id="desk" className="scroll-mt-16 flex flex-col gap-2.5 min-w-0 order-first lg:order-none">
          <div className="case-brief flex items-center gap-3 border-l-2 border-[#c5a059] px-3 py-2.5">
            <div className="flex-1">
              <div className="flex items-center gap-2 text-xs uppercase font-display tracking-widest text-[#dfbc7a]">
                <span className="hidden sm:flex items-center gap-1"><Crosshair size={14}/> Текущая задача</span>
                <span className="case-progress">
                  Дело {engine.progressPercentage}%
                  <progress aria-label="Прогресс расследования" max={100} value={engine.progressPercentage} />
                </span>
              </div>
              <p aria-live="polite" className="mt-1 leading-snug text-[15px] text-zinc-100">{task.text}</p>
            </div>
            {inspectingRoom ? (
              <span className="shrink-0 text-sm font-bold text-[#dfbc7a]" role="status">{roomDetails} из 2</span>
            ) : (
              <button type="button" onClick={task.go} className="shrink-0 rounded-sm bg-[#dfbc7a] px-3 py-2.5 text-sm font-bold text-black hover:bg-[#efd4a0]">
                {task.label}
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-stretch gap-2">
            <form onSubmit={(event) => { event.preventDefault(); searchCase(keyInput); }} className="flex flex-auto items-center bg-[#0a0d12] border border-white/15 focus-within:border-primary">
              <Search size={16} className="mx-3 shrink-0 text-zinc-400"/>
              <input ref={unlockInputRef} type="text" autoComplete="off" maxLength={90} aria-label="Поиск по материалам и людям"
                value={keyInput} onChange={e => { setKeyInput(e.target.value); setUnlockFeedback(null); }}
                placeholder="Поиск по делу" className="min-w-0 w-24 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-xs placeholder:tracking-wider placeholder:text-zinc-400"/>
              <button type="submit" className="bg-[#ceab6b] self-stretch px-4 font-display uppercase tracking-wide text-sm text-black hover:bg-[#e8c07b]">Найти</button>
            </form>
            <button id="synthesis" type="button" onClick={() => deductionConfirmed ? setActivePanel('terminal') : setSynthesisOpen(true)}
              className="flex items-center justify-center gap-2 border border-[#c5a059]/50 px-3 py-2 font-display tracking-wide text-sm text-primary hover:bg-primary/10">
              <Sparkles size={15}/>{deductionConfirmed ? 'ОТКРЫТЬ АРХИВ' : <>СИНТЕЗ УЛИК <span className="font-mono">{deductionPicks.filter(Boolean).length}/3</span></>}
            </button>
            <button type="button" className="lg:hidden flex-1 text-sm text-zinc-300" onClick={() => scrollTo('materials')}>Материалы</button>
            <button type="button" className="lg:hidden text-sm text-zinc-300" onClick={() => {setActiveTab('people');scrollTo('dossier');}}>Досье</button>
          </div>
          {unlockFeedback && <div role="status" className="flex items-center justify-between gap-2 px-1 text-sm text-zinc-300">
            <span>{unlockFeedback.message}</span>
            <button type="button" aria-label="Скрыть сообщение" onClick={() => setUnlockFeedback(null)}><X size={14}/></button>
          </div>}
          {/* ЦЕНТРАЛЬНЫЙ ПРОСМОТРЩИК УЛИК */}
          <div id="case-viewer" className="scroll-mt-16 bg-[#0b0d11] border border-[#1e232d] rounded-sm overflow-hidden flex flex-col">
            <div className="px-3.5 py-2.5 border-b border-white/10 bg-[#171c24] flex items-center gap-3 justify-between">
              <h2 className="font-display text-base tracking-wide">{currentItem.title}</h2>
              <div className="flex items-center gap-2 shrink-0">
                {currentItem.kind !== 'photo' && <span className="font-mono text-xs text-primary">{currentItem.id.length <= 6 ? currentItem.id : 'ОВР'}</span>}
                {canGoBack && <button type="button" className="flex items-center gap-1.5 p-1 text-zinc-300 hover:text-primary"
                  aria-label={currentItem.kind === 'photo' ? 'Закрыть фотографию' : 'Закрыть материал'} title="Вернуться к предыдущему материалу (Esc)" onClick={closeMaterial}>
                  <kbd className="hidden sm:block border border-white/20 rounded-sm px-1 text-xs">Esc</kbd><X size={18}/>
                </button>}
              </div>
            </div>
            {/* Область отображения: ФОТОГРАФИЯ, ДОКУМЕНТ или ЗВОНОК */}
            {currentItem.kind === 'photo' ? (
              <div className="case-photo relative self-center max-w-full bg-black select-none overflow-hidden">
                <img
                  src={currentItem.mediaUrl || currentItem.image_asset || currentItem.content || '/images/case-001/room_overview.jpg'}
                  alt={currentItem.title}
                  className="block max-h-[max(300px,calc(100dvh_-_345px))] w-auto h-auto brightness-95 cursor-zoom-in" onClick={() => setIsInspectModalOpen(true)}
                />

                {/* Интерактивные точки-метки (если есть у фото) */}
                {currentItem.hotspots?.map((hotspot) => {
                  return (
                    <button
                      key={hotspot.id}
                      type="button"
                      onClick={() => handleHotspotClick(hotspot)}
                      style={{ left: `${hotspot.x}%`, top: `${hotspot.y}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 group cursor-pointer flex items-center justify-center size-10 z-20 rounded-full focus-visible:outline-amber-400"
                      title={`Осмотреть: ${hotspot.name}`}
                    >
                      <span className="relative flex size-5 items-center justify-center rounded-full border border-white/80 bg-black/60 shadow-lg group-hover:scale-110 group-hover:border-[#c5a059] transition-transform">
                        <span className="size-1.5 rounded-full bg-white group-hover:bg-[#c5a059]" />
                      </span>
                      <span className="absolute top-8 whitespace-nowrap bg-black/85 border border-[#1e232d] group-hover:border-[#c5a059]/80 text-zinc-200 group-hover:text-white text-[11px] px-2 py-0.5 rounded-sm shadow-md backdrop-blur-xs flex items-center gap-1 transition-all">
                        {hotspot.iconType === 'user' && (
                          <User className="size-3 text-zinc-400 group-hover:text-[#c5a059]" />
                        )}
                        <span>{hotspot.name}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : currentItem.kind === 'document' || currentItem.kind === 'call' ? (
              <article key={currentItem.id} className="case-paper">
                <header className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-black/25">
                  <span className="font-display text-sm tracking-wider uppercase">{currentItem.kind === 'call' ? 'Служба связи' : 'Белмонд · ОВР'}</span>
                  <span className="case-stamp">{currentItem.date || 'Копия ОВР'}</span>
                </header>
                <div className="whitespace-pre-wrap break-words">{currentItem.content || currentItem.description}</div>
                {(currentItem.id === 'D03' || currentItem.description?.startsWith('Пометка Келлера.')) && (
                  <p className="mt-5 border-t border-black/20 pt-3 font-hand text-[1.35rem] leading-tight text-[#284764]">
                    {currentItem.description}
                  </p>
                )}
              </article>
            ) : (
              /* Карта местности */
              <div className="relative w-full bg-black select-none overflow-hidden">
                {previewMap ? <CityMap compact locations={engine.availableLocations} exploredLocationIds={state.exploredLocations} onExploreLocation={engine.exploreLocation} onSelectEvidence={openEvidenceFromPanel} /> : <img
                  src={inspectionImage}
                  alt=""
                  className="block w-full h-auto"
                />}
              </div>
            )}

            {['D01','D03','D05','D06','D07','D02','D04'].includes(currentItem.id) || currentItem.kind === 'call' ? (
              <div className="flex flex-wrap gap-2 px-3 py-2 text-sm text-primary border-t border-white/10">
                {['D03','D05','D06','D04'].includes(currentItem.id) || currentItem.kind === 'call' ?
                  <button onClick={() => setActivePanel('phone')} className="flex items-center gap-2 border border-primary/40 hover:bg-primary/10 px-3 py-2">
                    <Phone size={15}/>К звонкам
                  </button> : null}
                {['D03','D07'].includes(currentItem.id) && <button onClick={() => setActivePanel('map')} className="flex items-center gap-2 border border-primary/40 hover:bg-primary/10 px-3 py-2">
                  <MapPin size={15}/>Проверить на карте
                </button>}
                {['D01','D02','D06'].includes(currentItem.id) && <button className="border border-primary/40 hover:bg-primary/10 px-3 py-2" onClick={() => readFile('D03')}>Открыть опись вещей</button>}
                {currentItem.id === 'D04' && <button className="border border-primary/40 hover:bg-primary/10 px-3 py-2" onClick={() => openInterview('I04')}>Опросить портье</button>}
              </div>
            ) : null}
            {/* Нижняя панель просмотрщика с кнопками Осмотреть / Сравнить */}
            <div className="border-t border-[#1e232d] bg-[#101319] px-3.5 py-2 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsInspectModalOpen(true)}
                  className="flex items-center gap-1.5 text-zinc-300 hover:text-white sm:px-2.5 py-1 rounded-sm hover:bg-[#181c24] transition-colors"
                >
                  <Search className="size-3.5 text-zinc-400" />
                  <span>{currentItem.kind === 'document' && inspectionImage ? 'Открыть скан' : 'Осмотреть'}</span>
                </button>
                <button
                  type="button"
                  disabled={currentItem.kind !== 'photo' || !comparison}
                  onClick={() => setIsCompareModalOpen(true)}
                  className="disabled:hidden flex items-center gap-1.5 text-zinc-400 hover:text-white sm:px-2.5 py-1 rounded-sm hover:bg-[#181c24] transition-colors"
                >
                  <Columns className="size-3.5 text-zinc-500" />
                  <span>Сравнить</span>
                </button>
              </div>

              {/* Пагинация между открытыми фото */}
              {currentItem.kind === 'photo' && unlockedPhotos.length > 0 && (
                <div className="flex items-center gap-1 text-zinc-400 font-mono text-xs">
                  <button
                    type="button"
                    aria-label="Предыдущее фото" disabled={currentPhotoIndex <= 0}
                    onClick={() => {
                      if (currentPhotoIndex > 0) {
                        openMaterial(unlockedPhotos[currentPhotoIndex - 1].id);
                      }
                    }}
                    className="px-1.5 py-1.5 hover:text-zinc-200 disabled:opacity-40 transition-colors"
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <span>
                    {Math.max(1, currentPhotoIndex + 1)}/{unlockedPhotos.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Следующее фото" disabled={currentPhotoIndex >= unlockedPhotos.length - 1}
                    onClick={() => {
                      if (currentPhotoIndex < unlockedPhotos.length - 1) {
                        openMaterial(unlockedPhotos[currentPhotoIndex + 1].id);
                      }
                    }}
                    className="px-1.5 py-1.5 hover:text-zinc-200 disabled:opacity-40 transition-colors"
                  >
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {currentItem.kind === 'photo' && <div className="border-l border-[#967944] px-3">
            {currentItem.source && <div className="mb-1 text-xs tracking-wide text-primary">{currentItem.source} · {currentItem.date}</div>}
            <p className="text-[15px] text-zinc-300">{currentItem.description}</p>
          </div>}
        </section>

        <aside id="dossier" className="case-side scroll-mt-16">
          <div className="px-3">
            <div className="flex items-center justify-between gap-1 border-b border-white/10 mb-3">
              {(['people','keller','diary'] as const).map((tab,i) =>
                <button type="button" key={tab} onClick={() => setActiveTab(tab)} aria-pressed={tab === activeTab}
                  className="text-sm font-display uppercase tracking-wide text-zinc-400 pb-2 border-b-2 border-transparent hover:text-white aria-pressed:border-primary aria-pressed:text-primary">
                  {['Досье','Келлер','Дневник'][i]}
                </button>)}
            </div>
            {activeTab === 'people' && activeCharacter && <>
              <div className="flex items-center gap-3">
                {activeCharacter.avatarUrl ? <img className="w-[38%] aspect-[4/5] object-cover border border-white/25" src={activeCharacter.avatarUrl} alt={activeCharacter.name}/>
                  : <User size={52} className="text-zinc-500"/>}
                <div>
                  <h2 className="font-display text-xl text-zinc-100 leading-tight">{activeCharacter.name}</h2>
                  <p className="mt-1 text-sm text-[#d7b576]">{activeCharacter.role}{activeCharacter.age && ' · ' + activeCharacter.age}</p>
                  {activeCharacter.profession && <p className="mt-1 text-xs text-zinc-400">{activeCharacter.profession}</p>}
                </div>
              </div>
              <p className="text-sm text-zinc-300 leading-relaxed my-3">{activeCharacter.description}</p>
              {interview && <button type="button" className="mb-3 border border-primary/40 text-primary text-sm w-full py-2 hover:bg-primary/10"
                onClick={() => openInterview(interview.id)}>{interview.id === 'I01' ? 'Позвонить снова' : 'Открыть разговор'}</button>}
              {!interview && ['char_leo','char_thomas','char_edward'].includes(activeCharacter.id) &&
                <p className="mb-3 text-xs text-primary">Для допроса изучите журнал портье.</p>}
              <div className="flex flex-wrap gap-1.5" aria-label="Известные лица">
                {knownPeople.map(person => (
                  <button key={person.id} type="button" className="border border-transparent hover:border-white/50 aria-pressed:border-primary p-0.5"
                    onClick={() => showPerson(person.id)} aria-pressed={activeCharacter.id === person.id} title={person.name} aria-label={'Досье · ' + person.name}>
                    {person.avatarUrl ? <img alt="" src={person.avatarUrl} className="size-9 object-cover"/> : <User className="size-9"/>}
                  </button>
                ))}
              </div>
            </>}
            {/* Вкладка Келлера */}
            {activeTab === 'keller' && (
              <div className="p-3 bg-[#141820] border border-[#1e232d] rounded-sm text-xs space-y-2 text-zinc-300">
                <div className="font-semibold text-white uppercase text-[11px] text-[#c5a059]">
                  ЛИЧНОЕ ДЕЛО: ДЖЕЙМС КЕЛЛЕР
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  {detective.role}, {detective.age}. {detective.bio}
                </p>
                <div className="font-mono text-[10px] text-zinc-500 border-t border-[#1e232d] pt-2">
                  ОВР // БЕЛМОНД · 12.10.1999
                </div>
              </div>
            )}

            {/* Вкладка Дневника */}
            {activeTab === 'diary' && (
              <div className="p-3 bg-[#141820] border border-[#1e232d] rounded-sm text-xs space-y-2 text-zinc-300 max-h-[380px] overflow-y-auto">
                <div className="font-semibold text-white uppercase text-[11px] text-[#c5a059]">
                  ХРОНИКА СОБЫТИЙ ДЕЛА
                </div>
                <div className="space-y-2 text-[11px] font-mono text-zinc-400">
                  {timelineEntries.length > 0 ? (
                    timelineEntries.map((t: any, idx: number) => (
                      <div key={idx} className="border-b border-[#1e232d]/60 pb-1.5">
                        <div className="text-[#c5a059] text-[10px]">{t.date} · {t.time}</div>
                        <div className="text-zinc-300 mt-0.5">{t.event || t.text}</div>
                      </div>
                    ))
                  ) : (
                    <p>Подтверждённых событий пока нет.</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Блок "ЗАМЕТКИ" внизу с полем для текста и сохранением в localStorage */}
          <div className="border-t border-white/10 pt-3 mt-3 mx-3">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-2">
              <div className="flex items-center gap-1.5">
                <BookText className="size-3.5 text-zinc-400" />
                <span>ЗАМЕТКИ</span>
              </div>
              <span className="text-xs normal-case tracking-normal text-zinc-400">{userId ? "В профиле" : "В браузере"}</span>
            </div>
            <textarea
              maxLength={12000}
              value={notesText}
              onChange={handleNotesChange}
              aria-label="Заметки" placeholder="Версии, вопросы, связи… Без личных данных."
              className="w-full min-h-28 bg-[#0b0e13] border border-white/10 p-2.5 text-sm text-zinc-200 placeholder:text-zinc-500 resize-y focus:outline-none focus:border-primary/60 leading-relaxed"
            />
            <button className="lg:hidden block py-2 text-sm text-primary" onClick={() => scrollTo('desk')}>↑ К расследованию</button>
            <Link href="/privacy" className="text-xs text-zinc-400 underline underline-offset-4">Как хранятся данные</Link>
          </div>
        </aside>
      </div>

      {synthesisOpen && !isTimerExpired && <Room12Synthesis materials={deductionCandidates} picks={deductionPicks} onPick={engine.setDeductionPicks}
        onInvestigate={(id) => {
          setSynthesisOpen(false);
          if (id === 'P01') searchCase('номер 12');
          else readFile(id);
        }}
        onClose={() => setSynthesisOpen(false)} onConfirm={() => {
          engine.solveQuestion('archive_unlocked');
          setSynthesisOpen(false);
          setUnlockFeedback({ message: 'Три признака совпали. Проверьте похожие дела в архиве.', type: 'success' });
        }} />}

      {/* 1. Модальное окно осмотра интерактивной точки */}
      {activeHotspotModal && (
        <div role="dialog" aria-modal="true" aria-label="Осмотр детали" className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-[#101319] border border-[#c5a059]/60 max-w-md w-full p-5 rounded-sm space-y-3 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-[#1e232d] pb-2">
              <div className="flex items-center gap-2">
                <Crosshair className="size-4 text-[#c5a059]" />
                <h3 className="font-semibold text-white uppercase text-sm">
                  ОСМОТР: {activeHotspotModal.name}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Закрыть описание" onClick={() => setActiveHotspotModal(null)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-300 leading-relaxed font-sans">
              {activeHotspotModal.description}
            </p>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setActiveHotspotModal(null)}
                className="bg-[#c5a059] hover:bg-[#d4af66] text-[#0e1015] font-semibold text-xs px-4 py-1.5 rounded-sm transition-colors uppercase"
              >
                Принято к сведению
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Модальное окно "Осмотреть" (полный зум) */}
      {isInspectModalOpen && (
        <div role="dialog" aria-modal="true" aria-label="Полный осмотр" className="fixed inset-0 bg-black/95 z-50 flex flex-col p-4 backdrop-blur-md">
          <div className="flex items-center justify-between pb-3 border-b border-[#1e232d]">
            <div className="text-sm font-mono text-[#c5a059]">
              {currentItem.title} · Esc
            </div>
            <button
              type="button"
              aria-label="Закрыть осмотр" title="Закрыть осмотр (Esc)" onClick={() => setIsInspectModalOpen(false)}
              className="text-zinc-400 hover:text-white p-1"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="flex-1 min-h-0 flex items-center justify-center overflow-auto p-1 sm:p-4">
            {previewMap ? <div className="w-full max-w-5xl"><CityMap locations={engine.availableLocations} exploredLocationIds={state.exploredLocations} onExploreLocation={engine.exploreLocation} onSelectEvidence={id => {setIsInspectModalOpen(false); openEvidenceFromPanel(id);}} /></div>
              : inspectionImage ? <img src={inspectionImage} alt={currentItem.title} className="max-h-full max-w-full object-contain" />
              : <article className="max-w-2xl self-start whitespace-pre-wrap font-mono leading-relaxed text-zinc-200">{currentItem.content}</article>}
          </div>
          {currentItem.id === 'D03' && phoneNote && <p className="mx-auto mt-2 max-w-2xl px-4 py-2 bg-[#e8dfca] text-[#223b54] font-hand text-xl leading-tight">{phoneNote}</p>}
        </div>
      )}

      {/* 3. Модальное окно "Подсказка" */}
      {isHintModalOpen && (
        <div role="dialog" aria-modal="true" aria-label="Подсказка" className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
          <div className="bg-[#101319] border border-[#c5a059] max-w-md w-full p-5 rounded-sm space-y-3 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-[#1e232d] pb-2">
              <div className="flex items-center gap-2 text-[#c5a059]">
                <Lightbulb className="size-4 fill-[#c5a059]/20" />
                <h3 className="font-semibold text-white uppercase text-sm">
                  СЛЕДСТВЕННАЯ НАВОДКА ДЕТЕКТИВА
                </h3>
              </div>
              <button
                type="button"
                aria-label="Закрыть подсказку" onClick={() => setIsHintModalOpen(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-zinc-300 leading-relaxed">
              <p>{task.hint}</p>
              {stationLead && <p>По следу из блокнота можно выйти на свидетеля. Сверьте время и последние цифры в разделе «Телефон».</p>}
            </div>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsHintModalOpen(false)}
                className="bg-[#c5a059] hover:bg-[#d4af66] text-[#0e1015] font-semibold text-xs px-4 py-1.5 rounded-sm transition-colors uppercase"
              >
                Понятно
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Модальное окно "Сравнить" */}
      {isCompareModalOpen && comparison && inspectionImage && (
        <div role="dialog" aria-modal="true" aria-label="Сравнение материалов" className="fixed inset-0 bg-black/90 z-50 flex flex-col p-4 backdrop-blur-md">
          <div className="flex items-center justify-between pb-3 border-b border-[#1e232d]">
            <div className="text-sm font-mono text-[#c5a059]">
              СРАВНЕНИЕ МАТЕРИАЛОВ
            </div>
            <button
              type="button"
              aria-label="Закрыть сравнение" onClick={() => setIsCompareModalOpen(false)}
              className="text-zinc-400 hover:text-white p-1"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4 p-4 items-center justify-center">
            <div className="space-y-2 text-center">
              <div className="text-xs font-mono text-zinc-400">{comparison.title}</div>
              <img src={comparison.mediaUrl || comparison.content} alt={comparison.title} className="max-h-[70vh] mx-auto" />
            </div>
            <div className="space-y-2 text-center">
              <div className="text-xs font-mono text-zinc-400">{currentItem.title}</div>
              <img src={inspectionImage} alt={currentItem.title} className="max-h-[70vh] mx-auto" />
            </div>
          </div>
        </div>
      )}

      {/* 6. Предупреждение об истечении 20-минутного таймера расследования */}
      {/* ИНСТРУМЕНТЫ РАССЛЕДОВАНИЯ: допросы, карта, терминал */}
      {activePanel && (() => {
        const interviews = [...availableInterviews].sort((a,b) => Number(a.id === 'I01') - Number(b.id === 'I01'));
        const activeInterview =
          interviews.find((i) => i.id === activeInterviewId) ?? interviews[0] ?? null;
        const mapLocations = engine.availableLocations;
        const openDocuments = (caseFile.documents ?? []).filter((d) => isDocUnlocked(d.id));
        const titles = { phone: 'ТЕЛЕФОН · СЛУЖБА СВЯЗИ', interviews: activeInterview?.id === 'I01' ? 'ТЕЛЕФОН · МЭГГИ БРУКС' : 'ДОПРОСЫ', map: 'КАРТА БЕЛМОНДА', terminal: 'СЛУЖЕБНЫЙ ТЕРМИНАЛ' } as const;

        return (
          <div
            className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
            onClick={() => setActivePanel(null)}
          >
            <div
              role="dialog" aria-modal="true" aria-label={titles[activePanel]} key={activePanel}
              className="w-full min-w-0 max-w-4xl max-h-[88dvh] overflow-y-auto bg-[#101319] border border-[#1e232d] rounded-sm"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sticky top-0 z-10 flex items-center justify-between bg-[#101319] border-b border-[#1e232d] px-4 py-2.5">
                <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#c5a059]">
                  {titles[activePanel]}
                </span>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="text-zinc-400 hover:text-zinc-100 transition-colors p-1"
                  title="Закрыть"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="p-3 sm:p-4">
                {activePanel === 'phone' && <CasePhone calls={phoneRows} viewed={state.viewedEvidence} note={phoneNote}
                  contact={knowsMaggie ? callLog.find(c => c.id === 'C01') : undefined} read={readFile} openMap={() => setActivePanel('map')}
                  dial={() => {
                    if (!knowsMaggie) {
                      markEvidenceViewed('C01');
                      engine.solveQuestion('phone_contact_01');
                    }
                    setSelectedCharacterId('char_maggie');
                    setActiveTab('people');
                    openInterview('I01');
                  }} />}
                {activePanel === 'interviews' && (
                  <div className="space-y-3">
                    {interviews.length === 0 ? (
                      <p className="text-xs text-zinc-500 font-mono">Нет доступных протоколов допроса.</p>
                    ) : (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          {interviews.map((iv) => (
                            <button
                              key={iv.id}
                              type="button"
                              onClick={() => setActiveInterviewId(iv.id)}
                              className={`px-2.5 py-1 text-[11px] font-mono rounded-xs border transition-colors ${
                                activeInterview?.id === iv.id
                                  ? 'border-[#c5a059]/60 bg-[#161a22] text-[#c5a059]'
                                  : 'border-[#1e232d] text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              {iv.title}
                            </button>
                          ))}
                        </div>
                        {activeInterview && (
                          <InterviewDialog
                            key={activeInterview.id}
                            interview={activeInterview}
                            availableQuestions={activeInterview.questions.filter((q) => {
                              if (!q.unlockCondition) return true;
                              // «Улика предъявлена» считается только в рамках этого допроса
                              const scopedPresented = (engine.state.presentedClues ?? [])
                                .filter((c) => c.startsWith(`${activeInterview.id}:`))
                                .flatMap((c) => [c, c.split(':').pop() as string]);
                              return isConditionMet(q.unlockCondition, {
                                ...engine.state,
                                presentedClues: scopedPresented,
                              });
                            })}
                            askedQuestionIds={engine.state.askedQuestions}
                            onAskQuestion={(ivId, qId) => engine.askQuestion(ivId, qId)}
                            onPresentClue={(ivId, qId, clueId) => engine.presentClue(ivId, qId, clueId)}
                            allUnlockedDocuments={openDocuments}
                            onOpenEvidence={openEvidenceFromPanel}
                          />
                        )}
                      </>
                    )}
                  </div>
                )}

                {activePanel === 'map' && (
                  <CityMap
                    locations={mapLocations}
                    exploredLocationIds={engine.state.exploredLocations}
                    onExploreLocation={engine.exploreLocation}
                    onSelectEvidence={openEvidenceFromPanel}
                  />
                )}

                {activePanel === 'terminal' && canFinish && !isFinaleActive && (
                  <div className="mb-4 border border-[#c5a059]/60 bg-[#c5a059]/10 p-3 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <span className="text-[11px] font-mono text-[#c5a059]">
                      {caseFile.uiTexts?.UI_ARCHIVE_CONNECTION_FOUND ??
                        'Найдены два закрытых дела с теми же признаками. Откройте карточки A-118 и C-204 среди материалов.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePanel(null);
                        handleTriggerFinale();
                      }}
                      className="px-4 py-2 bg-[#c5a059] text-[#0e1015] font-mono font-bold text-xs uppercase tracking-wider rounded-xs shrink-0"
                    >
                      ЗАВЕРШИТЬ РАССЛЕДОВАНИЕ
                    </button>
                  </div>
                )}
                {activePanel === 'terminal' && (
                  <InvestigativeTerminal
                    caseId={caseFile.id}
                    terminalConfig={
                      caseFile.terminal
                        ? {
                            ...caseFile.terminal,
                            questions: engine.availableQuestions,
                          }
                        : undefined
                    }
                    solvedQuestionIds={engine.state.solvedQuestions}
                    onSolveQuestion={engine.solveQuestion}
                    isArchiveUnlocked={engine.isArchiveUnlocked}
                    viewedEvidenceIds={engine.state.viewedEvidence}
                    onOpenEvidence={openEvidenceFromPanel}
                  />
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {isTimerExpired && !isFinaleActive && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 sm:p-6 backdrop-blur-md animate-in fade-in duration-300">
          <div className="relative flex max-h-[92vh] overflow-y-auto w-full max-w-lg flex-col border-2 border-red-600/80 bg-[#0e1015] shadow-[0_0_60px_rgba(220,38,38,0.35)] p-6 sm:p-8 text-center space-y-5 rounded-xs">
            <div className="size-16 rounded-full border-2 border-red-500/50 bg-red-950/40 mx-auto flex items-center justify-center animate-pulse">
              <AlertTriangle className="size-8 text-red-500" />
            </div>

            <div className="space-y-2">
              <h2 className="font-mono text-base sm:text-lg font-bold text-red-400 uppercase tracking-wider leading-snug">
                ⚠️ ВНИМАНИЕ: СРОК РАССЛЕДОВАНИЯ ИСТЕК. ДОСТУП К АРХИВУ ЗАБЛОКИРОВАН
              </h2>
              <p className="font-mono text-xs sm:text-sm text-zinc-400 leading-relaxed">
                Лимит времени сессии следственного доступа (20:00) исчерпан. Согласно протоколу безопасности ОВР № 8-Б, материалы дела №001 временно заблокированы.
              </p>
            </div>

            <div className="border border-[#1e232d] bg-[#141820] p-3 text-[11px] font-mono text-zinc-400 text-left space-y-1">
              <div className="text-[#c5a059] font-semibold">СТАТУС СЕССИИ:</div>
              <div>• Таймер: 00:00 / 20:00 [ИСТЕК]</div>
              <div>• Протокол: АВТОМАТИЧЕСКАЯ БЛОКИРОВКА АРХИВА</div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={handleRestartTimer}
                className="flex items-center justify-center gap-2 border border-[#c5a059] bg-[#c5a059] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#0e1015] hover:bg-[#d4af66] transition-colors rounded-xs shadow-md active:scale-98"
              >
                <RotateCcw className="size-4" />
                <span>ПРОДЛИТЬ НА 20 МИНУТ</span>
              </button>
              <Link
                href="/"
                className="flex items-center justify-center gap-2 border border-[#1e232d] bg-[#141820] px-5 py-2.5 text-xs font-mono uppercase tracking-wider text-zinc-300 hover:text-white hover:border-zinc-500 transition-colors rounded-xs"
              >
                <Home className="size-4" />
                <span>ГЛАВНОЕ МЕНЮ</span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* 7. ФИНАЛЬНАЯ КАТ-СЦЕНА / РЕТРО-ТЕРМИНАЛ (TEXT-05) */}
      {isFinaleActive && (
        <div className="fixed inset-0 z-[100] bg-black text-[#c5a059] flex flex-col items-center justify-center p-6 sm:p-12 select-none overflow-y-auto animate-in fade-in duration-1000">
          {/* Ретро-сканлайны и сетка монитора */}
          <div
            className="absolute inset-0 pointer-events-none opacity-20"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0, 0, 0, 0.8) 3px, rgba(0, 0, 0, 0.8) 4px)',
            }}
          />
          <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.85)_100%)]" />

          {/* Контейнер ретро-монитора */}
          <div className="relative z-10 max-w-2xl w-full my-auto flex flex-col items-center text-center space-y-8 font-mono">
            {/* Гриф секретности вверху */}
            <div className="border border-[#c5a059]/40 bg-[#c5a059]/10 px-4 py-1 text-[11px] uppercase tracking-[0.2em] font-semibold text-[#c5a059] animate-pulse">
              Дело № 99-34 · Демо пройдено · 100%
            </div>

            {/* Текст TEXT-05 с эффектом печатной машинки */}
            <div className="min-h-[180px] sm:min-h-[220px] flex items-center justify-center">
              <div className="text-sm sm:text-base md:text-lg leading-relaxed text-[#c5a059] tracking-wide whitespace-pre-wrap drop-shadow-[0_0_12px_rgba(197,160,89,0.5)] font-mono font-medium max-w-xl">
                {FINALE_FULL_TEXT.slice(0, finaleCharIndex)}
                {!isFinaleTypingDone && (
                  <span className="inline-block w-2.5 h-5 bg-[#c5a059] ml-1 animate-pulse align-middle" />
                )}
              </div>
            </div>

            {/* Пропуск печати */}
            {!isFinaleTypingDone && (
              <button
                type="button"
                onClick={handleSkipTyping}
                className="text-[11px] text-zinc-500 hover:text-[#c5a059] transition-colors underline underline-offset-4 tracking-widest uppercase font-mono"
              >
                [ Нажмите для мгновенного вывода ]
              </button>
            )}

            {/* Кнопка "ГЛАВНОЕ МЕНЮ" (появляется после завершения печати) */}
            {isFinaleTypingDone && (
              <div className="pt-6 border-t border-[#c5a059]/30 w-full flex flex-col sm:flex-row items-center justify-center gap-4 animate-in fade-in duration-500">
                <button
                  type="button"
                  onClick={handleReturnToMainMenu}
                  className="w-full sm:w-auto px-8 py-3.5 border-2 border-[#c5a059] bg-[#c5a059] text-black font-bold font-mono text-xs sm:text-sm uppercase tracking-[0.15em] hover:bg-[#d4af66] hover:shadow-[0_0_25px_rgba(197,160,89,0.5)] transition-all active:scale-98"
                >
                  ГЛАВНОЕ МЕНЮ
                </button>
                <button
                  type="button"
                  onClick={handleRestartEntireInvestigation}
                  className="w-full sm:w-auto px-6 py-3.5 border border-[#c5a059]/50 bg-black/80 text-[#c5a059] font-mono text-xs uppercase tracking-wider hover:bg-[#161a22] hover:border-[#c5a059] transition-all"
                >
                  ПЕРЕЗАПУСТИТЬ ДЕЛО ЗАНОВО
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export { CaseInvestigationLayout };
