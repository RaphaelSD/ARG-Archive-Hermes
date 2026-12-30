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
  loc_maggie_apt: ['Квартал', 'map'],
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
  const visited = (loc: CaseLocation) => exploredLocationIds?.includes(loc.id) ?? false;
  const placesToVisit = locations.filter(l => l.scene);
  const pending = placesToVisit.filter(l => !visited(l));
  const [active, setActive] = useState(start ?? pending[0]?.id ?? locations.find(l => l.current)?.id);
  const [inspecting, setInspecting] = useState(false);
  useEscape(inspecting, () => setInspecting(false), compact ? 'mapPreview' : 'nested');
  const selected = locations.find((l) => l.id === active) ?? locations[0];
  if (!selected) return <p>Пока нет доступных мест.</p>;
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
            data-pin={l.id}
            aria-label={l.name}
            aria-description={onExploreLocation ? (visited(l) ? 'Осмотрено' : 'Можно осмотреть') : undefined}
            aria-pressed={selected.id === l.id}
            style={{ left: l.x + '%', top: l.y + '%' }}
            onClick={() => setActive(l.id)}
          >
            {visited(l) ? <Check size={15} /> : <i />}
            {l.id === 'loc_maggie_apt' && onExploreLocation ? 'Квартира' : places[l.id]?.[0] || l.name}
          </button>
        ))}
        {onExploreLocation && (
          <div className="map-guide">
            <strong aria-live="polite">Осмотрено {placesToVisit.length - pending.length} из {placesToVisit.length}</strong>
            {visited(selected) && pending.length > 0 ? (
              <button className="outline-btn map-next" onClick={() => setActive(pending[0].id)}>
                К следующей метке <ArrowRight size={16} />
              </button>
            ) : (
              <span>{pending.length ? 'Выберите место и нажмите «Осмотреть место».' : 'Все доступные места осмотрены.'}</span>
            )}
          </div>
        )}
      </div>
      <section aria-live="polite">
        <img src={backdrop} alt="" />
        <div>
          <p className="eyebrow">{!onExploreLocation ? 'Белмонд' : visited(selected) ? 'Место осмотрено' : 'Можно осмотреть'}</p>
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
          {visited(selected) && selected.relatedEvidenceIds?.map(id => (
            <button className="text-link" key={id} onClick={() => onSelectEvidence?.(id)}>
              Изучить: {evidenceTitle(id)}
            </button>
          ))}
          {!onExploreLocation && <small>Выберите метку на карте, чтобы прочитать справку.</small>}
        </div>
      </section>
    </div>
  );
}
