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
  Settings,
  Crosshair,
  ArrowRight,
  Lightbulb,
  Edit3,
  BookText,
  Columns,
  Maximize2,
  X,
  CheckCircle2,
  Shield,
  BookOpen,
  Lock,
  Unlock,
  Terminal,
  RotateCcw,
  AlertCircle,
  Eye,
  KeyRound,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Home,
  Sparkles,
} from 'lucide-react';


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
  const [selectedItemId, selectItem] = useState(firstId);
  const setSelectedItemId = (id: string) => {
    selectItem(id);
    if (window.innerWidth < 1024) {
      requestAnimationFrame(() => document.getElementById('case-viewer')?.scrollIntoView({ block: 'start' }));
    }
  };
  const [activeTab, setActiveTab] = useState<'people' | 'keller' | 'diary'>('people');
  const [selectedCharacterId, setSelectedCharacterId] = useState<string>('char_clara');

  // Дедукция: игрок сам выбирает три материала, образующих повторяющийся «почерк» преступника
  const [deductionMisses, setDeductionMisses] = useState(0);
  const [deductionMessage, setDeductionMessage] = useState<string | null>(null);

  // Раскрытие категорий в левом меню
  const [isDocsOpen, setIsDocsOpen] = useState(true);
  const [isPhotosOpen, setIsPhotosOpen] = useState(true);
  const [isCallsOpen, setIsCallsOpen] = useState(false);
  const [isMapsOpen, setIsMapsOpen] = useState(false);
  const [isNewBannerVisible, setIsNewBannerVisible] = useState(true);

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
  const [activePanel, setActivePanel] = useState<'interviews' | 'map' | 'terminal' | null>(null);
  const [activeInterviewId, setActiveInterviewId] = useState<string | null>(null);

  // ----------------------------------------------------------
  // СОСТОЯНИЯ ТАЙМЕРА И ФИНАЛЬНОЙ КАТ-СЦЕНЫ
  // ----------------------------------------------------------

  const { state, markEvidenceViewed, isLoaded } = engine;
  const deductionPicks = state.deductionPicks ?? ['', '', ''];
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

  // Звонки (из calls.json или caseFile)
  const allCalls: CaseMaterial[] = useMemo(() => {
    const raw = caseFile.callLog?.rows ?? [];
    return raw.map((c, index) => ({
      id: c.id ?? `call-${index}`,
      type: 'call' as const,
      kind: 'call' as const,
      title: `Звонок: ${c.time || c.number}`,
      date: `${c.date}.1999, ${c.time}`,
      author: 'АТС Pinecrest',
      source: 'Выписка телефонных соединений',
      caller: c.caller || c.number,
      recipient: c.recipient,
      duration: c.duration,
      summary: c.summary,
      content: `ВЫПИСКА АТС // ${c.date}.1999\nВремя: ${c.time}\nНомер: ${c.number}\nНаправление: ${c.type || '—'}\nАбонент: ${c.caller || '—'} -> ${c.recipient || '—'}\nДлительность: ${c.duration || '—'}\nСтатус: ${c.status === 'UNANSWERED' ? 'без ответа' : 'соединение установлено'}\n\nСВОДКА:\n${c.summary || 'Нет комментариев'}`,
    }));
  }, [caseFile?.callLog?.rows]);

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
      setSelectedItemId(evidenceId);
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

  // Новые разблокированные материалы (для подкатегории "НОВЫЕ МАТЕРИАЛЫ")
  const newMaterials = allDocuments.filter(d => isDocUnlocked(d.id) && !state.viewedEvidence.includes(d.id)).slice(-3);
  const currentItem: CaseMaterial = (canRead && allDocuments.find(d => d.id === selectedItemId))
    || allCalls.find(c => c.id === selectedItemId)
    || allDocuments.find(d => d.id === firstId) || allDocuments[0] || { id: '', title: '' };
  const inspectionImage = currentItem.mediaUrl || currentItem.image_asset ||
    (currentItem.content?.startsWith('/images/') ? currentItem.content : undefined);
  const previewMap = currentItem.id === 'MAP-01';

  // Проверка открытости персонажа:
  // Клара Вэнс и горничная Джулия известны сразу из рапорта D01.
  // Остальные открываются, если разблокированы связанные с ними улики (или упомянуты в найденных тегах).
  const isCharacterUnlocked = (char: CaseCharacter) => {
    if (!char) return false;
    if (char.id === 'char_clara' || char.id === 'char_julia') return true;
    const viewed = engine.state.viewedEvidence ?? [];
    // Человек становится известен, когда изучен связанный с ним материал или стал доступен его допрос
    if (char.linkedEvidence && char.linkedEvidence.some((evId) => viewed.includes(evId))) return true;
    return (engine.availableInterviews ?? []).some((iv: any) => iv.personId === char.id);
  };

  const activeCharacter = allPeople.find(p => p.id === selectedCharacterId) ?? allPeople[0];

  // ==========================================================
  // 3. ИГРОВЫЕ ДЕЙСТВИЯ (UNLOCK, HOTSPOTS, NOTES)
  // ==========================================================

  // Три константы дела (ритуал, трофей, счётчик). Игроку они не подписаны:
  // он сам выбирает материалы. Для каждой константы подходит один из перечисленных материалов.
  const DEDUCTION_CONSTANTS: string[][] = [
    ['P02'], // чёрная ткань на зеркале
    ['P03'], // часы со стрелками на 3
    ['P06', 'D03', 'clue_ring_confirmed_stolen'], // пропавшее кольцо
  ];

  // Выбирать можно только уже открытые фотографии и документы
  const deductionCandidates = allDocuments.filter(
    (d) => (d.kind === 'photo' || d.kind === 'document') && isDocUnlocked(d.id)
  );

  const isDeductionSetCorrect = (picks: string[]) => {
    if (picks.length !== 3 || picks.some((id) => !isDocUnlocked(id)) || new Set(picks).size !== picks.length) return false;
    return DEDUCTION_CONSTANTS.every((group) => picks.some((id) => group.includes(id)));
  };

  const handleCheckDeduction = () => {
    if (deductionPicks.some((id) => !id)) {
      setDeductionMessage('Выберите материал в каждой из трёх ячеек.');
      return;
    }
    if (isDeductionSetCorrect(deductionPicks)) {
      setDeductionMessage(null);
      engine.solveQuestion('archive_unlocked');
      return;
    }
    const misses = deductionMisses + 1;
    setDeductionMisses(misses);
    setDeductionMessage(
      misses >= 3
        ? 'Недостаточно оснований. Подсказка: ищите то, что не принадлежит гостинице, то, что пропало, и то, что остановилось.'
        : 'Недостаточно оснований: эти материалы не образуют повторяющийся признак. Попробуйте другое сочетание.'
    );
  };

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
  const handleUnlockKey = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = keyInput.trim().toLowerCase().replace(/ё/g, 'е').replace(/^(?:№\s*)?12$/, 'номер 12');
    if (!query) return;

    if (query.length < 3) {
      setUnlockFeedback({
        message: '[ОТКАЗ В ДОСТУПЕ]: Слишком короткий запрос. Введите ключевое слово из материалов дела.',
        type: 'error',
      });
      return;
    }

    let blockedByCondition = 0;

    // Ищем заблокированные материалы, совпадающие по search_tags, названию или id
    const newlyUnlocked = allDocuments.filter((doc) => {
      if (isDocUnlocked(doc.id)) return false;

      const matchesTag = doc.search_tags?.some((tag) => {
        const t = tag.toLowerCase().replace(/ё/g, 'е');
        return t === query || query.includes(t) || t.includes(query);
      });
      const matchesTitle = doc.title.toLowerCase().includes(query);
      const matchesId =
        doc.id.toLowerCase() === query ||
        doc.id.toLowerCase().replace(/[^a-z0-9]/g, '') === query.replace(/[^a-z0-9]/g, '');

      if (!(matchesTag || matchesTitle || matchesId)) return false;

      // Материал открывается ключом только если выполнены его условия (допрос, осмотр, дедукция...)
      if (!isConditionMet(doc.unlockCondition, state)) {
        blockedByCondition += 1;
        return false;
      }
      return true;
    });

    if (newlyUnlocked.length > 0) {
      const newIds = newlyUnlocked.map((d) => d.id);
      engine.unlockDocuments(newIds);

      // Автоматически открываем первый разблокированный документ
      setSelectedItemId(newlyUnlocked[0].id);

      setUnlockFeedback({
        message: `[ДОСТУП РАЗРЕШЕН]: Разблокировано материалов: ${newlyUnlocked.length} (${newlyUnlocked.map((d) => d.title).join(', ')})`,
        type: 'success',
      });
      setKeyInput('');
    } else {
      // Проверяем, возможно этот материал уже был открыт ранее
      const alreadyOpen = allDocuments.find((d) => {
        const matchesTag = d.search_tags?.some((t) => t.toLowerCase() === query);
        return (matchesTag || d.title.toLowerCase().includes(query)) && isDocUnlocked(d.id);
      });

      if (blockedByCondition > 0 && !alreadyOpen) {
        setUnlockFeedback({
          message: '[ДОСТУП ОГРАНИЧЕН]: Идентификатор распознан, но для доступа нужно продолжить расследование: допросы, осмотр мест, сопоставление улик.',
          type: 'info',
        });
        return;
      }

      if (alreadyOpen) {
        setSelectedItemId(alreadyOpen.id);
        setUnlockFeedback({
          message: `[СВЕДЕНИЯ В АРХИВЕ]: Материал «${alreadyOpen.title}» уже разблокирован и открыт на столе.`,
          type: 'info',
        });
        setKeyInput('');
      } else {
        setUnlockFeedback({
          message: `[ОТКАЗ В ДОСТУПЕ]: Идентификатор «${keyInput}» не найден в заблокированных реестрах.`,
          type: 'error',
        });
      }
    }
  };

  // Клик по заблокированному материалу
  const handleLockedItemClick = (item: CaseMaterial) => {
    setUnlockFeedback({
      message: isConditionMet(item.unlockCondition, state)
        ? 'Введите ключевое слово из материалов дела в консоль.'
        : 'Продолжайте расследование. Для доступа к этому материалу одного ключевого слова недостаточно.',
      type: 'error',
    });
    if (unlockInputRef.current) {
      unlockInputRef.current.focus();
    }
  };

  // Клик по интерактивной точке (hotspot) на фото
  const handleHotspotClick = (hotspot: HotspotItem) => {
    engine.discoverHotspot(selectedItemId, hotspot.id);
    // Если точка открывает улику (например, Зеркало -> P02, Тумбочка -> P03)
    if (hotspot.resultEvidenceId) {
      const targetId = hotspot.resultEvidenceId;
      if (!isDocUnlocked(targetId)) {
        setUnlockFeedback({
          message: `[УЛИКА ОБНАРУЖЕНА]: При детальном осмотре обнаружен новый материал «${allDocuments.find(d => d.id === targetId)?.title}»!`,
          type: 'success',
        });
      }
      setSelectedItemId(targetId);
      return;
    }

    if (hotspot.targetPhotoId) {
      setSelectedItemId(hotspot.targetPhotoId);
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
  const objective = !isDocUnlocked('P01') ? 'Прочитайте рапорт. Введите название гостиницы или номер комнаты в консоль.'
    : !isDocUnlocked('P02') || !isDocUnlocked('P03') ? 'Осмотрите обе отметки на общем снимке номера.'
    : !isDocUnlocked('D04') ? 'Найдите в консоли журнал портье. Сверьте время визитов с показаниями.'
    : !state.viewedEvidence.includes('D04') ? 'Прочитайте журнал регистрации гостиницы.'
    : !state.viewedEvidence.includes('clue_porter_slept') ? 'Проверьте запись об обходе. Предъявите портье журнал и расспросите о смене.'
    : !state.askedQuestions.includes('q_thomas_02') ? 'Спросите Томаса Вэйла, где он провёл вечер.'
    : !state.exploredLocations.includes('loc_lantern_bar') ? 'Проверьте рассказ Томаса на карте. Осмотрите бар.'
    : !state.viewedEvidence.includes('clue_thomas_left_bar') ? 'Вернитесь к Томасу с показаниями бармена.'
    : !state.solvedQuestions.includes('Q01') ? 'Ответьте в терминале на вопрос о времени после 00:30.'
    : !deductionConfirmed ? 'Сопоставьте три улики. Сверьте опись вещей с показаниями подруги Клары.'
    : !archiveMatchFound ? 'Найдите похожие дела в архивном поиске терминала.'
    : 'Изучите архивные карточки. Завершите расследование в терминале.';
  const goToObjective = () => {
    if (!isDocUnlocked('P01') || (!isDocUnlocked('D04') && isDocUnlocked('P02') && isDocUnlocked('P03'))) {
      unlockInputRef.current?.focus();
    } else if (!isDocUnlocked('P02') || !isDocUnlocked('P03')) setSelectedItemId('P01');
    else if (!state.viewedEvidence.includes('D04')) setSelectedItemId('D04');
    else if (!state.viewedEvidence.includes('clue_porter_slept')) {
      setActiveInterviewId('I04');
      setActivePanel('interviews');
    } else if (state.askedQuestions.includes('q_thomas_02') && !state.exploredLocations.includes('loc_lantern_bar')) {
      setActivePanel('map');
    } else if (!state.viewedEvidence.includes('clue_thomas_left_bar')) {
      setActiveInterviewId('I03');
      setActivePanel('interviews');
    } else if (state.solvedQuestions.includes('Q01') && !deductionConfirmed) {
      document.getElementById('synthesis')?.scrollIntoView({ block: 'center' });
    } else setActivePanel('terminal');
  };

  if (!caseFile.documents.length) return <div className="p-8 text-primary">Материалы готовятся к публикации. <Link href="/">Вернуться в архив</Link></div>;
  if (!isLoaded) return <div className="p-8 font-mono text-primary">Загрузка материалов дела…</div>;

  return (
    <div className="min-h-screen bg-[#0e1015] text-[#e2e8f0] font-sans antialiased flex flex-col selection:bg-[#c5a059]/30 selection:text-white relative">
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
              <span className="hidden sm:block text-[11px] text-zinc-400 font-normal leading-tight">
                Отдел внутренних расследований
              </span>
            </div>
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
            {(
              [
                { id: 'interviews', label: 'ДОПРОСЫ', icon: User },
                { id: 'map', label: 'КАРТА', icon: MapPin },
                { id: 'terminal', label: 'ТЕРМИНАЛ', icon: Terminal },
              ] as { id: 'interviews' | 'map' | 'terminal'; label: string; icon: React.ElementType }[]
            ).map((tool) => (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActivePanel(tool.id)}
                className="flex items-center gap-1.5 px-2.5 py-1 border border-[#1e232d] bg-[#12151b] hover:border-[#c5a059]/60 hover:text-[#c5a059] text-zinc-300 rounded-xs font-mono text-[11px] tracking-wider transition-colors"
              >
                <tool.icon className="size-3.5" />
                <span>{tool.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Справа: статус доступа, поиск, кнопка сброса и настройки */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Индикатор статуса доступа */}
          {playerEmail && (
            <div className="hidden xl:flex items-center gap-1.5 border border-emerald-500/40 bg-emerald-950/30 px-2 py-1 rounded-xs text-[10px] font-mono text-emerald-400">
              <ShieldCheck className="size-3 text-emerald-400" />
              <span className="truncate max-w-[130px]" title={playerEmail}>
                {playerEmail}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleResetProgress}
            title="Сбросить прогресс к началу (1/Всего)"
            className="text-zinc-400 hover:text-amber-400 transition-colors p-1.5 rounded-sm hover:bg-[#181c24] flex items-center gap-1"
          >
            <RotateCcw className="size-3.5" />
          </button>

          <button type="button" aria-label="Подсказка" className="p-1.5 text-[#c5a059] lg:hidden" onClick={() => setIsHintModalOpen(true)}>
            <Lightbulb className="size-4" />
          </button>
          {process.env.NEXT_PUBLIC_CASE_MUSIC === 'true' && <BackgroundMusic />}
        </div>
      </header>

      {engine.syncError && <p role="alert" className="bg-amber-950 p-2 text-center text-sm text-amber-100">
        {userId ? 'Нет связи с архивом. Серверное сохранение недоступно.' : 'Браузер не сохраняет изменения. Не закрывайте вкладку.'}
      </p>}
      {/* Нижняя панель инструментов для телефонов и планшетов (в шапке кнопки видны только на широком экране) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-3 border-t border-[#1e232d] bg-[#0e1015]/95 backdrop-blur">
        {(
          [
            { id: 'interviews', label: 'ДОПРОСЫ', icon: User },
            { id: 'map', label: 'КАРТА', icon: MapPin },
            { id: 'terminal', label: 'ТЕРМИНАЛ', icon: Terminal },
          ] as { id: 'interviews' | 'map' | 'terminal'; label: string; icon: React.ElementType }[]
        ).map((tool) => (
          <button
            key={tool.id}
            type="button"
            onClick={() => setActivePanel(tool.id)}
            className="flex flex-col items-center gap-1 py-2.5 text-zinc-300 active:text-[#c5a059] font-mono text-[10px] tracking-wider"
          >
            <tool.icon className="size-4" />
            <span>{tool.label}</span>
          </button>
        ))}
      </nav>

      {/* ======================================================== */}
      {/* ОСНОВНОЙ КОНТЕНТ: СЕТКА ИЗ 3 ПАНЕЛЕЙ (GRID LAYOUT)        */}
      {/* ======================================================== */}
      <div
        className={`flex-1 p-3 pb-20 lg:pb-4 sm:p-4 sm:pb-20 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_280px] xl:grid-cols-[275px_minmax(0,1fr)_295px] gap-3.5 max-w-[1720px] mx-auto w-full transition-all duration-300 ${
          isTimerExpired ? 'filter blur-[2px] pointer-events-none select-none opacity-40' : ''
        }`}
      >
        {/* ====================================================== */}
        {/* ЛЕВАЯ ПАНЕЛЬ: "МАТЕРИАЛЫ ДЕЛА"                         */}
        {/* ====================================================== */}
        <aside className="flex flex-col justify-between bg-[#101319] border border-[#1e232d] rounded-sm p-3.5 min-w-0 lg:min-h-[720px]">
          <div className="space-y-3.5">
            {/* Заголовок панели */}
            <div className="flex items-center justify-between pb-1">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
                МАТЕРИАЛЫ ДЕЛА
              </h2>
            </div>

            {/* Подкатегория "НОВЫЕ МАТЕРИАЛЫ (X)" */}
            {isNewBannerVisible && newMaterials.length > 0 && (
              <div className="space-y-1.5">
                <div className="bg-[#141820] border border-[#1e232d] px-2.5 py-1.5 rounded-sm flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="size-1.5 rounded-full bg-[#c5a059] shadow-[0_0_6px_#c5a059]" />
                    <span className="text-[11px] text-zinc-200 font-medium tracking-wide">
                      НОВЫЕ МАТЕРИАЛЫ ({newMaterials.length})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsNewBannerVisible(false)}
                    className="text-zinc-500 hover:text-zinc-300 text-xs transition-colors"
                    title="Скрыть оповещение"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-1 pl-1">
                  {newMaterials.map((mat) => {
                    const isSelected = selectedItemId === mat.id;
                    return (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => setSelectedItemId(mat.id)}
                        className={`w-full flex items-center gap-2 p-1.5 rounded-sm transition-all text-left ${
                          isSelected
                            ? 'bg-[#161a22] border border-[#c5a059]/40 shadow-sm'
                            : 'bg-transparent border border-transparent hover:bg-[#141720] hover:border-[#1e232d]'
                        }`}
                      >
                        {mat.mediaUrl || mat.image_asset || mat.content?.startsWith?.('/images') ? (
                          <img
                            src={mat.mediaUrl || mat.image_asset || mat.content}
                            alt=""
                            className="w-10 h-7 object-cover rounded-xs border border-[#1e232d] shrink-0"
                          />
                        ) : (
                          <div className="w-10 h-7 bg-[#0b0d11] border border-[#1e232d] rounded-xs flex items-center justify-center shrink-0">
                            <FileText className="size-3 text-zinc-400" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[11px] font-medium text-zinc-200 truncate leading-snug">
                            {mat.title.replace(/^Фото:\s*|Макро-фото:\s*/i, '')}
                          </div>
                          <span className="inline-block mt-0.5 border border-[#c5a059]/70 text-[#c5a059] bg-[#c5a059]/10 text-[8px] px-1 py-0 uppercase font-mono font-semibold rounded-xs">
                            НОВОЕ
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Категории с иконками, счетчиками и стрелочками */}
            <div className="space-y-1 text-xs">
              {/* 1. ДОКУМЕНТЫ */}
              <div>
                <button
                  type="button"
                  onClick={() => setIsDocsOpen(!isDocsOpen)}
                  className="w-full flex items-center justify-between px-2.5 py-2 text-zinc-300 hover:text-white hover:bg-[#161a22] rounded-sm transition-colors group"
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className="size-4 text-zinc-400 group-hover:text-zinc-200" />
                    <span>Документы</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-zinc-500">
                    <span className="font-mono text-xs">{docsList.length}</span>
                    {isDocsOpen ? (
                      <ChevronUp className="size-3 text-zinc-400" />
                    ) : (
                      <ChevronDown className="size-3 text-zinc-600" />
                    )}
                  </div>
                </button>

                {isDocsOpen && (
                  <div className="mt-1 space-y-1 pl-1">
                    {docsList.map((doc) => {
                      const unlocked = isDocUnlocked(doc.id);
                      const isSelected = selectedItemId === doc.id;

                      return (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => {
                            if (unlocked) {
                              setSelectedItemId(doc.id);
                            } else {
                              handleLockedItemClick(doc);
                            }
                          }}
                          className={`w-full flex items-center justify-between p-2 rounded-sm transition-all text-left ${
                            isSelected
                              ? 'bg-[#161a22] border border-[#c5a059]/40 text-white'
                              : unlocked
                              ? 'text-zinc-300 hover:bg-[#141720] hover:text-white border border-transparent'
                              : 'text-zinc-600 hover:text-zinc-400 hover:bg-[#12141a] border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {unlocked ? (
                              <FileText className="size-3.5 text-[#c5a059] shrink-0" />
                            ) : (
                              <Lock className="size-3.5 text-zinc-600 shrink-0" />
                            )}
                            <span className="text-[11px] truncate">
                              {unlocked ? doc.title : 'Заблокировано'}
                            </span>
                          </div>
                          {!unlocked && (
                            <span className="text-[9px] font-mono text-zinc-600 border border-zinc-800 px-1 py-0.2 rounded-xs uppercase">
                              КЛЮЧ
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2. ФОТОГРАФИИ */}
              <div>
                <button
                  type="button"
                  onClick={() => setIsPhotosOpen(!isPhotosOpen)}
                  className="w-full flex items-center justify-between px-2.5 py-2 text-zinc-200 hover:bg-[#161a22] rounded-sm transition-colors group"
                >
                  <div className="flex items-center gap-2.5">
                    <ImageIcon className="size-4 text-zinc-400 group-hover:text-zinc-200" />
                    <span>Фотографии</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-zinc-500">
                    <span className="font-mono text-xs">{photosList.length}</span>
                    {isPhotosOpen ? (
                      <ChevronUp className="size-3 text-zinc-400" />
                    ) : (
                      <ChevronDown className="size-3 text-zinc-600" />
                    )}
                  </div>
                </button>

                {isPhotosOpen && (
                  <div className="mt-1 space-y-1 pl-1">
                    {photosList.map((photo) => {
                      const unlocked = isDocUnlocked(photo.id);
                      const isSelected = selectedItemId === photo.id;
                      const photoUrl = photo.mediaUrl || photo.image_asset || photo.content;

                      return (
                        <button
                          key={photo.id}
                          type="button"
                          onClick={() => {
                            if (unlocked) {
                              setSelectedItemId(photo.id);
                            } else {
                              handleLockedItemClick(photo);
                            }
                          }}
                          className={`w-full flex items-center gap-2.5 p-1.5 rounded-sm transition-all text-left ${
                            isSelected
                              ? 'bg-[#161a22] border border-[#c5a059]/40 shadow-sm'
                              : unlocked
                              ? 'bg-transparent border border-transparent hover:bg-[#141720] hover:border-[#1e232d]'
                              : 'opacity-55 hover:opacity-80 bg-transparent border border-transparent'
                          }`}
                        >
                          <div className="relative w-12 h-9 rounded-xs overflow-hidden border border-[#1e232d] shrink-0 bg-[#0b0d11]">
                            {photoUrl ? (
                              <img
                                src={photoUrl}
                                alt=""
                                className={`w-full h-full object-cover ${!unlocked ? 'blur-xs grayscale brightness-40' : ''}`}
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center">
                                <ImageIcon className="size-3 text-zinc-600" />
                              </div>
                            )}
                            {!unlocked && (
                              <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                                <Lock className="size-3 text-zinc-400" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-medium text-zinc-200 truncate leading-snug">
                              {unlocked ? photo.title.replace(/^Фото:\s*|Макро-фото:\s*/i, '') : 'Заблокировано'}
                            </div>
                            {unlocked ? (
                              <span className="inline-block mt-0.5 border border-[#c5a059]/70 text-[#c5a059] bg-[#c5a059]/10 text-[8px] px-1 py-0 uppercase font-mono font-semibold rounded-xs">
                                ДОСТУПНО
                              </span>
                            ) : (
                              <span className="inline-block mt-0.5 text-zinc-600 text-[8px] font-mono">
                                ТРЕБУЕТСЯ КЛЮЧ
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 3. ЗВОНКИ */}
              <div>
                <button
                  type="button"
                  disabled={allCalls.length === 0}
                  onClick={() => setIsCallsOpen(!isCallsOpen)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-sm transition-colors group ${
                    allCalls.length === 0
                      ? 'text-zinc-600 cursor-not-allowed opacity-50'
                      : 'text-zinc-300 hover:text-white hover:bg-[#161a22]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Phone className="size-4 text-zinc-400 group-hover:text-zinc-200" />
                    <span>Звонки</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-zinc-500">
                    <span className="font-mono text-xs">{allCalls.length}</span>
                    {isCallsOpen ? (
                      <ChevronUp className="size-3 text-zinc-400" />
                    ) : (
                      <ChevronRight className="size-3 text-zinc-600 group-hover:text-zinc-400" />
                    )}
                  </div>
                </button>

                {isCallsOpen && allCalls.length > 0 && (
                  <div className="mt-1 space-y-1 pl-1">
                    {allCalls.map((call) => {
                      const isSelected = selectedItemId === call.id;
                      return (
                        <button
                          key={call.id}
                          type="button"
                          onClick={() => setSelectedItemId(call.id)}
                          className={`w-full flex items-center justify-between p-2 rounded-sm text-left transition-all ${
                            isSelected
                              ? 'bg-[#161a22] border border-[#c5a059]/40 text-white'
                              : 'text-zinc-300 hover:bg-[#141720] hover:text-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium truncate">{call.title}</div>
                            <div className="text-[10px] text-zinc-500 font-mono">{call.duration}</div>
                          </div>
                          <ChevronRight className="size-3 text-zinc-600 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 4. ЛЮДИ */}
              <button
                type="button"
                onClick={() => setActiveTab('people')}
                className="w-full flex items-center justify-between px-2.5 py-2 text-zinc-300 hover:text-white hover:bg-[#161a22] rounded-sm transition-colors group"
              >
                <div className="flex items-center gap-2.5">
                  <User className="size-4 text-zinc-400 group-hover:text-zinc-200" />
                  <span>Люди</span>
                </div>
                <div className="flex items-center gap-1.5 text-zinc-500">
                  <span className="font-mono text-xs">{allPeople.length}</span>
                  <ChevronRight className="size-3 text-zinc-600 group-hover:text-zinc-400" />
                </div>
              </button>

              {/* 5. КАРТА */}
              <div>
                <button
                  type="button"
                  disabled={mapsList.length === 0}
                  onClick={() => setIsMapsOpen(!isMapsOpen)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-sm transition-colors group ${
                    mapsList.length === 0
                      ? 'text-zinc-600 cursor-not-allowed opacity-50'
                      : 'text-zinc-300 hover:text-white hover:bg-[#161a22]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <MapPin className="size-4 text-zinc-400 group-hover:text-zinc-200" />
                    <span>Карта</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-zinc-500">
                    <span className="font-mono text-xs">{mapsList.length}</span>
                    {isMapsOpen ? (
                      <ChevronUp className="size-3 text-zinc-400" />
                    ) : (
                      <ChevronRight className="size-3 text-zinc-600 group-hover:text-zinc-400" />
                    )}
                  </div>
                </button>

                {isMapsOpen && mapsList.length > 0 && (
                  <div className="mt-1 space-y-1 pl-1">
                    {mapsList.map((mapItem) => {
                      const isSelected = selectedItemId === mapItem.id;
                      return (
                        <button
                          key={mapItem.id}
                          type="button"
                          onClick={() => mapItem.id === 'MAP-01' ? setActivePanel('map') : setSelectedItemId(mapItem.id)}
                          className={`w-full flex items-center justify-between p-2 rounded-sm text-left transition-all ${
                            isSelected
                              ? 'bg-[#161a22] border border-[#c5a059]/40 text-white'
                              : 'text-zinc-300 hover:bg-[#141720] hover:text-white'
                          }`}
                        >
                          <span className="text-[11px] truncate">{mapItem.title}</span>
                          <ChevronRight className="size-3 text-zinc-600 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </aside>

        {/* ====================================================== */}
        {/* ЦЕНТРАЛЬНАЯ ПАНЕЛЬ: ПРОСМОТРЩИК И КОНСОЛЬ РАЗБЛОКИРОВКИ */}
        {/* ====================================================== */}
        <section className="flex flex-col gap-3 min-w-0 order-first lg:order-none">
          {/* Шапка дела */}
          <div className="bg-[#101319] border border-[#1e232d] rounded-sm p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-mono tracking-widest text-[#c5a059] uppercase font-semibold">
                {caseFile?.number || 'ДЕЛО №001'}
              </div>
              <h1 className="text-2xl font-bold uppercase tracking-wider text-white mt-0.5">
                {caseFile?.title || 'КОМНАТА 12'}
              </h1>
              <p className="text-xs text-zinc-400 mt-1 max-w-lg leading-relaxed">
                {caseFile?.summary ||
                  'Клара Вэнс обнаружена мёртвой в номере 12 гостиницы Pinecrest. Обстоятельства смерти устанавливаются.'}
              </p>
            </div>

            {/* Блок "ТЕКУЩАЯ ЗАДАЧА" */}
            <div className="xl:max-w-[42%] flex flex-col items-start xl:items-end text-left xl:text-right shrink-0">
              <div className="flex items-center gap-1.5 text-[#c5a059] text-xs font-semibold uppercase tracking-wider">
                <Crosshair className="size-3.5" />
                <span>ТЕКУЩАЯ ЗАДАЧА</span>
              </div>
              <p className="text-[11px] text-zinc-300 mt-1 leading-snug">
                {objective}
              </p>
              <button
                type="button"
                onClick={goToObjective}
                className="mt-2.5 bg-[#c5a059] hover:bg-[#d4af66] text-[#0e1015] font-semibold text-xs tracking-wider uppercase px-4 py-2 rounded-sm transition-colors flex items-center gap-1.5 shadow-sm active:scale-98"
              >
                <span>ПЕРЕЙТИ</span>
                <ArrowRight className="size-3.5" />
              </button>
            </div>
          </div>

          {/* ПАНЕЛЬ ДЕДУКЦИИ И СОПОСТАВЛЕНИЯ УЛИК ОВР (ТРИГГЕР ФИНАЛА) */}
          <div id="synthesis" className="bg-[#12151c] border border-[#1e232d] rounded-sm p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-[#c5a059]" />
                <span className="text-xs font-mono font-semibold uppercase tracking-wider text-zinc-200">
                  СИНТЕЗ УЛИК // ПОВТОРЯЮЩИЕСЯ ПРИЗНАКИ
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-mono">
              {[0, 1, 2].map((slot) => (
                <label
                  key={slot}
                  className={`p-2 rounded-xs border flex flex-col gap-1 transition-colors ${
                    deductionConfirmed
                      ? 'border-emerald-500/50 bg-emerald-950/20 text-emerald-300'
                      : 'border-[#1e232d] bg-[#0c0e12] text-zinc-500'
                  }`}
                >
                  <span className="text-[10px] uppercase tracking-wider">Признак {slot + 1}</span>
                  <select
                    value={deductionPicks[slot]}
                    disabled={deductionConfirmed || isFinaleActive}
                    onChange={(e) => {
                      const next = [...deductionPicks];
                      next[slot] = e.target.value;
                      engine.setDeductionPicks(next);
                      setDeductionMessage(null);
                    }}
                    className="w-full bg-[#0b0d11] border border-[#1e232d] text-zinc-200 text-[11px] rounded-xs px-1.5 py-1 focus:outline-none focus:border-[#c5a059] disabled:opacity-70"
                  >
                    <option value="">— выберите материал —</option>
                    {deductionCandidates.map((d) => (
                      <option
                        key={d.id}
                        value={d.id}
                        disabled={deductionPicks.some((id, i) => i !== slot && id === d.id)}
                      >
                        {d.title}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>

            {/* Состояние готовности дедукции */}
            {deductionConfirmed && !isFinaleActive ? (
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#1e232d] animate-in fade-in">
                <span className="text-[11px] font-mono text-[#c5a059] flex items-center gap-1.5">
                  <Sparkles className="size-3.5 text-[#c5a059]" />
                  <span>Три признака зафиксированы. Проверьте в терминале, встречались ли они в других делах.</span>
                </span>
                <button
                  type="button"
                  onClick={() => setActivePanel('terminal')}
                  className="w-full sm:w-auto px-4 py-2 bg-[#c5a059] hover:bg-[#d4af66] text-[#0e1015] font-mono font-bold text-xs uppercase tracking-wider rounded-xs transition-all shadow-[0_0_15px_rgba(197,160,89,0.3)] active:scale-98 flex items-center justify-center gap-2 shrink-0"
                >
                  <Sparkles className="size-3.5" />
                  <span>ОТКРЫТЬ АРХИВ</span>
                </button>
              </div>
            ) : (
              <div className="text-[10px] font-mono text-zinc-500 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>
                  {deductionMessage ??
                    'Выберите три материала дела, которые указывают на один и тот же почерк преступника.'}
                </span>
                <button
                  type="button"
                  onClick={handleCheckDeduction}
                  disabled={isFinaleActive}
                  className="px-3 py-1.5 border border-[#c5a059]/50 text-[#c5a059] hover:bg-[#c5a059]/10 uppercase tracking-wider rounded-xs transition-colors shrink-0 disabled:opacity-50"
                >
                  ПРОВЕРИТЬ СВЯЗЬ
                </button>
              </div>
            )}
          </div>

          {/* КОНСОЛЬ РАЗБЛОКИРОВКИ МАТЕРИАЛОВ (ВСТРОЕННАЯ МЕХАНИКА ВВОДА КЛЮЧЕЙ) */}
          <div className="bg-[#101319] border border-[#1e232d] rounded-sm p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-[#c5a059] uppercase tracking-wider">
              <span className="flex items-center gap-1.5 font-semibold">
                <Terminal className="size-3.5 text-[#c5a059]" />
                <span>КОНСОЛЬ РАЗБЛОКИРОВКИ МАТЕРИАЛОВ ОВР</span>
              </span>
            </div>

            <form onSubmit={handleUnlockKey} className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Lock className="absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-zinc-500" />
                <input
                  ref={unlockInputRef}
                  type="text"
                  value={keyInput}
                  onChange={(e) => {
                    setKeyInput(e.target.value);
                    if (unlockFeedback) setUnlockFeedback(null);
                  }}
                  placeholder="ВВЕДИТЕ ТЕГ"
                  className="w-full bg-[#0b0d11] border border-[#1e232d] pl-8 pr-3 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-600 rounded-sm font-mono focus:outline-none focus:border-[#c5a059] uppercase tracking-wide transition-colors"
                />
              </div>
              <button
                type="submit"
                className="bg-[#c5a059] hover:bg-[#d4af66] text-[#0e1015] font-semibold text-xs tracking-wider uppercase px-4 py-1.5 rounded-sm transition-colors shrink-0 shadow-sm flex items-center justify-center gap-1.5 active:scale-98"
              >
                <span>ПРИМЕНИТЬ / РАЗБЛОКИРОВАТЬ</span>
                <ArrowRight className="size-3.5" />
              </button>
            </form>

            {/* Сообщение обратной связи */}
            {unlockFeedback && (
              <div
                className={`p-2.5 text-xs font-mono rounded-sm border flex items-center justify-between gap-2 animate-in fade-in ${
                  unlockFeedback.type === 'success'
                    ? 'border-emerald-500/70 bg-emerald-950/40 text-emerald-300'
                    : unlockFeedback.type === 'info'
                    ? 'border-blue-500/70 bg-blue-950/40 text-blue-300'
                    : 'border-red-500/70 bg-red-950/40 text-red-300'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {unlockFeedback.type === 'success' ? (
                    <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />
                  ) : unlockFeedback.type === 'info' ? (
                    <AlertCircle className="size-4 text-blue-400 shrink-0" />
                  ) : (
                    <Lock className="size-4 text-red-400 shrink-0" />
                  )}
                  <span className="break-words">{unlockFeedback.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setUnlockFeedback(null)}
                  className="text-zinc-400 hover:text-white text-xs px-1"
                >
                  ✕
                </button>
              </div>
            )}
          </div>

          {/* ЦЕНТРАЛЬНЫЙ ПРОСМОТРЩИК УЛИК */}
          <div id="case-viewer" className="scroll-mt-16 bg-[#0b0d11] border border-[#1e232d] rounded-sm overflow-hidden flex flex-col">
            {/* Заголовок вьювера */}
            <div className="px-3.5 py-2 border-b border-[#1e232d] bg-[#12151c] flex items-center justify-between text-xs font-mono text-zinc-300">
              <div className="flex items-center gap-2">
                <span className="text-[#c5a059] font-bold">{currentItem.title}</span>
              </div>
              <span className="text-zinc-500 uppercase text-[10px] shrink-0">
                {currentItem.kind === 'photo' ? 'ФОТОСНИМОК' : currentItem.kind === 'call' ? 'БИЛЛИНГ' : currentItem.kind === 'map' ? 'КАРТА' : 'ДОКУМЕНТ'}
              </span>
            </div>

            {/* Область отображения: ФОТОГРАФИЯ, ДОКУМЕНТ или ЗВОНОК */}
            {currentItem.kind === 'photo' ? (
              <div className="relative w-full bg-black select-none overflow-hidden">
                <img
                  src={currentItem.mediaUrl || currentItem.image_asset || currentItem.content || '/images/case-001/room_overview.jpg'}
                  alt={currentItem.title}
                  className="block w-full h-auto brightness-95"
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
            ) : currentItem.kind === 'document' ? (
              <div className="p-4 sm:p-6 bg-[#0e1015] min-h-[380px] sm:min-h-[460px] flex flex-col justify-between">
                {/* Скан документа (если есть) или архивный лист */}
                <div className="space-y-4">
                  {(currentItem.mediaUrl || currentItem.image_asset) && (
                    <div className="max-h-60 overflow-hidden border border-[#1e232d] rounded-sm bg-black/40 flex items-center justify-center">
                      <img
                        src={currentItem.mediaUrl || currentItem.image_asset}
                        alt=""
                        className="max-h-60 w-auto object-contain cursor-pointer hover:scale-102 transition-transform"
                        onClick={() => setIsInspectModalOpen(true)}
                        title="Нажмите для полного осмотра"
                      />
                    </div>
                  )}

                  {/* Текстовое содержимое документа */}
                  <div className="bg-[#12151c] border border-[#1e232d] p-4 rounded-sm font-mono text-xs text-zinc-300 whitespace-pre-wrap leading-relaxed max-h-[320px] overflow-y-auto">
                    {currentItem.content || currentItem.description || 'Текст документа отсутствует в реестре.'}
                  </div>
                </div>
              </div>
            ) : currentItem.kind === 'call' ? (
              <div className="p-4 sm:p-6 bg-[#0e1015] min-h-[380px] sm:min-h-[460px] flex flex-col justify-between">
                <div className="bg-[#12151c] border border-[#1e232d] p-5 rounded-sm space-y-4">
                  <div className="flex items-center justify-between border-b border-[#1e232d] pb-3">
                    <div className="flex items-center gap-2">
                      <Phone className="size-4 text-[#c5a059]" />
                      <span className="font-mono text-sm font-semibold text-white">
                        {currentItem.title}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-emerald-400 border border-emerald-500/30 bg-emerald-950/20 px-2 py-0.5 rounded-xs">
                      ЗАПИСЬ КОММУТАТОРА
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                    <div>
                      <span className="text-zinc-500 block">Абонент:</span>
                      <span className="text-zinc-200">{currentItem.caller || 'Не определен'}</span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block">Длительность:</span>
                      <span className="text-zinc-200">{currentItem.duration || '—'}</span>
                    </div>
                  </div>

                  <div className="p-3 bg-[#0b0d11] border border-[#1e232d] rounded-sm font-mono text-xs text-zinc-300 whitespace-pre-wrap leading-relaxed">
                    {currentItem.content}
                  </div>
                </div>
              </div>
            ) : (
              /* Карта местности */
              <div className="relative w-full bg-black select-none overflow-hidden">
                {previewMap ? <CityMap compact /> : <img
                  src={inspectionImage}
                  alt=""
                  className="block w-full h-auto"
                />}
              </div>
            )}

            {/* Нижняя панель просмотрщика с кнопками Осмотреть / Сравнить */}
            <div className="border-t border-[#1e232d] bg-[#101319] px-3.5 py-2 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsInspectModalOpen(true)}
                  className="flex items-center gap-1.5 text-zinc-300 hover:text-white sm:px-2.5 py-1 rounded-sm hover:bg-[#181c24] transition-colors"
                >
                  <Search className="size-3.5 text-zinc-400" />
                  <span>Осмотреть</span>
                </button>
                <button
                  type="button"
                  disabled={!inspectionImage || !comparison || previewMap}
                  onClick={() => setIsCompareModalOpen(true)}
                  className="disabled:hidden flex items-center gap-1.5 text-zinc-400 hover:text-white sm:px-2.5 py-1 rounded-sm hover:bg-[#181c24] transition-colors"
                >
                  <Columns className="size-3.5 text-zinc-500" />
                  <span>Сравнить</span>
                </button>
              </div>

              {/* Пагинация между открытыми фото */}
              {currentItem.kind === 'photo' && unlockedPhotos.length > 0 && (
                <div className="flex items-center gap-1 text-zinc-500 font-mono text-xs">
                  <button
                    type="button"
                    disabled={currentPhotoIndex <= 0}
                    onClick={() => {
                      if (currentPhotoIndex > 0) {
                        setSelectedItemId(unlockedPhotos[currentPhotoIndex - 1].id);
                      }
                    }}
                    className="hover:text-zinc-300 disabled:opacity-40 transition-colors"
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <span>
                    {Math.max(1, currentPhotoIndex + 1)}/{unlockedPhotos.length}
                  </span>
                  <button
                    type="button"
                    disabled={currentPhotoIndex >= unlockedPhotos.length - 1}
                    onClick={() => {
                      if (currentPhotoIndex < unlockedPhotos.length - 1) {
                        setSelectedItemId(unlockedPhotos[currentPhotoIndex + 1].id);
                      }
                    }}
                    className="hover:text-zinc-300 disabled:opacity-40 transition-colors"
                  >
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Нижний блок с инфо о текущем материале */}
          <div className="bg-[#101319] border border-[#1e232d] rounded-sm p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 max-w-full">
              {currentItem.mediaUrl || currentItem.image_asset || currentItem.content?.startsWith?.('/images') ? (
                <img
                  src={currentItem.mediaUrl || currentItem.image_asset || currentItem.content}
                  alt=""
                  className="w-16 h-12 object-cover rounded-xs border border-[#1e232d] shrink-0"
                />
              ) : (
                <div className="w-16 h-12 bg-[#0b0d11] border border-[#1e232d] rounded-xs flex items-center justify-center shrink-0">
                  <FileText className="size-5 text-zinc-500" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-200 truncate">
                  {currentItem.kind === 'photo' ? 'Фото' : 'Материал'}: {currentItem.title}
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">
                  {currentItem.note || currentItem.description || 'Сделано при первичном осмотре места происшествия.'}
                </div>
                <div className="text-[11px] text-zinc-500 mt-0.5 truncate">
                  {currentItem.subNote || 'Материал зарегистрирован в деле Отдела внутренних расследований.'}
                </div>
              </div>
            </div>

            <div className="text-right sm:text-right shrink-0 font-mono text-[11px] text-zinc-400 space-y-0.5 border-t sm:border-t-0 border-[#1e232d] pt-2 sm:pt-0 w-full sm:w-auto">
              <div>{currentItem.source || 'ОВР // Белмонд'}</div>
              <div>{currentItem.date || 'Дело 99-34'}</div>
              {currentItem.author && <div>{currentItem.author}</div>}
            </div>
          </div>
        </section>

        {/* ====================================================== */}
        {/* ПРАВАЯ ПАНЕЛЬ: ПЕРСОНАЖИ, ДНЕВНИК И ЗАМЕТКИ            */}
        {/* ====================================================== */}
        <aside className="flex flex-col justify-between bg-[#101319] border border-[#1e232d] rounded-sm p-3.5 min-w-0 lg:min-h-[720px]">
          <div className="space-y-3.5">
            {/* Карточка активного профиля вверху */}
            <div className="bg-[#141820] border border-[#1e232d] p-3 rounded-sm flex items-start gap-3">
              {isCharacterUnlocked(activeCharacter) && !(activeCharacter?.avatarUrl || activeCharacter?.image_asset) ? (
                <div className="w-[60px] h-[72px] bg-[#0b0d11] border border-[#1e232d] rounded-xs flex items-center justify-center shrink-0">
                  <User className="size-6 text-zinc-500" />
                </div>
              ) : isCharacterUnlocked(activeCharacter) ? (
                <img
                  key={activeCharacter?.id}
                  src={activeCharacter?.avatarUrl || activeCharacter?.image_asset || '/images/characters/clara_vance_01.jpg'}
                  alt={activeCharacter?.name}
                  className="w-[60px] h-[72px] object-cover rounded-xs border border-[#1e232d] grayscale contrast-125 shrink-0"
                />
              ) : (
                <div className="w-[60px] h-[72px] bg-[#0b0d11] border border-[#1e232d] rounded-xs flex items-center justify-center shrink-0">
                  <Lock className="size-5 text-zinc-600" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold uppercase tracking-wider text-white truncate">
                  {isCharacterUnlocked(activeCharacter) ? activeCharacter?.name : '[ФИГУРАНТ НЕ УСТАНОВЛЕН]'}
                </div>
                <div className="text-[10px] font-mono text-[#4ade80] tracking-wider mt-0.5">
                  СТАТУС: {isCharacterUnlocked(activeCharacter) ? activeCharacter?.role.toUpperCase() : 'ЗАСЕКРЕЧЕНО'}
                </div>
                <div className="text-[11px] text-zinc-400 mt-1">
                  Возраст: {isCharacterUnlocked(activeCharacter) ? (activeCharacter?.age || '—') : '—'}
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  Профессия: {isCharacterUnlocked(activeCharacter) ? (activeCharacter?.profession || activeCharacter?.role) : '—'}
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  Адрес: {isCharacterUnlocked(activeCharacter) ? (activeCharacter?.address || '—') : '—'}
                </div>
              </div>
            </div>

            {/* Краткое описание выбранного человека */}
            <p className="text-[11px] text-zinc-400 leading-relaxed px-1">
              {isCharacterUnlocked(activeCharacter)
                ? activeCharacter?.description || 'Описание пока не добавлено.'
                : 'Личность не установлена. Изучите материалы дела, чтобы узнать, кто это.'}
            </p>

            {/* Вкладки: "Люди", "Келлер", "Дневник" */}
            <div className="flex border-b border-[#1e232d] text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('people')}
                className={`flex items-center gap-1.5 pb-2 px-2 transition-colors ${
                  activeTab === 'people'
                    ? 'border-b-2 border-[#c5a059] text-[#c5a059] font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <User className="size-3.5" />
                <span>ЛЮДИ</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('keller')}
                className={`flex items-center gap-1.5 pb-2 px-2 transition-colors ${
                  activeTab === 'keller'
                    ? 'border-b-2 border-[#c5a059] text-[#c5a059] font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Shield className="size-3.5" />
                <span>КЕЛЛЕР</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('diary')}
                className={`flex items-center gap-1.5 pb-2 px-2 transition-colors ${
                  activeTab === 'diary'
                    ? 'border-b-2 border-[#c5a059] text-[#c5a059] font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <BookOpen className="size-3.5" />
                <span>ДНЕВНИК</span>
              </button>
            </div>

            {/* Список персонажей с аватарками и ролями */}
            {activeTab === 'people' && (
              <div className="space-y-1 max-h-[380px] overflow-y-auto pr-1">
                {allPeople.map((char) => {
                  const unlocked = isCharacterUnlocked(char);
                  const isSelected = selectedCharacterId === char.id;

                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => {
                        setSelectedCharacterId(char.id);
                        if (!unlocked) {
                          setUnlockFeedback({
                            message: `Личность фигуранта не установлена. Изучите отчеты о звонках и регистрации в Pinecrest.`,
                            type: 'info',
                          });
                        }
                      }}
                      className={`w-full flex items-center justify-between p-2 rounded-sm text-left transition-all ${
                        isSelected
                          ? 'bg-[#161a22] border border-[#c5a059]/50 shadow-xs'
                          : unlocked
                          ? 'bg-transparent border border-transparent hover:bg-[#141720] hover:border-[#1e232d]'
                          : 'opacity-60 bg-transparent border border-transparent hover:bg-[#12141a]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {unlocked && !(char.avatarUrl || char.image_asset) ? (
                          <div className="size-8 bg-[#0b0d11] border border-[#1e232d] rounded-xs flex items-center justify-center shrink-0">
                            <User className="size-4 text-zinc-500" />
                          </div>
                        ) : unlocked ? (
                          <img
                            src={char.avatarUrl || char.image_asset || '/images/characters/clara_vance_01.jpg'}
                            alt=""
                            className="size-8 object-cover rounded-xs border border-[#1e232d] shrink-0"
                          />
                        ) : (
                          <div className="size-8 bg-[#0b0d11] border border-[#1e232d] rounded-xs flex items-center justify-center shrink-0">
                            <Lock className="size-3.5 text-zinc-500" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-zinc-200 truncate">
                            {unlocked ? char.name : '[ЛИЧНОСТЬ НЕ ОПОЗНАНА]'}
                          </div>
                          <div className="text-[10px] text-zinc-500 mt-0.5">
                            {unlocked ? char.role : 'Засекречено 🔒'}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="size-3.5 text-zinc-600 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}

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
                        <div className="text-[#c5a059] text-[10px]">{t.time || t.date}</div>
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
          <div className="border-t border-[#1e232d] pt-3 mt-3">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-300 mb-2">
              <div className="flex items-center gap-1.5">
                <BookText className="size-3.5 text-zinc-400" />
                <span>ЗАМЕТКИ</span>
              </div>
              <Edit3 className="size-3.5 text-zinc-500 hover:text-zinc-300 cursor-pointer" />
            </div>
            <textarea
              maxLength={12000}
              value={notesText}
              onChange={handleNotesChange}
              placeholder="Здесь можно делать заметки, фиксировать версии и вопросы..."
              className="w-full h-20 bg-[#0e1015] border border-[#1e232d] rounded-sm p-2 text-[11px] text-zinc-300 placeholder:text-zinc-600 resize-none focus:outline-none focus:border-[#c5a059]/60 leading-relaxed font-mono"
            />
          </div>
        </aside>
      </div>

      {/* ======================================================== */}
      {/* КНОПКА "ПОДСКАЗКА" С ЛАМПОЧКОЙ В ПРАВОМ НИЖНЕМ УГЛУ       */}
      {/* ======================================================== */}
      <div className="hidden lg:block fixed bottom-4 right-5 z-40">
        <button
          type="button"
          onClick={() => setIsHintModalOpen(true)}
          className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#c5a059] hover:text-[#dfb86c] bg-[#141820]/90 hover:bg-[#161a22] border border-[#c5a059]/40 px-3 py-2 rounded-sm shadow-lg transition-all backdrop-blur-xs group"
        >
          <Lightbulb className="size-4 text-[#c5a059] fill-[#c5a059]/20 group-hover:scale-110 transition-transform" />
          <span>ПОДСКАЗКА</span>
        </button>
      </div>

      {/* ======================================================== */}
      {/* МОДАЛЬНЫЕ ОКНА                                           */}
      {/* ======================================================== */}

      {/* 1. Модальное окно осмотра интерактивной точки */}
      {activeHotspotModal && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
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
                onClick={() => setActiveHotspotModal(null)}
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
        <div className="fixed inset-0 bg-black/95 z-50 flex flex-col p-4 backdrop-blur-md">
          <div className="flex items-center justify-between pb-3 border-b border-[#1e232d]">
            <div className="text-sm font-mono text-[#c5a059]">
              {currentItem.title} — РЕЖИМ МАКСИМАЛЬНОГО ОСМОТРА
            </div>
            <button
              type="button"
              onClick={() => setIsInspectModalOpen(false)}
              className="text-zinc-400 hover:text-white p-1"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center overflow-auto p-4">
            {previewMap ? <div className="w-full max-w-5xl"><CityMap /></div>
              : inspectionImage ? <img src={inspectionImage} alt={currentItem.title} className="max-h-[85vh] max-w-full object-contain" />
              : <article className="max-w-2xl self-start whitespace-pre-wrap font-mono leading-relaxed text-zinc-200">{currentItem.content}</article>}
          </div>
        </div>
      )}

      {/* 3. Модальное окно "Подсказка" */}
      {isHintModalOpen && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-xs">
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
                onClick={() => setIsHintModalOpen(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-zinc-300 leading-relaxed">
              <p>
                {objective}
              </p>
              <p>В консоли ищите по фамилии, названию места или предмету из рапорта. Попробуйте «Pinecrest».</p>
              <p>В допросе можно предъявить документ. Проверьте, появились ли после этого новые вопросы.</p>
              <p>Карта пополняется по мере расследования. Осмотр локации добавляет найденные материалы в дело.</p>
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
        <div className="fixed inset-0 bg-black/90 z-50 flex flex-col p-4 backdrop-blur-md">
          <div className="flex items-center justify-between pb-3 border-b border-[#1e232d]">
            <div className="text-sm font-mono text-[#c5a059]">
              СРАВНЕНИЕ МАТЕРИАЛОВ
            </div>
            <button
              type="button"
              onClick={() => setIsCompareModalOpen(false)}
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
        const interviews = engine.availableInterviews;
        const activeInterview =
          interviews.find((i) => i.id === activeInterviewId) ?? interviews[0] ?? null;
        const mapLocations = engine.availableLocations;
        const openDocuments = (caseFile.documents ?? []).filter((d) => isDocUnlocked(d.id));
        const titles = { interviews: 'ДОПРОСЫ', map: 'КАРТА БЕЛМОНДА', terminal: 'СЛУЖЕБНЫЙ ТЕРМИНАЛ' } as const;

        return (
          <div
            className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
            onClick={() => setActivePanel(null)}
          >
            <div
              className="w-full min-w-0 max-w-4xl max-h-[88vh] overflow-y-auto bg-[#101319] border border-[#1e232d] rounded-sm"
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

              <div className="p-4">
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
              [ СИСТЕМА ОВР // ДЕЛО № 99-34 // ВЕРОЯТНАЯ СЕРИЯ ]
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
