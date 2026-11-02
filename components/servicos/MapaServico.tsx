'use client';

import { useEffect, useRef } from 'react';
import { AttributionControl, GeolocateControl, Map as MLMap, Marker, NavigationControl, Popup, setWorkerUrl, type GeoJSONSource, type MapLayerMouseEvent } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { AREAS, CATEGORIAS, type AreaId } from '@/lib/areas';
import { CITY } from '@/lib/cities';
import { FLAG_REASONS } from '@/lib/flags';
import { coletarDoNavegador } from '@/lib/device';
import { CARIRI_BOUNDS, MAP_LOCALE, estiloMapa } from '@/lib/map';
import { useTema } from '../useTema';
import BuscaMapa, { type Lugar } from '../BuscaMapa';
import { abrirFotos, dataBr, esc, fichaServico, tambemTexto, votosTexto } from './ficha';
import type { Relato } from './useRelatos';

setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');

export type Foco = { id: string; vez: number };
export type PontoUnidade = { id: string; nome: string; lng: number; lat: number; n: number };
const VAZIO = { type: 'FeatureCollection' as const, features: [] };

const paraGeo = (relatos: Relato[]) => ({
  type: 'FeatureCollection' as const,
  features: relatos.map(({ lng, lat, ...p }) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [lng, lat] },
    properties: { ...p, cor: CATEGORIAS[p.category]?.color ?? AREAS[p.area]?.cor ?? '#C9D1D9', resolvido: !!p.resolvido_em },
  })),
});

