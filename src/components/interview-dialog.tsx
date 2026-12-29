'use client';

import { useEscape } from './use-escape';
import { useEffect, useRef, useState } from 'react';
import {
  User,
  MessageSquare,
  FileSearch,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ArrowRight,
  ShieldAlert,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { evidenceTitle } from '@/lib/evidence-title';
import type { Interview, InterviewQuestion, CaseDocument } from '@/lib/archive-data';

export type DialogueTurn = {
  id: string;
  type: 'question' | 'answer' | 'presentation' | 'reaction';
  text: string;
  speaker: string;
  clueTitle?: string;
  matches?: boolean;
};

type InterviewDialogProps = {
  interview: Interview;
  availableQuestions: InterviewQuestion[];
  askedQuestionIds: string[];
  onAskQuestion: (interviewId: string, questionId: string) => void;
  onPresentClue: (
    interviewId: string,
    questionId: string,
    clueId: string
  ) => {
    matches: boolean;
    reactionText: string;
    unlocksQuestionId?: string;
    unlocksEvidenceId?: string;
  };
  allUnlockedDocuments: CaseDocument[];
  onOpenEvidence?: (evidenceId: string) => void;
};

export function InterviewDialog({
  interview,
  availableQuestions,
  askedQuestionIds,
  onAskQuestion,
  onPresentClue,
  allUnlockedDocuments,
  onOpenEvidence,
}: InterviewDialogProps) {
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  // A witness can react to evidence even before the first question.
  const clueContext = activeQuestionId ?? availableQuestions[0]?.id;
  const byPhone = interview.id === 'I01';
  const speaker = interview.title.replace(/^[^:]+: /, '');
  const transcript = useRef<HTMLDivElement>(null);
  const answers = (q: InterviewQuestion): DialogueTurn[] => [
    { id: 'q-' + q.id, type: 'question', speaker: 'Следователь Келлер', text: q.text },
    { id: 'a-' + q.id, type: 'answer', speaker, text: q.answer },
  ];
  // Rebuild the transcript from saved question ids, without storing a second copy of the text.
  const [dialogueHistory, setDialogueHistory] = useState<DialogueTurn[]>(() =>
    askedQuestionIds.flatMap(id => {
      const q = interview.questions.find(item => item.id === id);
      return q ? answers(q) : [];
    })
  );
  const guideRef = useRef<HTMLDivElement>(null);
  const showLatest = useRef(false);
  useEffect(() => {
    const box = transcript.current;
    if (!box) return;
    box.scrollTop = box.scrollHeight;
    if (showLatest.current && window.innerWidth < 1024) {
      (guideRef.current ?? box).scrollIntoView({ block: 'center' });
    }
    showLatest.current = false;
  }, [dialogueHistory]);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [selectedClueId, setSelectedClueId] = useState<string | null>(null);
  const closePicker = () => {
    setSelectedClueId(null);
    setIsPickerOpen(false);
  };
  useEscape(isPickerOpen, closePicker, 'nested');
  const [presentationFeedback, setPresentationFeedback] = useState<{
    matches: boolean;
    text: string;
    unlockedEvidenceId?: string;
  } | null>(null);

  const handleAsk = (q: InterviewQuestion) => {
    onAskQuestion(interview.id, q.id);
    setActiveQuestionId(q.id);
    setPresentationFeedback(null);

    showLatest.current = true;
    setDialogueHistory(prev => [
      ...prev.filter(turn => turn.id !== 'q-' + q.id && turn.id !== 'a-' + q.id),
      ...answers(q),
    ]);
  };

  const handleConfirmPresentClue = () => {
    if (!clueContext || !selectedClueId) return;

    const clue = allUnlockedDocuments.find((d) => d.id === selectedClueId);
    const result = onPresentClue(interview.id, clueContext, selectedClueId);

    setPresentationFeedback({
      matches: result.matches,
      text: result.reactionText,
      unlockedEvidenceId: result.unlocksEvidenceId,
    });

    showLatest.current = true;
    setDialogueHistory((prev) => [
      ...prev,
      {
        id: `pres-${Date.now()}`,
        type: 'presentation',
        speaker: 'Следователь Келлер',
        text: `${byPhone ? 'Зачитано по телефону' : 'Предъявлено'} · ${clue?.title ?? selectedClueId}`,
        clueTitle: clue?.title,
      },
      {
        id: `react-${Date.now() + 1}`,
        type: 'reaction',
        speaker,
        text: result.reactionText,
        matches: result.matches,
      },
    ]);

    closePicker();
  };

  // Recompute the next step from the saved case, including a resumed interview.
  const isPorter = interview.id === 'I04';
  const hasAnswer = availableQuestions.some(q => askedQuestionIds.includes(q.id));
  const followUp = isPorter
    ? availableQuestions.find(q => q.unlockCondition && !askedQuestionIds.includes(q.id))
    : undefined;
  const hasStatement = isPorter && allUnlockedDocuments.some(doc => doc.id === 'clue_porter_slept');
  const compare = isPorter && !followUp && !hasStatement && (hasAnswer || !!presentationFeedback);
  const otherQuestions = availableQuestions.filter(q => q !== followUp);
  const presentButton = (
    <button
      type="button"
      className="w-full flex items-center justify-center gap-2 border border-primary/60 bg-primary/10 text-primary px-3 py-2.5 text-sm hover:bg-primary hover:text-primary-foreground"
      disabled={!clueContext}
      onClick={() => setIsPickerOpen(true)}
    >
      <FileSearch className="size-4" />
      {byPhone ? 'Обсудить материал' : 'Предъявить улику свидетелю'}
    </button>
  );
  const guide = isPorter && (
    <div ref={guideRef} className="border-l-2 border-primary pl-3 space-y-2 text-sm text-zinc-100" aria-live="polite">
      {hasStatement && onOpenEvidence ? (
        <button type="button" className="border border-primary/60 px-3 py-2 text-sm text-primary" onClick={() => onOpenEvidence('clue_porter_slept')}>
          Открыть показания Рида
        </button>
      ) : followUp ? (
        <button
          key={followUp.id}
          type="button"
          className="block w-full border border-primary/60 bg-primary/10 p-2.5 text-left hover:bg-primary/20"
          onClick={() => handleAsk(followUp)}
        >
          <strong className="block text-primary">Уточнить</strong>
          {followUp.text}
        </button>
      ) : compare ? (
        <>
          <p>{presentationFeedback
            ? 'Попробуйте другой материал. Где Рид отмечал обходы?'
            : 'Чем можно проверить слова Рида? Выберите документ и покажите его портье.'}</p>
          {presentButton}
        </>
      ) : (
        <p>Начните с любого вопроса о ночной смене. Ответ появится в стенограмме.</p>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Witness Dossier Header */}
      <div className="border border-border/80 bg-card p-4 sm:p-5 text-foreground shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-[92px] w-[72px] shrink-0 items-center justify-center border border-primary/50 bg-background text-primary shadow-inner overflow-hidden">
            {interview.avatarUrl ? (
              <img src={interview.avatarUrl} alt={interview.title} className="size-full object-cover grayscale contrast-125" />
            ) : (
              <User className="size-7 text-muted-foreground" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm uppercase tracking-[0.08em] text-foreground font-semibold">
                {interview.title}
              </span>
              <span className="border border-border/70 bg-secondary px-2 py-0.5 text-[10px] font-mono uppercase text-primary">
                {interview.role}
              </span>
            </div>
            <span className="text-xs text-muted-foreground font-mono mt-0.5 block">
              ПРОТОКОЛ ОПРОСА // СЛЕДСТВЕННЫЙ ОТДЕЛ ОВР
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
          <span>Задано вопросов:</span>
          <span className="text-primary font-bold">
            {askedQuestionIds.filter((id) => interview.questions.some((q) => q.id === id)).length} /{' '}
            {interview.questions.length}
          </span>
        </div>
      </div>

      {/* Witness Introduction Statement */}
      <div className="p-4 border border-border border-l-2 border-l-primary bg-background space-y-1.5">
        <span className="text-[10px] tracking-[0.18em] text-muted-foreground font-mono block uppercase">
          {byPhone ? 'НА СВЯЗИ' : 'СВЕДЕНИЯ О СОБЕСЕДНИКЕ'}
        </span>
        <p className="text-xs sm:text-sm italic leading-relaxed text-foreground/90">
          {interview.introduction}
        </p>
      </div>

      {/* Two Column Layout: Dialogue History (left) + Question Selector & Clue Presenter (right) */}
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        {/* Left: Interrogation Dialogue Log */}
        <div className="border border-border/80 bg-background/95 p-4 sm:p-5 flex flex-col min-h-0 lg:min-h-[330px] lg:max-h-[510px] overflow-hidden shadow-inner">
          <div className="flex items-center justify-between border-b border-border/60 pb-2 mb-3">
            <span className="text-[11px] font-semibold text-primary uppercase tracking-[0.12em] flex items-center gap-1.5">
              <MessageSquare className="size-3.5" />
              {byPhone ? 'ТЕЛЕФОННЫЙ РАЗГОВОР' : 'СТЕНОГРАММА ДОПРОСА'}
            </span>
            <span className="hidden sm:inline text-[10px] font-mono text-muted-foreground">
              ОВР // АУДИОПРОТОКОЛ
            </span>
          </div>

          <div ref={transcript} aria-label="Стенограмма" role="log" className="flex-1 overflow-y-auto max-h-[36dvh] lg:max-h-none space-y-3.5 pr-2">
            {dialogueHistory.length === 0 ? (
              <div className="py-2 lg:py-12 text-center text-sm text-zinc-400">
                Выберите вопрос. К ответам можно вернуться в любой момент.
              </div>
            ) : (
              dialogueHistory.map(turn => {
                if (turn.type === 'question') {
                  return (
                    <div key={turn.id} className="flex flex-col items-end">
                      <span className="text-[10px] font-mono text-primary mb-1">
                        {turn.speaker}:
                      </span>
                      <div className="border border-primary/50 bg-primary/10 p-3 text-sm text-foreground max-w-md rounded-sm">
                        {turn.text}
                      </div>
                    </div>
                  );
                }

                if (turn.type === 'answer') {
                  return (
                    <div key={turn.id} className="flex flex-col items-start">
                      <span className="text-[10px] font-mono text-muted-foreground mb-1">
                        {turn.speaker}:
                      </span>
                      <div className="p-3 text-sm text-foreground max-w-md border border-border border-l-2 border-l-primary bg-secondary leading-relaxed">
                        {turn.text}
                      </div>
                    </div>
                  );
                }

                if (turn.type === 'presentation') {
                  return (
                    <div key={turn.id} className="my-2 flex justify-center">
                      <div className="border border-primary/60 bg-primary/10 px-3 py-1.5 text-xs font-mono text-primary flex items-center gap-2 uppercase">
                        <ShieldAlert className="size-3.5" />
                        <span>{turn.text}</span>
                      </div>
                    </div>
                  );
                }

                if (turn.type === 'reaction') {
                  return (
                    <div key={turn.id} className="flex flex-col items-start animate-in fade-in">
                      <span className="text-[10px] font-mono text-amber-500 mb-1 flex items-center gap-1">
                        <Sparkles className="size-3" />
                        {turn.speaker} (реакция на улику):
                      </span>
                      <div
                        className={cn(
                          'p-3 text-xs max-w-md border leading-relaxed',
                          turn.matches
                            ? 'border-emerald-600/70 bg-emerald-950/20 text-emerald-300 font-medium'
                            : 'border-border bg-secondary/40 text-muted-foreground italic'
                        )}
                      >
                        {turn.text}
                      </div>
                    </div>
                  );
                }

                return null;
              })
            )}
          </div>
        </div>

        {/* Right: Question Selector and Clue Presentation */}
        <div className="space-y-4">
          {guide}
          {/* Questions Box */}
          <div className="border border-border/80 bg-card p-4 space-y-3">
            <span className="text-[11px] font-semibold text-primary uppercase tracking-[0.12em] block border-b border-border/60 pb-1.5">
              ДОСТУПНЫЕ ВОПРОСЫ
            </span>

            <div className="space-y-2">
              {otherQuestions.map((q, idx) => {
                const isAsked = askedQuestionIds.includes(q.id);
                const isCurrent = activeQuestionId === q.id;

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleAsk(q)}
                    className={cn(
                      'w-full text-left p-2.5 border transition-all text-xs flex items-start gap-2',
                      isCurrent
                        ? 'border-primary bg-primary/15 font-medium text-foreground'
                        : isAsked
                        ? 'border-border/60 bg-secondary/30 text-muted-foreground hover:border-primary/50'
                        : 'border-border/80 bg-card text-foreground hover:border-primary hover:bg-secondary/40'
                    )}
                  >
                    <span className="font-mono text-[11px] text-primary/70 shrink-0 mt-0.5">
                      [{idx + 1}]
                    </span>
                    <span className="flex-1 leading-snug">{q.text}</span>
                    {isAsked && (
                      <CheckCircle2 className="size-3.5 shrink-0 text-emerald-500 mt-0.5" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Clue Presentation Trigger */}
          {!compare && <div className="border border-border/80 bg-secondary/30 p-4 space-y-3">
            <span className="text-[11px] font-semibold text-primary uppercase tracking-[0.12em] block border-b border-border/60 pb-1.5">
              {byPhone ? 'МАТЕРИАЛЫ ДЕЛА' : 'ПРОВЕРКА ПОКАЗАНИЙ'}
            </span>

            <p className="text-[11px] text-muted-foreground leading-relaxed">
              {byPhone ? 'Можно зачитать документ или описать фотографию. После ответа проверьте новые вопросы.'
                : 'Предъявите документ или фотографию. Если свидетель узнает деталь, появятся уточняющие вопросы.'}
            </p>

            {presentButton}
          </div>}

          {/* Feedback announcement if presented clue triggered unlock */}
          {presentationFeedback && (
            <div
              className={cn(
                'border p-3.5 space-y-2 text-xs font-mono animate-in fade-in',
                presentationFeedback.matches
                  ? 'border-emerald-500 bg-emerald-950/20 text-emerald-300'
                  : 'border-border bg-secondary/40 text-muted-foreground'
              )}
            >
              <div className="flex items-center gap-2 font-bold uppercase">
                {presentationFeedback.matches ? (
                  <CheckCircle2 className="size-4 text-emerald-400" />
                ) : (
                  <AlertCircle className="size-4 text-amber-400" />
                )}
                <span>
                  {presentationFeedback.matches
                    ? 'ЕСТЬ ОТВЕТ ПО МАТЕРИАЛУ'
                    : 'НОВЫХ СВЕДЕНИЙ НЕТ'}
                </span>
              </div>
              <p className="font-sans text-xs leading-relaxed">
                {presentationFeedback.text}
              </p>
              {presentationFeedback.unlockedEvidenceId && onOpenEvidence && (
                <button
                  type="button"
                  onClick={() => onOpenEvidence(presentationFeedback.unlockedEvidenceId!)}
                  className="mt-2 flex items-center gap-1.5 border border-emerald-500/80 bg-emerald-500/20 px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-emerald-500 hover:text-black transition-colors"
                >
                  <span>Открыть новый материал: {evidenceTitle(presentationFeedback.unlockedEvidenceId)}</span>
                  <ArrowRight className="size-3" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Clue Selection Modal / Drawer */}
      {isPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative flex max-h-[85vh] w-full max-w-xl flex-col border border-border/80 bg-card p-3 sm:p-5 shadow-2xl overflow-hidden space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-2">
              <div>
                <span className="text-sm uppercase tracking-wider text-foreground font-bold block">
                  {byPhone ? 'ВЫБЕРИТЕ МАТЕРИАЛ' : 'ВЫБЕРИТЕ УЛИКУ ДЛЯ ПРЕДЪЯВЛЕНИЯ'}
                </span>
                <span className="text-xs text-muted-foreground font-mono">
                  Свидетель · {speaker}
                </span>
              </div>
              <button
                type="button"
                onClick={closePicker}
                className="border border-border/60 px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
              >
                Отмена [✕]
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[380px]">
              {allUnlockedDocuments.map((doc) => {
                const isSelected = selectedClueId === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedClueId(doc.id)}
                    className={cn(
                      'w-full text-left p-3 border transition-all flex items-start justify-between gap-2',
                      isSelected
                        ? 'border-primary bg-primary/20 shadow-md'
                        : 'border-border/60 bg-secondary/30 hover:border-primary/60'
                    )}
                  >
                    <div>
                      <span className="block font-medium text-xs text-foreground">
                        {doc.title}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {doc.date ?? 'В материалах дела'}
                      </span>
                    </div>
                    <span className="border border-border/60 px-1.5 py-0.5 text-[9px] font-mono uppercase text-primary">
                      {({ photo: 'фото', document: 'документ', call: 'звонок', map: 'карта', note: 'заметка', audio: 'аудио' } as Record<string, string>)[doc.kind] ?? doc.kind}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="border-t border-border/60 pt-3 flex items-center justify-between">
              <span className="text-xs text-muted-foreground font-mono">
                {selectedClueId ? `Выбрано: ${evidenceTitle(selectedClueId)}` : 'Выберите улику из списка'}
              </span>
              <button
                type="button"
                disabled={!selectedClueId}
                onClick={handleConfirmPresentClue}
                className={cn(
                  'border px-4 py-2 text-xs uppercase tracking-wider transition-colors',
                  selectedClueId
                    ? 'border-primary bg-primary text-primary-foreground hover:bg-lamp'
                    : 'border-border/40 text-muted-foreground/40 cursor-not-allowed'
                )}
              >
                {byPhone ? 'Обсудить по телефону' : 'Предъявить свидетелю'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
