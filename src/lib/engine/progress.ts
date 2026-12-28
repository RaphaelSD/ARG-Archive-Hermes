import type { InvestigationState } from './types';

export const EMPTY_STATE: InvestigationState = {
  viewedEvidence: [], solvedQuestions: [], completedDeductions: [], exploredLocations: [],
  discoveredHotspots: [], askedQuestions: [], presentedClues: [], notes: [],
  unlockedDocuments: [], deductionPicks: ['', '', ''],
};

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((x) => typeof x === 'string') : [];
}

// Keep old guest saves, including the keys previously managed by the layout.
export function readLocalState(key: string, guestCaseId?: string): InvestigationState {
  const read = (name: string) => {
    try { return JSON.parse(localStorage.getItem(name) ?? 'null'); } catch { return null; }
  };
  const raw = read(key) ?? {};
  const legacy = (name: string) => guestCaseId ? read(`arg_${name}_${guestCaseId}`) : null;
  const picks = strings(raw.deductionPicks ?? legacy('deduction_picks'));
  const solved = strings(raw.solvedQuestions ?? legacy('terminal_solved'));
  if (legacy('finale_active') === true && !solved.includes('case_completed')) solved.push('case_completed');
  const notes = Array.isArray(raw.notes) ? raw.notes : [];
  if (guestCaseId && !notes.some((n: any) => n?.id === 'notebook')) {
    try {
      const text = localStorage.getItem(`arg_case_notes_${guestCaseId}`);
      if (text) notes.push({ id: 'notebook', text });
    } catch {}
  }
  return {
    viewedEvidence: strings(raw.viewedEvidence),
    exploredLocations: strings(raw.exploredLocations),
    discoveredHotspots: strings(raw.discoveredHotspots),
    solvedQuestions: solved,
    completedDeductions: strings(raw.completedDeductions),
    askedQuestions: strings(raw.askedQuestions),
    presentedClues: strings(raw.presentedClues),
    unlockedDocuments: strings(raw.unlockedDocuments ?? legacy('unlocked_docs')),
    deductionPicks: picks.length === 3 ? picks : ['', '', ''],
    notes,
  };
}

// Reuse the existing progress API without changing the database schema.
export function packProgress(state: InvestigationState) {
  return {
    viewedEvidence: [
      ...state.viewedEvidence,
      ...state.exploredLocations.map(id => 'loc:' + id),
      ...state.discoveredHotspots.map(id => 'hs:' + id),
      ...(state.unlockedDocuments ?? []).map(id => 'doc:' + id),
    ],
    solvedQuestions: [
      ...state.solvedQuestions,
      ...state.completedDeductions.map(id => 'ded:' + id),
      ...state.askedQuestions.map(id => 'qst:' + id),
      ...state.presentedClues.map(id => 'prs:' + id),
      ...(state.deductionPicks ?? []).map((id, i) => id ? `pick:${i}:${id}` : '').filter(Boolean),
    ],
    notes: state.notes ?? [],
  };
}

export function unpackProgress(data: ReturnType<typeof packProgress>): InvestigationState {
  const viewed = strings(data.viewedEvidence);
  const solved = strings(data.solvedQuestions);
  const extract = (values: string[], prefix: string) =>
    values.filter(x => x.startsWith(prefix)).map(x => x.slice(prefix.length));
  return {
    viewedEvidence: viewed.filter(x => !/^(loc|hs|doc):/.test(x)),
    exploredLocations: extract(viewed, 'loc:'),
    discoveredHotspots: extract(viewed, 'hs:'),
    unlockedDocuments: extract(viewed, 'doc:'),
    solvedQuestions: solved.filter(x => !/^(ded|qst|prs|pick):/.test(x)),
    completedDeductions: extract(solved, 'ded:'),
    askedQuestions: extract(solved, 'qst:'),
    presentedClues: extract(solved, 'prs:'),
    deductionPicks: [0, 1, 2].map(i => extract(solved, `pick:${i}:`)[0] ?? ''),
    notes: Array.isArray(data.notes) ? data.notes : [],
  };
}

// Leave profile saves and unrelated localStorage keys intact.
export function clearGuestCase(caseId: string) {
  for (const name of ['case_state', 'timer_end', 'terminal_solved', 'player_notes', 'deduction_picks',
    'unlocked_docs', 'completed_deductions', 'finale_active', 'case_notes', 'report']) {
    localStorage.removeItem(`arg_${name}_${caseId}`);
  }
  if (caseId === 'case-001') {
    for (const key of ['arg_case_001_status', 'arg_case_status_001', 'arg_case_state_001_completed']) {
      localStorage.removeItem(key);
    }
  }
}