// Mapa das páginas de serviço público. Ponto na cor da categoria, anel verde quando já
// foi resolvido. Na saúde, as unidades aparecem como alvos que abrem a ficha do posto.
// A variante "noite" (iluminação) faz os pontos brilharem como lâmpadas.
export default function MapaServico({
  relatos, area, foco, variante = 'padrao', unidades, aoEscolherUnidade, busca = !unidades, className = 'h-[60dvh] min-h-[380px]',
}: {
  relatos: Relato[] | null; area: AreaId; foco?: Foco | null; variante?: 'padrao' | 'noite'; busca?: boolean;
  unidades?: PontoUnidade[]; aoEscolherUnidade?: (id: string) => void; className?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapa = useRef<MLMap | null>(null);
  const pronto = useRef(false);
  const abrir = useRef<(r: Relato) => void>(() => {});
  const ultimo = useRef({ relatos, unidades, aoEscolherUnidade });
  const cor = AREAS[area].cor;
  const noite = variante === 'noite';
  // a iluminação é noite nos dois temas
  const claro = useTema() === 'light' && !noite;

  useEffect(() => {
    const reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const m = new MLMap({
      container: el.current!, style: estiloMapa(claro), center: CITY.center, zoom: 12.6, minZoom: 10, maxBounds: CARIRI_BOUNDS,
      cooperativeGestures: !mouse, locale: MAP_LOCALE, attributionControl: false,
    });
    m.addControl(new AttributionControl({ compact: true }), 'bottom-left');
    m.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');
    m.addControl(new GeolocateControl({ positionOptions: { enableHighAccuracy: true }, fitBoundsOptions: { maxZoom: 15 } }), 'bottom-right');
    m.on('styleimagemissing', (e: { id: string }) => { if (!m.hasImage(e.id)) m.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); });

    let popup: Popup | null = null;
    abrir.current = (r) => {
      popup?.remove();
      const p = { ...r, detalhes: JSON.stringify(r.detalhes), fotos: JSON.stringify(r.fotos) } as unknown as Record<string, string | null>;
      const html = fichaServico(p);
      const pop = new Popup({ maxWidth: '320px', offset: 12 }).setLngLat([r.lng, r.lat]).setHTML(html).addTo(m);
      popup = pop;
      pop.getElement()?.addEventListener('click', async (ev) => {
        const t = ev.target as HTMLElement;
        const raiz = pop.getElement();
        const foto = t.closest<HTMLElement>('.popup-foto');
        if (foto) abrirFotos(r.fotos, Number(foto.dataset.i) || 0);
        if (t.classList.contains('popup-sit')) {
          const bts = [...(raiz?.querySelectorAll<HTMLButtonElement>('.popup-sit') ?? [])];
          const n = raiz?.querySelector('.popup-sit-n');
          bts.forEach((b) => (b.disabled = true));
          const resp = await fetch(`/api/situacao/${encodeURIComponent(r.id)}`, {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ voto: t.dataset.voto }),
          }).catch(() => null);
          const j = await resp?.json().catch(() => null);
          if (resp?.ok && j) {
            bts.forEach((b) => b.classList.toggle('popup-sit-feito', b === t));
            if (n) n.textContent = `Obrigado. ${votosTexto(j.votos_resolvido, j.votos_aberto)}${j.resolvido_em ? ` · resolvido em ${dataBr(j.resolvido_em)}` : ''}`;
          } else if (n) n.textContent = j?.error ?? 'Não deu para registrar agora.';
          bts.forEach((b) => (b.disabled = false));
        }
        if (t.classList.contains('popup-conf')) {
          const b = t as HTMLButtonElement;
          const n = raiz?.querySelector('.popup-conf-n');
          b.disabled = true;
          const resp = await fetch(`/api/confirmacoes/${encodeURIComponent(r.id)}`, { method: 'POST' }).catch(() => null);
          const j = await resp?.json().catch(() => null);
          if (resp?.ok) { b.textContent = 'Anotado'; b.classList.add('popup-conf-feito'); if (n) n.textContent = tambemTexto(j?.n ?? r.confirmacoes + 1); }
          else { b.disabled = false; if (n) n.textContent = j?.error ?? 'Não deu para registrar agora.'; }
        }
        if (t.classList.contains('popup-flag')) {
          pop.setHTML(
            `<p class="popup-kicker" style="color:#FF5A3D">Reportar relato</p><form class="popup-form">` +
              `<select name="reason" class="popup-select" required><option value="" disabled selected>Qual o problema?</option>` +
              Object.entries(FLAG_REASONS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('') +
              `</select><textarea name="details" class="popup-textarea" maxlength="500" rows="3" placeholder="Detalhes (opcional)"></textarea>` +
              `<div class="popup-actions"><button type="submit" class="popup-btn popup-btn-primary">Enviar</button><button type="button" class="popup-btn popup-cancel">Cancelar</button></div></form>`,
          );
          pop.getElement()?.querySelector('.popup-form')?.addEventListener('submit', async (se) => {
            se.preventDefault();
            const fd = new FormData(se.target as HTMLFormElement);
            const resp = await fetch(`/api/flags/${encodeURIComponent(r.id)}`, {
              method: 'POST', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ reason: fd.get('reason'), details: fd.get('details'), device: coletarDoNavegador() }),
            }).catch(() => null);
            pop.setHTML(resp?.ok
              ? `<div role="status" tabindex="-1"><p class="popup-kicker" style="color:var(--color-ok)">Obrigado</p><p>A administração vai revisar o relato.</p></div>`
              : `<div role="status" tabindex="-1"><p class="popup-kicker" style="color:#FF5A3D">Não deu certo</p><p>Tente de novo em instantes.</p></div>`);
            (pop.getElement()?.querySelector('[role="status"]') as HTMLElement | null)?.focus?.();
          });
        }
        if (t.classList.contains('popup-cancel')) abrir.current(r);
      });
    };

    m.on('load', () => {
      m.addSource('relatos', { type: 'geojson', data: VAZIO, cluster: true, clusterRadius: 36, clusterMaxZoom: 15 });
      m.addSource('unidades', { type: 'geojson', data: VAZIO });
      m.addLayer({ id: 'u-halo', type: 'circle', source: 'unidades', paint: { 'circle-color': cor, 'circle-opacity': ['case', ['>', ['get', 'n'], 0], 0.25, 0.08], 'circle-radius': ['interpolate', ['linear'], ['get', 'n'], 0, 11, 10, 24], 'circle-blur': 0.4 } });
      m.addLayer({ id: 'u-ponto', type: 'circle', source: 'unidades', paint: { 'circle-color': claro ? '#15191D' : '#F2F4F6', 'circle-radius': 5, 'circle-stroke-color': cor, 'circle-stroke-width': 2.5 } });
      m.addLayer({ id: 'u-nome', type: 'symbol', source: 'unidades', minzoom: 14.5, layout: { 'text-field': ['get', 'nome'], 'text-size': 11, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-max-width': 12, 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': claro ? '#15191D' : '#F2F4F6', 'text-halo-color': claro ? '#FFFFFF' : '#0B0E12', 'text-halo-width': 1.4 } });
      m.addLayer({ id: 'c-halo', type: 'circle', source: 'relatos', filter: ['has', 'point_count'], paint: { 'circle-color': cor, 'circle-opacity': 0.14, 'circle-radius': ['step', ['get', 'point_count'], 20, 10, 25, 40, 31] } });
      m.addLayer({ id: 'c', type: 'circle', source: 'relatos', filter: ['has', 'point_count'], paint: { 'circle-color': claro ? '#FFFFFF' : '#1A2229', 'circle-stroke-color': cor, 'circle-stroke-width': 1.5, 'circle-radius': ['step', ['get', 'point_count'], 13, 10, 17, 40, 22] } });
      m.addLayer({ id: 'c-n', type: 'symbol', source: 'relatos', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12, 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': claro ? '#15191D' : '#F2F4F6' } });
      m.addLayer({
        id: 'brilho', type: 'circle', source: 'relatos', filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': ['get', 'cor'], 'circle-blur': noite ? 1 : 0.7,
          'circle-opacity': ['case', ['get', 'resolvido'], 0.06, noite ? 0.55 : 0.22],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, noite ? 16 : 9, 16, noite ? 34 : 16],
        },
      });
      m.addLayer({
        id: 'ponto', type: 'circle', source: 'relatos', filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': ['get', 'cor'],
          'circle-opacity': ['case', ['get', 'resolvido'], 0.45, 1],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 4, 16, 7.5],
          // resolvido: anel verde
          'circle-stroke-color': ['case', ['get', 'resolvido'], '#2F9E44', claro ? '#FFFFFF' : '#0B0E12'],
          'circle-stroke-width': ['case', ['get', 'resolvido'], 2.5, 1.5],
        },
      });
      m.addLayer({ id: 'toque', type: 'circle', source: 'relatos', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': '#000', 'circle-opacity': 0, 'circle-radius': 18 } });

      m.on('click', 'c', (e: MapLayerMouseEvent) => {
        const f = e.features?.[0];
        if (!f) return;
        const centro = (f.geometry as unknown as { coordinates: [number, number] }).coordinates;
        (m.getSource('relatos') as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id)
          .then((zoom) => m.easeTo({ center: centro, zoom, duration: reduz ? 0 : 600 }));
      });
      m.on('click', 'toque', (e: MapLayerMouseEvent) => {
        const id = e.features?.[0]?.properties.id;
        const r = ultimo.current.relatos?.find((x) => x.id === id);
        if (r) abrir.current(r);
      });
      m.on('click', 'u-ponto', (e: MapLayerMouseEvent) => {
        const id = e.features?.[0]?.properties.id;
        if (id) ultimo.current.aoEscolherUnidade?.(id);
      });
      for (const l of ['c', 'toque', 'u-ponto']) {
        m.on('mouseenter', l, () => (m.getCanvas().style.cursor = 'pointer'));
        m.on('mouseleave', l, () => (m.getCanvas().style.cursor = ''));
      }
      pronto.current = true;
      aplicar();
    });

    const aplicar = () => {
      if (!pronto.current) return;
      (m.getSource('relatos') as GeoJSONSource).setData(paraGeo(ultimo.current.relatos ?? []));
      const us = ultimo.current.unidades ?? [];
      (m.getSource('unidades') as GeoJSONSource).setData({
        type: 'FeatureCollection',
        features: us.map((u) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [u.lng, u.lat] }, properties: { id: u.id, nome: u.nome, n: u.n } })),
      });
    };
    mapa.current = m;
    (m as unknown as { aplicar: () => void }).aplicar = aplicar;
    return () => { popup?.remove(); pronto.current = false; mapa.current = null; m.remove(); };
  }, [cor, noite, claro]);

  useEffect(() => {
    ultimo.current = { relatos, unidades, aoEscolherUnidade };
    (mapa.current as unknown as { aplicar?: () => void } | null)?.aplicar?.();
  }, [relatos, unidades, aoEscolherUnidade]);

  // relato escolhido na lista: voa até ele e abre a ficha
  useEffect(() => {
    if (!foco || !mapa.current) return;
    const r = relatos?.find((x) => x.id === foco.id);
    if (!r) return;
    const m = mapa.current;
    const reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // ouvinte antes do voo: sem animação (reduzir movimento), o moveend sai na hora, dentro do flyTo
    m.once('moveend', () => abrir.current(r));
    m.flyTo({ center: [r.lng, r.lat], zoom: Math.max(m.getZoom(), 15.5), duration: reduz ? 0 : 1400 });
  }, [foco, relatos]);

  // busca de rua, bairro ou CEP (a mesma do mapa de segurança): voa até o lugar
  // e marca o lugar, senão não dá para saber qual das ruas na tela é a procurada
  const marca = useRef<Marker | null>(null);
  const irPara = (l: Lugar) => {
    const m = mapa.current;
    if (!m) return;
    marca.current?.remove();
    const el = document.createElement('div');
    el.className = 'marca-busca';
    el.title = l.rotulo;
    marca.current = new Marker({ element: el }).setLngLat([l.lng, l.lat]).addTo(m);
    m.flyTo({ center: [l.lng, l.lat], zoom: l.zoom, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1200 });
  };

  return (
    <div className={`relative overflow-hidden rounded-3xl border border-white/10 bg-surface ${noite ? 'mapa-noite' : ''} ${className}`}>
      {/* h-full, não absolute: o CSS do MapLibre põe position: relative no contêiner */}
      <div ref={el} className="h-full w-full" role="region" aria-label={`Mapa de ${AREAS[area].rotulo.toLowerCase()}`} />
      {busca && <div className="absolute left-3 top-3 z-20 max-w-[calc(100%-1.5rem)]"><BuscaMapa aoIr={irPara} /></div>}
      {relatos === null && <div className="progress progress-servico absolute inset-x-0 top-0 z-10 h-0.5" style={{ '--cor': cor } as React.CSSProperties} aria-hidden="true" />}
    </div>
  );
}
