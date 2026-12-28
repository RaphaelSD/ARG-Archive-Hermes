'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type {
  CaseFile,
  CaseDocument,
  CaseNote,
  Location,
  HypothesisQuestion,
  Interview,
  DeductionRule,
  EvidenceRelation,
} from '@/lib/archive-data';
import type { InvestigationState, CaseEngineResult } from './types';
import { evaluateCaseState, calculateProgress, isConditionMet } from './evaluator';

import { clearGuestCase, EMPTY_STATE, packProgress, readLocalState, unpackProgress } from './progress';

export function useCaseEngine({ caseFile, userId }: { caseFile: CaseFile; userId?: number }) {
  const caseId = caseFile.id;
  const isGuest = userId == null;
  const scope = isGuest ? caseId : `${caseId}_user_${userId}`;
  const storageKey = `arg_case_state_${scope}`;
  const pendingKey = storageKey + '_pending';
  const [state, setState] = useState(EMPTY_STATE);
  const [isLoaded, setIsLoaded] = useState(false);
  const [syncError, setSyncError] = useState(false);
  const [newlyUnlockedTitle, setNewlyUnlockedTitle] = useState<string | null>(null);
  const prevAvailableIdsRef = useRef<Set<string>>(new Set());
  const lastSaved = useRef<InvestigationState | null>(null);
  const queue = useRef(Promise.resolve());
  const resetting = useRef(false);
  const loadedFromServer = useRef(false);

  useEffect(() => {
    let active = true;
    async function load() {
      let next = readLocalState(storageKey, isGuest ? caseId : undefined);
      let retry = false;
      if (!isGuest) {
        try {
          const res = await fetch('/api/progress?caseId=' + encodeURIComponent(caseId), { cache: 'no-store' });
          if (!res.ok) throw new Error('Progress unavailable');
          const data = await res.json();
          if (!active) return;
          if (data.isGuest || data.userId !== userId) throw new Error('Session changed');
          loadedFromServer.current = true;
          try { retry = localStorage.getItem(pendingKey) === '1'; } catch {}
          if (!retry) next = unpackProgress(data);
        } catch {
          if (active) setSyncError(true);
        }
      }
      if (!active) return;
      lastSaved.current = retry ? null : next;
      setState(next);
      setIsLoaded(true);
    }
    load();
    return () => { active = false; };
  }, [caseId, isGuest, storageKey, pendingKey, userId]);

  // Serialise writes so an older response cannot undo a later discovery or reset.
  const send = useCallback(async (next: InvestigationState, reset = false) => {
    const res = await fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId, caseId, reset, progress: calculateProgress(caseFile, next), ...packProgress(next),
      }),
      keepalive: true,
    });
    if (!res.ok) throw new Error('Progress was not saved');
  }, [caseFile, caseId, userId]);

  useEffect(() => {
    if (!isLoaded || resetting.current || state === lastSaved.current) return;
    const typing = lastSaved.current && state.notes !== lastSaved.current.notes;
    lastSaved.current = state;
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
      if (!isGuest && loadedFromServer.current) localStorage.setItem(pendingKey, '1');
    } catch {
      if (isGuest) setSyncError(true);
    }
    if (isGuest || !loadedFromServer.current) return;
    // Save locally immediately, coalesce rapid edits to the notebook on the server.
    const enqueue = () => {
      queue.current = queue.current.then(async () => {
        if (state !== lastSaved.current || resetting.current) return;
        await send(state);
        if (state === lastSaved.current) {
          try { localStorage.removeItem(pendingKey); } catch {}
          setSyncError(false);
        }
      }).catch(() => setSyncError(true));
    };
    if (!typing) { enqueue(); return; }
    const timer = window.setTimeout(enqueue, 450);
    return () => window.clearTimeout(timer);
  }, [state, isLoaded, storageKey, pendingKey, isGuest, send]);

  const resetProgress = async () => {
    if (resetting.current) return false;
    resetting.current = true;
    try {
      await queue.current;
      if (!isGuest) await send(EMPTY_STATE, true);
      if (isGuest) clearGuestCase(caseId);
      else {
        localStorage.removeItem(storageKey);
        localStorage.removeItem(pendingKey);
        localStorage.removeItem('arg_timer_end_' + scope);
        localStorage.removeItem('arg_report_' + scope);
      }
      return true;
    } catch {
      resetting.current = false;
      setSyncError(true);
      return false;
    }
  };

  const unlockDocuments = (ids: string[]) => setState(prev => ({
    ...prev, unlockedDocuments: Array.from(new Set([...(prev.unlockedDocuments ?? []), ...ids])),
  }));
  const setDeductionPicks = (deductionPicks: string[]) => setState(prev => ({ ...prev, deductionPicks }));

  // 3. Вычисление доступных материалов через чистый evaluator
  const engineResult: CaseEngineResult = useMemo(() => {
    return evaluateCaseState(caseFile, state);
  }, [caseFile, state]);

  // 4. Отслеживание новых разблокировок для уведомления
  useEffect(() => {
    if (!isLoaded) {
      prevAvailableIdsRef.current = new Set(engineResult.availableEvidenceIds);
      return;
    }

    const prev = prevAvailableIdsRef.current;
    const current = engineResult.availableEvidenceIds;

    for (const id of current) {
      if (!prev.has(id)) {
        const newlyDoc = caseFile.documents.find((d) => d.id === id);
        if (newlyDoc) {
          setNewlyUnlockedTitle(newlyDoc.title);
          const timer = setTimeout(() => setNewlyUnlockedTitle(null), 5000);
          prevAvailableIdsRef.current = new Set(current);
          return () => clearTimeout(timer);
        }
      }
    }

    prevAvailableIdsRef.current = new Set(current);
  }, [caseFile.documents, engineResult.availableEvidenceIds, isLoaded]);

  // 5. Игровые действия (Actions)

  // Изучение улики
  const markEvidenceViewed = useCallback(
    (evidenceId: string) => {
      setState((prev) => {
        if ((prev.viewedEvidence ?? []).includes(evidenceId)) {
          return prev;
        }
        const nextState: InvestigationState = {
          ...prev,
          viewedEvidence: [...(prev.viewedEvidence ?? []), evidenceId],
        };
        return nextState;
      });
    },
    []
  );

  // Решение гипотезы в терминале
  const solveQuestion = useCallback(
    (questionId: string) => {
      setState((prev) => {
        if ((prev.solvedQuestions ?? []).includes(questionId)) {
          return prev;
        }
        const nextState: InvestigationState = {
          ...prev,
          solvedQuestions: [...(prev.solvedQuestions ?? []), questionId],
        };
        return nextState;
      });
    },
    []
  );

  // Обнаружение активной зоны на фотографии (Hotspot)
  const discoverHotspot = useCallback(
    (evidenceId: string, hotspotId: string) => {
      setState((prev) => {
        if ((prev.discoveredHotspots ?? []).includes(hotspotId)) {
          return prev;
        }

        const doc = caseFile.documents.find((d) => d.id === evidenceId);
        const hotspot = doc?.hotspots?.find((h) => h.id === hotspotId);

        let nextViewed = prev.viewedEvidence ?? [];
        if (hotspot?.resultEvidenceId && !nextViewed.includes(hotspot.resultEvidenceId)) {
          nextViewed = [...nextViewed, hotspot.resultEvidenceId];
        }

        const nextHotspots = [...(prev.discoveredHotspots ?? []), hotspotId];

        const nextState: InvestigationState = {
          ...prev,
          discoveredHotspots: nextHotspots,
          viewedEvidence: nextViewed,
        };
        return nextState;
      });
    },
    [caseFile.documents]
  );

  // Задать вопрос на допросе
  const askQuestion = useCallback(
    (interviewId: string, questionId: string) => {
      setState((prev) => {
        if ((prev.askedQuestions ?? []).includes(questionId)) {
          return prev;
        }

        const interview = caseFile.interviews?.find((i) => i.id === interviewId);
        const question = interview?.questions.find((q) => q.id === questionId);

        let nextViewed = prev.viewedEvidence ?? [];
        if (question?.unlockedEvidenceId && !nextViewed.includes(question.unlockedEvidenceId)) {
          nextViewed = [...nextViewed, question.unlockedEvidenceId];
        }

        const nextState: InvestigationState = {
          ...prev,
          askedQuestions: [...(prev.askedQuestions ?? []), questionId],
          viewedEvidence: nextViewed,
        };
        return nextState;
      });
    },
    [caseFile.interviews]
  );

  // Предъявить улику свидетелю на допросе
  const presentClue = useCallback(
    (interviewId: string, questionId: string, clueId: string) => {
      const interview = caseFile.interviews?.find((i) => i.id === interviewId);
      const question = interview?.questions.find((q) => q.id === questionId);
      const reaction =
        question?.clueReactions?.find((r: any) => r.clueId === clueId) ??
        interview?.clueReactions?.find((r: any) => r.clueId === clueId);
      const clueKey = `${interviewId}:${questionId}:${clueId}`;

      let resultMatches = false;
      let reactionText =
        question?.defaultIrrelevantReaction ||
        (interviewId === 'I01' ? 'По этому описанию я ничего не могу добавить.' : 'Мне нечего добавить по этому материалу.');

      let unlocksQuestionId: string | undefined = undefined;
      let unlocksEvidenceId: string | undefined = undefined;

      if (reaction) {
        resultMatches = true;
        reactionText = reaction.reactionText || reaction.reaction || reactionText;
        unlocksQuestionId = reaction.unlocksQuestionId;
        unlocksEvidenceId = reaction.unlocksEvidenceId;
      }

      setState((prev) => {
        const nextPresented = Array.from(new Set([...(prev.presentedClues ?? []), clueKey, clueId]));
        let nextViewed = prev.viewedEvidence ?? [];
        if (unlocksEvidenceId && !nextViewed.includes(unlocksEvidenceId)) {
          nextViewed = [...nextViewed, unlocksEvidenceId];
        }

        const nextState: InvestigationState = {
          ...prev,
          presentedClues: nextPresented,
          viewedEvidence: nextViewed,
        };
        return nextState;
      });

      return {
        matches: resultMatches,
        reactionText,
        unlocksQuestionId,
        unlocksEvidenceId,
      };
    },
    [caseFile.interviews]
  );

  // Сопоставление двух улик (Дедукция)
  const completeDeduction = useCallback(
    (clueA: string, clueB: string) => {
      const rules = caseFile.deductions ?? [];
      const match = rules.find((rule) => {
        const [rA, rB] = rule.clueIds;
        return (rA === clueA && rB === clueB) || (rA === clueB && rB === clueA);
      });

      if (!match) {
        const foundRebuttal = caseFile.deductionRebuttals?.find((r) => {
          const [rA, rB] = r.clueIds;
          return (rA === clueA && rB === clueB) || (rA === clueB && rB === clueA);
        });

        return {
          success: false,
          conclusion:
            foundRebuttal?.rebuttal ??
            'Связи между этими материалами не обнаружено. Перепроверьте факты, хронологию и свидетельские показания.',
          error:
            foundRebuttal?.rebuttal ??
            'Связи между этими материалами не обнаружено. Перепроверьте факты, хронологию и свидетельские показания.',
        };
      }

      const key1 = `${clueA}+${clueB}`;
      const deductionId = match.id;

      setState((prev) => {
        const alreadyDone = (prev.completedDeductions ?? []).includes(deductionId);
        if (alreadyDone) {
          return prev;
        }

        let nextViewed = prev.viewedEvidence ?? [];
        if (match.resultEvidenceId && !nextViewed.includes(match.resultEvidenceId)) {
          nextViewed = [...nextViewed, match.resultEvidenceId];
        }

        const nextState: InvestigationState = {
          ...prev,
          completedDeductions: Array.from(
            new Set([...(prev.completedDeductions ?? []), deductionId, key1])
          ),
          viewedEvidence: nextViewed,
        };
        return nextState;
      });

      return {
        success: true,
        title: match.title,
        conclusion: match.conclusion,
        resultEvidenceId: match.resultEvidenceId,
        deduction: match,
      };
    },
    [caseFile.deductions, caseFile.deductionRebuttals]
  );

  // Исследование локации
  const exploreLocation = useCallback(
    (locationId: string) => {
      setState((prev) => {
        if ((prev.exploredLocations ?? []).includes(locationId)) {
          return prev;
        }

        const loc = caseFile.locations?.find((l) => l.id === locationId);
        let nextViewed = prev.viewedEvidence ?? [];
        if (loc?.scene?.unlockedEvidenceIds) {
          for (const evId of loc.scene.unlockedEvidenceIds) {
            if (!nextViewed.includes(evId)) {
              nextViewed = [...nextViewed, evId];
            }
          }
        }

        const nextState: InvestigationState = {
          ...prev,
          exploredLocations: [...(prev.exploredLocations ?? []), locationId],
          viewedEvidence: nextViewed,
        };
        return nextState;
      });
    },
    [caseFile.locations]
  );

  // Синхронизация заметок
  const syncNotes = useCallback(
    (notes: any[]) => {
      setState((prev) => {
        const nextState: InvestigationState = {
          ...prev,
          notes,
        };
        return nextState;
      });
    },
    []
  );

  // 6. Отфильтрованные списки сущностей
  const availableDocuments = useMemo<CaseDocument[]>(() => {
    return caseFile.documents.filter((d) => engineResult.availableEvidenceIds.has(d.id));
  }, [caseFile.documents, engineResult.availableEvidenceIds]);

  const availableNotes = useMemo<CaseNote[]>(() => {
    return caseFile.notes.map((n) => ({
      ...n,
      locked: !engineResult.availableNoteIds.has(n.id),
    }));
  }, [caseFile.notes, engineResult.availableNoteIds]);

  const availableLocations = useMemo<Location[]>(() => {
    if (!caseFile.locations) return [];
    return caseFile.locations.filter(loc => engineResult.availableLocationIds.has(loc.id));
  }, [caseFile.locations, engineResult.availableLocationIds]);

  const availableQuestions = useMemo<HypothesisQuestion[]>(() => {
    if (!caseFile.terminal?.questions) return [];
    return caseFile.terminal.questions.filter((q) =>
      engineResult.availableQuestionIds.has(q.id)
    );
  }, [caseFile.terminal?.questions, engineResult.availableQuestionIds]);

  const availableInterviews = useMemo<Interview[]>(() => {
    if (!caseFile.interviews) return [];
    return caseFile.interviews.filter((it) =>
      engineResult.availableInterviewIds.has(it.id)
    );
  }, [caseFile.interviews, engineResult.availableInterviewIds]);

  const availableDeductions = useMemo<DeductionRule[]>(() => {
    return caseFile.deductions ?? [];
  }, [caseFile.deductions]);

  const availableRelations = useMemo<EvidenceRelation[]>(() => {
    if (!caseFile.relations) return [];
    return caseFile.relations.filter((r) =>
      r.id
        ? (engineResult.availableRelationIds?.has(r.id) ?? isConditionMet(r.unlockCondition, state))
        : isConditionMet(r.unlockCondition, state)
    );
  }, [caseFile.relations, engineResult.availableRelationIds, state]);

  // Хелпер проверки, решена ли дедукция
  const isDeductionCompleted = useCallback(
    (deductionId: string) => {
      return (state.completedDeductions ?? []).includes(deductionId);
    },
    [state.completedDeductions]
  );

  // Хелпер проверки, открыт ли hotspot
  const isHotspotDiscovered = useCallback(
    (hotspotId: string) => {
      return (state.discoveredHotspots ?? []).includes(hotspotId);
    },
    [state.discoveredHotspots]
  );

  const falsifiedDeductionList = useMemo<string[]>(() => {
    return Array.from(engineResult.falsifiedDeductionIds ?? []);
  }, [engineResult.falsifiedDeductionIds]);

  const currentState = useMemo<InvestigationState>(() => {
    return {
      ...state,
      falsifiedDeductions: falsifiedDeductionList,
    };
  }, [state, falsifiedDeductionList]);

  return {
    state: currentState,
    scope,
    syncError,
    flushProgress: () => queue.current,
    resetProgress,
    unlockDocuments,
    setDeductionPicks,
    isLoaded,
    engineResult,
    progressPercentage: engineResult.progressPercentage,
    availableDocuments,
    availableNotes,
    availableLocations,
    availableQuestions,
    availableInterviews,
    availableDeductions,
    availableRelations,
    falsifiedDeductions: falsifiedDeductionList,
    isArchiveUnlocked: engineResult.isArchiveUnlocked,
    newlyUnlockedTitle,
    dismissUnlockNotification: () => setNewlyUnlockedTitle(null),
    markEvidenceViewed,
    solveQuestion,
    discoverHotspot,
    askQuestion,
    presentClue,
    completeDeduction,
    exploreLocation,
    syncNotes,
    isDeductionCompleted,
    isHotspotDiscovered,
  };
}
