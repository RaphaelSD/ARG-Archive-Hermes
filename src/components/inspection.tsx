'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import type { CaseMaterial, HotspotItem } from './CaseInvestigationLayout';

export function Window({
  title,
  close,
  children,
  large = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  large?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={'window' + (large ? ' wide' : '')}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="window-body">
        <header>
          <h2 className="stripe">{title}</h2>
          <button className="bare" onClick={close} aria-label={'Закрыть · ' + title}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export const imageOf = (m: CaseMaterial) =>
  m.mediaUrl || m.image_asset || (m.content?.startsWith('/images/') ? m.content : undefined);

export function Photograph({
  item,
  onSpot,
  enlarge,
  seen,
}: {
  item: CaseMaterial;
  onSpot?: (item: HotspotItem) => void;
  enlarge?: () => void;
  seen: string[];
}) {
  return (
    <div className="photo">
      <img
        src={imageOf(item)}
        alt={item.title}
        onLoad={(e) => {
          const img = e.currentTarget;
          img.parentElement?.style.setProperty('--ratio', String(img.naturalWidth / img.naturalHeight));
        }}
        onClick={enlarge}
        className={enlarge ? 'cursor-zoom-in' : ''}
      />
      {onSpot &&
        item.hotspots?.map((spot) => (
          <button
            key={spot.id}
            title={'Осмотреть: ' + spot.name}
            aria-label={'Осмотреть: ' + spot.name}
            className="spot"
            data-seen={seen.includes(spot.id)}
            style={{ left: spot.x + '%', top: spot.y + '%' }}
            onClick={() => onSpot(spot)}
          >
            <i />
            <span>{spot.name}</span>
          </button>
        ))}
    </div>
  );
}

export function Zoom({ item, children }: { item: CaseMaterial; children?: ReactNode }) {
  const [zoom, setZoom] = useState(100);
  const viewport = useRef<HTMLDivElement>(null);
  const previousZoom = useRef(100);
  useLayoutEffect(() => {
    const area = viewport.current!;
    const factor = zoom / previousZoom.current;
    previousZoom.current = zoom;
    // Keep the inspected detail in the middle, including after panning.
    const recenter = (offset: number, size: number, extent: number) => {
      const previousSize = extent / factor;
      if (previousSize <= size + 1) return (extent - size) / 2;
      return (offset + size / 2) * factor - size / 2;
    };
    area.scrollLeft = recenter(area.scrollLeft, area.clientWidth, area.scrollWidth);
    area.scrollTop = recenter(area.scrollTop, area.clientHeight, area.scrollHeight);
  }, [zoom]);
  return (
    <div className="zoom">
      <div
        ref={viewport}
        className="zoom-viewport"
        tabIndex={0}
        style={{ '--scale': zoom / 100 } as CSSProperties}
        aria-label={'Область просмотра · ' + item.title}
      >
        {children || <Photograph item={item} seen={[]} />}
      </div>
      <div className="zoom-bar">
        <span>
          {item.id}　{item.title.replace(/^.*?: /, '')}
        </span>
        <button disabled={zoom === 100} aria-label="Уменьшить" onClick={() => setZoom(zoom - 50)}>
          <Minus size={18} />
        </button>
        <button title="Сбросить масштаб" onClick={() => setZoom(100)}>
          {zoom}%
        </button>
        <button disabled={zoom === 300} aria-label="Увеличить" onClick={() => setZoom(zoom + 50)}>
          <Plus size={18} />
        </button>
      </div>
    </div>
  );
}

export function Comparison({
  photos,
  current,
  close,
}: {
  photos: CaseMaterial[];
  current: CaseMaterial;
  close: () => void;
}) {
  const [pair, setPair] = useState([current, photos.find((p) => p.id !== current.id)!]);
  return (
    <Window title="Сравнение материалов" large close={close}>
      <div className="compare-pair">
        {pair.map((item, index) => (
          <div key={index}>
            <select
              aria-label={'Снимок ' + (index + 1)}
              value={item.id}
              onChange={(e) => {
                const next = photos.find((p) => p.id === e.target.value)!;
                if (next.id === pair[1 - index].id) setPair([...pair].reverse());
                else setPair(pair.map((p, i) => (i === index ? next : p)));
              }}
            >
              {photos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} · {p.title.replace(/^.*?: /, '')}
                </option>
              ))}
            </select>
            <Zoom key={item.id} item={item} />
          </div>
        ))}
      </div>
    </Window>
  );
}
