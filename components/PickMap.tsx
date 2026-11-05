'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AttributionControl,
  Map as MLMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type MapMouseEvent,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { CARIRI_BOUNDS, MAP_LOCALE, aoFalharEstilo, estiloMapa } from '@/lib/map';
import { temaAtual } from './useTema';

// ponytail: o Turbopack não resolve a URL do module worker do MapLibre; servimos a cópia de public/maplibre (postinstall).
setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');

type Point = { lng: number; lat: number };

export default function PickMap({
  center,
  zoom = 13,
  point = null,
  active = true,
  onPick,
}: {
  center: [number, number];
  zoom?: number;
  point?: Point | null;
  active?: boolean;
  onPick: (p: Point) => void;
}) {
  const [semEstilo, setSemEstilo] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const cb = useRef(onPick);

  useEffect(() => {
    cb.current = onPick;
  }, [onPick]);

  useEffect(() => {
    const m = new MLMap({
      container: el.current!,
      style: estiloMapa(temaAtual() === 'light'),
      center,
      zoom,
      minZoom: 10,
      maxBounds: CARIRI_BOUNDS,
      cooperativeGestures: true,
      locale: MAP_LOCALE,
      attributionControl: false,
    });
    aoFalharEstilo(m, () => setSemEstilo(true));
    m.addControl(new AttributionControl({ compact: false }), 'bottom-left');
    // O rótulo vai no canvas, que é quem recebe o foco e as setas do MapLibre. No contêiner
    // havia uma parada de Tab a mais onde as setas não faziam nada.
    m.getCanvas().setAttribute('role', 'application');
    m.getCanvas().setAttribute('aria-label', 'Mapa para marcar o local aproximado. Use as setas para mover e Enter para marcar o ponto no centro.');
    m.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    m.on('click', (e: MapMouseEvent) => cb.current({ lng: e.lngLat.lng, lat: e.lngLat.lat }));
    m.getCanvas().style.cursor = 'crosshair';
    map.current = m;
    return () => {
      m.remove();
      map.current = null;
      marker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // O ponto é controlado pelo formulário (clique, localização ou CEP); o marcador só reflete e permite arrastar.
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!point) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    if (!marker.current) {
      marker.current = new Marker({ color: '#FF5A3D', draggable: true }).setLngLat(point).addTo(m);
      // o marcador cai no lugar: é a confirmação de que o ponto ficou marcado. No filho: o transform do elemento é do mapa
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) marker.current.getElement().firstElementChild?.animate([{ transform: 'translateY(-16px)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
      marker.current.on('dragend', () => {
        const ll = marker.current!.getLngLat();
        cb.current({ lng: ll.lng, lat: ll.lat });
      });
    } else {
      marker.current.setLngLat(point);
    }
  }, [point]);

  // Troca de cidade, bairro, CEP ou localização: recentra.
  useEffect(() => {
    map.current?.easeTo({ center, zoom, duration: 600 });
  }, [center, zoom]);

  // Ao voltar para a etapa do mapa, o contêiner pode ter mudado de tamanho.
  useEffect(() => {
    if (active) map.current?.resize();
  }, [active]);

  // Teclado: o mapa recebe foco e Enter marca o ponto no centro da visão.
  // Sem isto, marcar o local só era possível com mouse ou toque — e o ponto é obrigatório.
  if (semEstilo) throw new Error('estilo do mapa não carregou');
  return (
    <div className="mapa-mira relative">
      <div
        ref={el}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          const m = map.current;
          if (!m) return;
          e.preventDefault();
          const c = m.getCenter();
          cb.current({ lng: c.lng, lat: c.lat });
        }}
        className="h-72 w-full rounded-b-2xl has-[canvas:focus-visible]:outline has-[canvas:focus-visible]:outline-2 has-[canvas:focus-visible]:outline-offset-2 has-[canvas:focus-visible]:outline-accent md:h-80 baixo:h-[60dvh]"
      />
      {/* Mira: mostra onde o Enter marca o ponto. Só com o mapa em foco pelo teclado; quem toca
          na tela marca onde tocou e não precisa dela. Fica fora do contêiner que o MapLibre controla. */}
      <svg aria-hidden="true" viewBox="0 0 48 48" className="mira pointer-events-none absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2 text-accent">
        <circle cx="24" cy="24" r="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 3" />
        <path d="M24 2v10M24 36v10M2 24h10M36 24h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="24" cy="24" r="2" fill="currentColor" />
      </svg>
    </div>
  );
}
