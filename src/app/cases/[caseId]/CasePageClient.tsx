'use client';

import React from 'react';
import CaseInvestigationLayout from '@/components/CaseInvestigationLayout';
import type { CaseFile } from '@/lib/archive-data';

export function CasePageClient({
  item,
  playerEmail,
  userId,
}: {
  item: CaseFile;
  isGuest?: boolean;
  playerEmail?: string;
  userId?: number;
}) {
  return <CaseInvestigationLayout key={`${item.id}:${userId}`} userId={userId} caseFile={item} playerEmail={playerEmail} />;
}

export default CasePageClient;
