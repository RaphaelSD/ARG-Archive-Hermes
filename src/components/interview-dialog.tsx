'use client';

import { useEscape } from './use-escape';
import { useEffect, useRef, useState } from 'react';
import { FileSearch, Check } from 'lucide-react';
import { Window } from './inspection';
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
    clueId: string,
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
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(availableQuestions[0]?.id ?? null);
  const byPhone = interview.id === 'I01';
  const speaker = interview.title.replace(/^[^:]+: /, '');
  const transcript = useRef<HTMLDivElement>(null);
  const answers = (q: InterviewQuestion): DialogueTurn[] => [
    { id: 'q-' + q.id, type: 'question', speaker: 'Следователь Келлер', text: q.text },
    { id: 'a-' + q.id, type: 'answer', speaker, text: q.answer },
  ];
  // Rebuild the transcript from saved question ids, without storing a second copy of the text.
  const [dialogueHistory, setDialogueHistory] = useState<DialogueTurn[]>(() =>
    askedQuestionIds.flatMap((id) => {
      const q = interview.questions.find((item) => item.id === id);
      return q ? answers(q) : [];
    }),
  );
  const showLatest = useRef(false);
  useEffect(() => {
    const box = transcript.current;
    if (!box) return;
    box.scrollTop = box.scrollHeight;
    if (showLatest.current && window.innerWidth < 900) {
      box.scrollIntoView({ block: 'center' });
    }
    showLatest.current = false;
  }, [dialogueHistory]);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  useEscape(isPickerOpen, () => setIsPickerOpen(false), 'nested');
  const [selectedClueId, setSelectedClueId] = useState<string | null>(null);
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
    setDialogueHistory((prev) => [
      ...prev.filter((turn) => turn.id !== 'q-' + q.id && turn.id !== 'a-' + q.id),
      ...answers(q),
    ]);
  };

  const handleConfirmPresentClue = () => {
    if (!activeQuestionId || !selectedClueId) return;

    const clue = allUnlockedDocuments.find((d) => d.id === selectedClueId);
    const result = onPresentClue(interview.id, activeQuestionId, selectedClueId);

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

    setIsPickerOpen(false);
    setSelectedClueId(null);
  };

  return (
    <div className="interview">
      <div className="witness">
        {interview.avatarUrl && <img src={interview.avatarUrl} alt="" />}
        <div className="stripe">
          <p className="eyebrow">{byPhone ? 'На связи' : 'Протокол опроса'}</p>
          <h2>{speaker.replace(' (портье)', '')}</h2>
          {interview.role}
        </div>
      </div>
      <div className="dialogue">
        <div ref={transcript} aria-label="Стенограмма" role="log" tabIndex={0}>
          <p>{interview.introduction}</p>
          {dialogueHistory.map((turn) => (
            <div key={turn.id} data-turn={turn.type}>
              <small>{turn.speaker}</small>
              <p>{turn.text}</p>
            </div>
          ))}
        </div>
        <h3>Выберите вопрос</h3>
        {availableQuestions.map((q, i) => (
          <button
            key={q.id}
            className="question"
            aria-pressed={activeQuestionId === q.id}
            onClick={() => handleAsk(q)}
          >
            <span>0{i + 1}</span>
            {q.text}
            {askedQuestionIds.includes(q.id) && <Check size={17} />}
          </button>
        ))}
        <button className="outline-btn" disabled={!activeQuestionId} onClick={() => setIsPickerOpen(true)}>
          <FileSearch size={18} />
          {byPhone ? 'Обсудить материал' : 'Предъявить улику свидетелю'}
        </button>
        {presentationFeedback?.unlockedEvidenceId && onOpenEvidence && (
          <button
            className="text-link"
            onClick={() => onOpenEvidence(presentationFeedback.unlockedEvidenceId!)}
          >
            Открыть: {evidenceTitle(presentationFeedback.unlockedEvidenceId)}
          </button>
        )}
      </div>
      {isPickerOpen && (
        <Window title={byPhone ? 'Выберите материал' : 'Выберите улику'} close={() => setIsPickerOpen(false)}>
          <div className="picker">
            {allUnlockedDocuments.map((doc) => (
              <button
                key={doc.id}
                className="case-row"
                onClick={() => setSelectedClueId(doc.id)}
                aria-pressed={selectedClueId === doc.id}
              >
                {doc.title}
                {selectedClueId === doc.id && <Check size={18} />}
              </button>
            ))}
          </div>
          <button className="primary" disabled={!selectedClueId} onClick={handleConfirmPresentClue}>
            {byPhone ? 'Обсудить по телефону' : 'Предъявить свидетелю'}
          </button>
        </Window>
      )}
    </div>
  );
}
