'use client';

import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Search } from 'lucide-react';
import { locations as defaultLocations, type CaseLocation } from '@/lib/locations-data';
import { evidenceTitle } from '@/lib/evidence-title';
import { useEscape } from './use-escape';

const places: Record<string, [string, string]> = {
  loc_pinecrest: ['Pinecrest', 'pinecrest'],
  loc_lantern_bar: ['The Lantern', 'bar'],
  loc_bus_booth: ['Таксофон № 14', 'station'],
  loc_festival: ['Riverside', 'festival'],
  loc_clothing_store: ['Магазин', 'map'],
  loc_maggie_apt: ['Жилой квартал', 'map'],
};

export function CityMap({
  locations = defaultLocations,
  exploredLocationIds,
  compact = false,
  onSelectEvidence,
  onExploreLocation,
  start,
}: {
  locations?: CaseLocation[];
  exploredLocationIds?: string[];
  compact?: boolean;
  onSelectEvidence?: (id: string) => void;
  onExploreLocation?: (id: string) => void;
  start?: string;
}) {
  const [active, setActive] = useState(start ?? locations.find((l) => l.current)?.id);
  const [inspecting, setInspecting] = useState(false);
  useEscape(inspecting, () => setInspecting(false), compact ? 'mapPreview' : 'nested');
  const selected = locations.find((l) => l.id === active) ?? locations[0];
  if (!selected) return <p>Пока нет доступных мест.</p>;
  const visited = (loc: CaseLocation) => exploredLocationIds?.includes(loc.id) ?? false;
  const scene = selected.scene;
  const backdrop = '/scenes/' + (places[selected.id]?.[1] || 'map') + '.webp';
  if (inspecting && scene)
    return (
      <div className="field-visit" style={{ backgroundImage: 'url(' + backdrop + ')' }}>
        <div>
          <button className="bare" onClick={() => setInspecting(false)}>
            <ArrowLeft size={17} />
            Вернуться к карте
          </button>
          <div className="stripe">
            <p className="eyebrow">Осмотр места　/　Белмонд</p>
            <h2>{selected.name}</h2>
          </div>
          {scene.findings?.map((f) => (
            <p key={f}>{f}</p>
          ))}
          {scene.unlockedEvidenceIds?.map((id) => (
            <button className="primary" key={id} onClick={() => onSelectEvidence?.(id)}>
              Изучить: {evidenceTitle(id)}
              <ArrowRight size={17} />
            </button>
          ))}
        </div>
      </div>
    );
  return (
    <div className={'atlas' + (compact ? ' mini' : '')}>
      <div className="street-map">
        <div className="stripe">
          <h2>Белмонд</h2>
          <p className="eyebrow">Карта города</p>
        </div>
        {locations.map((l) => (
          <button
            key={l.id}
            className="pin"
            aria-label={l.name}
            aria-pressed={selected.id === l.id}
            style={{ left: l.x + '%', top: l.y + '%' }}
            onClick={() => setActive(l.id)}
          >
            <i />
            {places[l.id]?.[0] || l.name}
            {visited(l) && <Check size={14} />}
          </button>
        ))}
      </div>
      <section>
        <img src={backdrop} alt="" />
        <div>
          <p className="eyebrow">{visited(selected) ? 'Место осмотрено' : 'Белмонд'}</p>
          <h3 className="stripe">{selected.name}</h3>
          <p>{selected.description}</p>
          {onExploreLocation && scene && (
            <button
              className="primary"
              onClick={() => {
                if (!visited(selected)) onExploreLocation(selected.id);
                setInspecting(true);
              }}
            >
              <Search size={18} />
              {visited(selected) ? 'Протокол осмотра' : 'Осмотреть место'}
            </button>
          )}
          {visited(selected) &&
            selected.relatedEvidenceIds?.map((id) => (
              <button className="text-link" key={id} onClick={() => onSelectEvidence?.(id)}>
                {evidenceTitle(id)}
              </button>
            ))}
          {!onExploreLocation && <small>Выберите метку на карте, чтобы прочитать справку.</small>}
        </div>
      </section>
    </div>
  );
}
