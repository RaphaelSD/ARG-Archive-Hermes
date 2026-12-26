import caseLocations from '../../content/cases/case-001/locations.json';
import type { UnlockCondition, LocationScene } from '@/lib/engine/types';

export type CaseLocation = {
  id: string;
  name: string;
  x: number;
  y: number;
  current?: boolean;
  explored: boolean;
  description: string;
  address?: string;
  relatedEvidenceIds?: string[];
  relatedPeople?: string[];
  unlockCondition?: UnlockCondition;
  scene?: LocationScene;
};

export type Location = CaseLocation;

// Public map: keep the same geography, omit the investigative findings.
export const locations: CaseLocation[] = caseLocations.map(({ id, title, coordinates, description }) => ({
  id, name: title, ...coordinates, description, explored: true,
}));
