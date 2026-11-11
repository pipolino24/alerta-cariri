'use client';

import { useEffect, useRef, useState } from 'react';
import { AttributionControl, GeolocateControl, Map as MLMap, Marker, NavigationControl, Popup, setWorkerUrl, type GeoJSONSource, type MapMouseEvent } from 'maplibre-gl';
import { cuidarDaFicha, soltarFicha } from '@/lib/popup';
import 'maplibre-gl/dist/maplibre-gl.css';
import { AREAS, CATEGORIAS, type AreaId } from '@/lib/areas';
import { CITY } from '@/lib/cities';
import { FLAG_REASONS } from '@/lib/flags';
import { coletarDoNavegador } from '@/lib/device';
import { CARIRI_BOUNDS, MAP_LOCALE, aoFalharEstilo, estiloMapa } from '@/lib/map';
import { useTema } from '../useTema';
import BuscaMapa, { type Lugar } from '../BuscaMapa';
import { dataBr, esc, fichaServico, tambemTexto, votosTexto } from './ficha';
import { abrirFotos } from './fotos';
import { MUDOU, aberto, avisarMudanca, type Relato } from './useRelatos';

setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');

export type Foco = { id: string; vez: number };
const novaMarca = (l: Lugar) => {
  const el = document.createElement('div');
  el.className = 'marca-busca';
  el.title = l.rotulo;
  return new Marker({ element: el }).setLngLat([l.lng, l.lat]);
};
export type PontoUnidade = { id: string; nome: string; lng: number; lat: number; n: number };
const VAZIO = { type: 'FeatureCollection' as const, features: [] };
// trocar o conteúdo de um balão aberto recria o botão de fechar sem nome para o leitor de tela
const comHtml = (pop: Popup, html: string) => {
  pop.setHTML(html);
  pop.getElement()?.querySelector('.maplibregl-popup-close-button')?.setAttribute('aria-label', 'Fechar');
  return pop;
};

const paraGeo = (relatos: Relato[]) => ({
  type: 'FeatureCollection' as const,
  // só o que o desenho lê: a ficha sai do relato, e o texto inteiro de cada um ia para o worker a cada voto
  features: relatos.map((r) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [r.lng, r.lat] },
    properties: { id: r.id, cor: CATEGORIAS[r.category]?.color ?? AREAS[r.area]?.cor ?? '#C9D1D9' },
  })),
});

// Acima disto, os anéis de resolvido cobriam o que segue em aberto: só de perto ("Ver no mapa" chega até lá)
const ANEIS_DE_LONGE = 40;

// Mapa das páginas de serviço público. Ponto na cor da categoria, anel verde quando já
// foi resolvido. Na saúde, as unidades aparecem como alvos que abrem a ficha do posto.
// A variante "noite" (iluminação) faz os pontos brilharem como lâmpadas.
export default function MapaServico({
  relatos, area, foco, variante = 'padrao', unidades, aoEscolherUnidade, focoUnidade, busca = !unidades, className = 'h-[60dvh] min-h-[380px] baixo:min-h-[240px]',
}: {
  relatos: Relato[] | null; area: AreaId; foco?: Foco | null; variante?: 'padrao' | 'noite'; busca?: boolean;
  unidades?: PontoUnidade[]; aoEscolherUnidade?: (id: string) => void; focoUnidade?: string; className?: string;
}) {
  const [semEstilo, setSemEstilo] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const mapa = useRef<MLMap | null>(null);
  const pronto = useRef(false);
  const abrir = useRef<(r: Relato) => void>(() => {});
  // relato pedido ("ver no mapa") que ainda não abriu: o mapa pode estar carregando ou ser recriado logo
  // depois de montar (o tema lido do cookie troca o estilo); quem ficar pronto voa até ele e abre a ficha
  const pendente = useRef<Relato | null>(null);
  const origem = useRef<Element | null>(null); // quem pediu a ficha: o foco volta para lá ao fechar
  const voarAte = (m: MLMap, r: Relato) => {
    const reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // ouvinte antes do voo: sem animação (reduzir movimento), o moveend sai na hora, dentro do flyTo
    origem.current = document.activeElement;
    m.once('moveend', () => { pendente.current = null; abrir.current(r); });
    m.flyTo({ center: [r.lng, r.lat], zoom: Math.max(m.getZoom(), 15.5), duration: reduz ? 0 : 1400 });
  };
  const ultimo = useRef({ relatos, unidades, aoEscolherUnidade });
  const cor = AREAS[area].cor;
  const noite = variante === 'noite';
  // a iluminação é noite nos dois temas
  const claro = useTema() === 'light' && !noite;

  // o mapa é recriado ao trocar o tema: guarda onde a pessoa estava e o lugar buscado
  const vista = useRef<{ center: [number, number]; zoom: number } | null>(null);
  const marca = useRef<Marker | null>(null);
  const lugar = useRef<Lugar | null>(null);
  useEffect(() => {
    const reduz = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const m = new MLMap({
      container: el.current!, style: estiloMapa(claro), center: vista.current?.center ?? CITY.center, zoom: vista.current?.zoom ?? 12.6, minZoom: 10, maxBounds: CARIRI_BOUNDS,
      cooperativeGestures: !mouse, locale: MAP_LOCALE, attributionControl: false,
    });
    aoFalharEstilo(m, () => setSemEstilo(true));
    m.on('moveend', () => { const c = m.getCenter(); vista.current = { center: [c.lng, c.lat], zoom: m.getZoom() }; });
    if (lugar.current) marca.current = novaMarca(lugar.current).addTo(m);
    m.addControl(new AttributionControl({ compact: true }), 'bottom-left');
    m.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');
    m.addControl(new GeolocateControl({ positionOptions: { enableHighAccuracy: true }, fitBoundsOptions: { maxZoom: 15 } }), 'bottom-right');
    m.on('styleimagemissing', (e: { id: string }) => { if (!m.hasImage(e.id)) m.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) }); });

    let popup: Popup | null = null;
    abrir.current = (r) => {
      popup?.remove();
      const p = { ...r, detalhes: JSON.stringify(r.detalhes), fotos: JSON.stringify(r.fotos) } as unknown as Record<string, string | null>;
      const html = fichaServico(p);
      const pop = new Popup({ maxWidth: '320px', offset: 12, focusAfterOpen: false }).setLngLat([r.lng, r.lat]).setHTML(html).addTo(m);
      popup = pop;
      cuidarDaFicha(m, pop, origem.current);
      pop.getElement()?.addEventListener('click', async (ev) => {
        const t = ev.target as HTMLElement;
        const raiz = pop.getElement();
        const foto = t.closest<HTMLElement>('.popup-foto');
        if (foto) abrirFotos(r.fotos, Number(foto.dataset.i) || 0);
        if (t.classList.contains('popup-sit')) {
          // aria-disabled, não disabled: desabilitar o botão com o foco nele jogava o foco do teclado para o <body>
          if (t.getAttribute('aria-disabled') === 'true') return;
          const bts = [...(raiz?.querySelectorAll<HTMLButtonElement>('.popup-sit') ?? [])];
          const n = raiz?.querySelector('.popup-sit-n');
          bts.forEach((b) => b.setAttribute('aria-disabled', 'true'));
          const resp = await fetch(`/api/situacao/${encodeURIComponent(r.id)}`, {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ voto: t.dataset.voto }), signal: AbortSignal.timeout?.(15_000),
          }).catch(() => null);
          const j = await resp?.json().catch(() => null);
          if (resp?.ok && j) {
            avisarMudanca(r.id, { votos_resolvido: j.votos_resolvido, votos_aberto: j.votos_aberto, resolvido_em: j.resolvido_em });
            for (const x of j.tambem ?? []) avisarMudanca(x, { resolvido_em: j.resolvido_em });
            bts.forEach((b) => b.classList.toggle('popup-sit-feito', b === t));
            if (n) n.textContent = `Obrigado. ${votosTexto(j.votos_resolvido, j.votos_aberto)}${j.resolvido_em ? ` · resolvido em ${dataBr(j.resolvido_em)}` : ''}`;
            if (j.resolvido_em) raiz?.querySelectorAll('.popup-conf, .popup-conf-n').forEach((e) => e.remove());
          } else if (n) n.textContent = j?.error ?? 'Não deu para registrar agora.';
          bts.forEach((b) => b.removeAttribute('aria-disabled'));
        }
        if (t.classList.contains('popup-conf')) {
          const b = t as HTMLButtonElement;
          const n = raiz?.querySelector('.popup-conf-n');
          if (b.getAttribute('aria-disabled') === 'true') return;
          b.setAttribute('aria-disabled', 'true');
          const resp = await fetch(`/api/confirmacoes/${encodeURIComponent(r.id)}`, { method: 'POST', signal: AbortSignal.timeout?.(15_000) }).catch(() => null);
          const j = await resp?.json().catch(() => null);
          if (resp?.ok && typeof j?.n === 'number') avisarMudanca(r.id, { confirmacoes: j.n });
          if (resp?.ok) { b.textContent = 'Anotado'; b.classList.add('popup-conf-feito'); if (n) n.textContent = j?.nova === false ? 'Esta conexão já tinha confirmado.' : tambemTexto(j?.n ?? r.confirmacoes + 1); }
          else { b.removeAttribute('aria-disabled'); if (n) n.textContent = j?.error ?? 'Não deu para registrar agora.'; }
        }
        if (t.classList.contains('popup-flag')) {
          comHtml(pop, 
            `<p class="popup-kicker" style="color:var(--color-accent)">Reportar relato</p><form class="popup-form">` +
              `<select name="reason" class="popup-select" required aria-label="Motivo do reporte"><option value="" disabled selected>Qual o problema?</option>` +
              Object.entries(FLAG_REASONS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('') +
              `</select><textarea name="details" class="popup-textarea" maxlength="500" rows="3" placeholder="Detalhes (opcional)" aria-label="Detalhes do reporte (opcional)"></textarea>` +
              `<div class="popup-actions"><button type="submit" class="popup-btn popup-btn-primary">Enviar</button><button type="button" class="popup-btn popup-cancel">Cancelar</button></div></form>`,
          );
          // o conteúdo do balão foi trocado: o foco vai para o primeiro campo, não cai no <body>
          pop.getElement()?.querySelector<HTMLElement>('.popup-select')?.focus();
          pop.getElement()?.querySelector('.popup-form')?.addEventListener('submit', async (se) => {
            se.preventDefault();
            // dois toques mandavam dois reportes: o botão trava até a resposta, como no mapa da segurança
            const form = se.target as HTMLFormElement;
            const btn = form.querySelector<HTMLButtonElement>('.popup-btn-primary');
            if (btn?.getAttribute('aria-disabled') === 'true') return;
            if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = 'Enviando…'; }
            const fd = new FormData(form);
            const resp = await fetch(`/api/flags/${encodeURIComponent(r.id)}`, {
              method: 'POST', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ reason: fd.get('reason'), details: fd.get('details'), device: coletarDoNavegador() }),
              signal: AbortSignal.timeout?.(15_000),
            }).catch(() => null);
            comHtml(pop, resp?.ok
              ? `<div role="status" tabindex="-1"><p class="popup-kicker" style="color:var(--color-ok)">Obrigado</p><p>A administração vai revisar o relato.</p></div>`
              : `<div role="status" tabindex="-1"><p class="popup-kicker" style="color:var(--color-accent)">Não deu certo</p><p>Tente de novo em instantes.</p></div>`);
            (pop.getElement()?.querySelector('[role="status"]') as HTMLElement | null)?.focus?.();
          });
        }
        if (t.classList.contains('popup-cancel')) abrir.current(ultimo.current.relatos?.find((x) => x.id === r.id) ?? r);
      });
    };

    // Vários relatos no mesmo ponto (a unidade de saúde, o mesmo poste): lista para escolher
    const abrirLista = (rs: Relato[], onde: [number, number]) => {
      popup?.remove();
      const lista = [...rs].sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
      const pop = new Popup({ maxWidth: '320px', offset: 12, focusAfterOpen: false }).setLngLat(onde).setHTML(
        `<p class="popup-kicker">${lista.length} relatos neste ponto</p><ul class="popup-lista">` +
          lista.map((r, i) => `<li><button type="button" class="popup-item" data-i="${i}"><span>${esc(r.subtype)}</span><span class="popup-item-data">${esc(dataBr(r.occurred_on))}</span></button></li>`).join('') +
          '</ul>',
      ).addTo(m);
      popup = pop;
      cuidarDaFicha(m, pop, origem.current);
      pop.getElement()?.addEventListener('click', (ev) => {
        const b = (ev.target as HTMLElement).closest<HTMLElement>('.popup-item');
        if (b) abrir.current(lista[Number(b.dataset.i)]);
      });
    };

    m.on('load', () => {
      m.addSource('relatos', { type: 'geojson', data: VAZIO, cluster: true, clusterRadius: 36, clusterMaxZoom: 15 });
      // resolvido fora dos grupos: o número no mapa somava o que já acabou, e dizia 12 onde a página dizia 7 em aberto
      m.addSource('resolvidos', { type: 'geojson', data: VAZIO });
      m.addSource('unidades', { type: 'geojson', data: VAZIO });
      m.addLayer({
        id: 'r-ponto', type: 'circle', source: 'resolvidos',
        paint: { 'circle-color': ['get', 'cor'], 'circle-opacity': 0.45, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 4, 16, 7.5], 'circle-stroke-color': '#2F9E44', 'circle-stroke-width': 2.5 },
      });
      m.addLayer({ id: 'r-toque', type: 'circle', source: 'resolvidos', paint: { 'circle-color': '#000', 'circle-opacity': 0, 'circle-radius': 18 } });
      m.addLayer({ id: 'u-halo', type: 'circle', source: 'unidades', paint: { 'circle-color': cor, 'circle-opacity': ['case', ['>', ['get', 'n'], 0], 0.25, 0.08], 'circle-radius': ['interpolate', ['linear'], ['get', 'n'], 0, 11, 10, 24], 'circle-blur': 0.4 } });
      m.addLayer({ id: 'u-ponto', type: 'circle', source: 'unidades', paint: { 'circle-color': claro ? '#15191D' : '#F2F4F6', 'circle-radius': 5, 'circle-stroke-color': cor, 'circle-stroke-width': 2.5 } });
      // alvo de toque invisível da unidade, do tamanho do halo: o ponto sozinho tinha ~15 px, menos que um dedo
      m.addLayer({ id: 'u-toque', type: 'circle', source: 'unidades', paint: { 'circle-color': '#000', 'circle-opacity': 0, 'circle-radius': 18 } });
      m.addLayer({ id: 'u-nome', type: 'symbol', source: 'unidades', minzoom: 14.5, layout: { 'text-field': ['get', 'nome'], 'text-size': 11, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-max-width': 12, 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': claro ? '#15191D' : '#F2F4F6', 'text-halo-color': claro ? '#FFFFFF' : '#0B0E12', 'text-halo-width': 1.4 } });
      m.addLayer({ id: 'c-halo', type: 'circle', source: 'relatos', filter: ['has', 'point_count'], paint: { 'circle-color': cor, 'circle-opacity': 0.14, 'circle-radius': ['step', ['get', 'point_count'], 20, 10, 25, 40, 31] } });
      m.addLayer({ id: 'c', type: 'circle', source: 'relatos', filter: ['has', 'point_count'], paint: { 'circle-color': claro ? '#FFFFFF' : '#1A2229', 'circle-stroke-color': cor, 'circle-stroke-width': 1.5, 'circle-radius': ['step', ['get', 'point_count'], 13, 10, 17, 40, 22] } });
      m.addLayer({ id: 'c-n', type: 'symbol', source: 'relatos', filter: ['has', 'point_count'], layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12, 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': claro ? '#15191D' : '#F2F4F6' } });
      m.addLayer({
        id: 'brilho', type: 'circle', source: 'relatos', filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': ['get', 'cor'], 'circle-blur': noite ? 1 : 0.7,
          'circle-opacity': noite ? 0.55 : 0.22,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, noite ? 16 : 9, 16, noite ? 34 : 16],
        },
      });
      m.addLayer({
        id: 'ponto', type: 'circle', source: 'relatos', filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': ['get', 'cor'],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 4, 16, 7.5],
          'circle-stroke-color': claro ? '#FFFFFF' : '#0B0E12',
          'circle-stroke-width': 1.5,
        },
      });
      m.addLayer({ id: 'toque', type: 'circle', source: 'relatos', filter: ['!', ['has', 'point_count']], paint: { 'circle-color': '#000', 'circle-opacity': 0, 'circle-radius': 18 } });

      // Um toque, uma ação. Com ouvintes por camada, tocar no posto também abria o relato
      // (ou o grupo) que fica no mesmo ponto. Ordem: unidade, grupo, relato.
      m.on('click', (e: MapMouseEvent) => {
        const fs = m.queryRenderedFeatures(e.point, { layers: ['u-toque', 'c', 'toque', 'r-toque'] });
        const u = fs.find((f) => f.layer.id === 'u-toque');
        if (u) return void ultimo.current.aoEscolherUnidade?.(u.properties.id);
        const c = fs.find((f) => f.layer.id === 'c');
        if (c) {
          const centro = (c.geometry as unknown as { coordinates: [number, number] }).coordinates;
          (m.getSource('relatos') as GeoJSONSource).getClusterExpansionZoom(c.properties.cluster_id)
            .then((zoom) => m.easeTo({ center: centro, zoom, duration: reduz ? 0 : 600 }));
          return;
        }
        const ids = new Set(fs.filter((f) => f.layer.id === 'toque' || f.layer.id === 'r-toque').map((f) => f.properties.id));
        const rs = (ultimo.current.relatos ?? []).filter((x) => ids.has(x.id));
        if (rs.length === 1) abrir.current(rs[0]);
        else if (rs.length > 1) abrirLista(rs, [e.lngLat.lng, e.lngLat.lat]);
      });
      for (const l of ['c', 'toque', 'r-toque', 'u-toque']) {
        m.on('mouseenter', l, () => (m.getCanvas().style.cursor = 'pointer'));
        m.on('mouseleave', l, () => (m.getCanvas().style.cursor = ''));
      }
      pronto.current = true;
      aplicar();
      if (pendente.current) voarAte(m, pendente.current);
    });

    const aplicar = () => {
      if (!pronto.current) return;
      // o mapa mostra o que vale agora: falta de energia de maio sem voto não brilha ao lado de "2 pontos em
      // aberto". O que foi resolvido fica de anel verde, menos na noite (lá, brilho é lâmpada apagada, e "acesa de
      // dia" não é rua no escuro). "Ver no mapa" de um relato de fora abre do mesmo jeito: usa o relato, não o ponto
      const todos = ultimo.current.relatos ?? [];
      (m.getSource('relatos') as GeoJSONSource).setData(paraGeo(todos.filter((r) => aberto(r) && (!noite || r.subtype !== 'Lâmpada acesa de dia'))));
      const feitos = noite ? [] : todos.filter((r) => !!r.resolvido_em);
      (m.getSource('resolvidos') as GeoJSONSource).setData(paraGeo(feitos));
      const deLonge = feitos.length > ANEIS_DE_LONGE ? 14 : 0;
      m.setLayerZoomRange('r-ponto', deLonge, 24);
      m.setLayerZoomRange('r-toque', deLonge, 24);
      const us = ultimo.current.unidades ?? [];
      (m.getSource('unidades') as GeoJSONSource).setData({
        type: 'FeatureCollection',
        features: us.map((u) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [u.lng, u.lat] }, properties: { id: u.id, nome: u.nome, n: u.n } })),
      });
    };
    mapa.current = m;
    (m as unknown as { aplicar: () => void }).aplicar = aplicar;
    // Iluminação: quando alguém diz que acendeu, a luz volta naquele ponto e o ponto apagado some. No pseudoelemento:
    // o transform do marcador é do mapa. Sem animação, o ponto só some, como já fazia
    const acendeu = (e: Event) => {
      const { id, patch } = (e as CustomEvent<{ id: string; patch: Partial<Relato> }>).detail;
      const r = patch.resolvido_em ? ultimo.current.relatos?.find((x) => x.id === id) : undefined;
      if (!noite || !r || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const el = document.createElement('div');
      el.className = 'luz-volta';
      const marcador = new Marker({ element: el }).setLngLat([r.lng, r.lat]).addTo(m);
      el.addEventListener('animationend', () => marcador.remove(), { once: true });
    };
    addEventListener(MUDOU, acendeu);
    return () => { removeEventListener(MUDOU, acendeu); soltarFicha(); popup?.remove(); pronto.current = false; mapa.current = null; m.remove(); };
  }, [cor, noite, claro]);

  useEffect(() => {
    ultimo.current = { relatos, unidades, aoEscolherUnidade };
    (mapa.current as unknown as { aplicar?: () => void } | null)?.aplicar?.();
  }, [relatos, unidades, aoEscolherUnidade]);

  // relato escolhido na lista: voa até ele e abre a ficha
  const focoFeito = useRef(0);
  useEffect(() => {
    if (!foco || !mapa.current || foco.vez === focoFeito.current) return;
    const r = relatos?.find((x) => x.id === foco.id);
    if (!r) return; // a lista ainda não chegou: tenta de novo quando chegar
    focoFeito.current = foco.vez;
    pendente.current = r;
    // mapa pronto voa já; senão, o load dele (deste mapa ou do recriado) atende o pedido
    if (pronto.current) voarAte(mapa.current, r);
  }, [foco, relatos]);

  // unidade escolhida na lista: o mapa vai até ela (a ficha fica de um lado e o mapa do outro, no computador)
  useEffect(() => {
    const u = ultimo.current.unidades?.find((x) => x.id === focoUnidade), m = mapa.current;
    if (!u || !m) return;
    const voar = () => m.flyTo({ center: [u.lng, u.lat], zoom: Math.max(m.getZoom(), 14.5) });
    if (pronto.current) voar(); else m.once('load', voar);
  }, [focoUnidade]);

  // busca de rua, bairro ou CEP (a mesma do mapa de segurança): voa até o lugar
  // e marca o lugar, senão não dá para saber qual das ruas na tela é a procurada
  const irPara = (l: Lugar) => {
    const m = mapa.current;
    if (!m) return;
    marca.current?.remove();
    lugar.current = l;
    marca.current = novaMarca(l).addTo(m);
    m.flyTo({ center: [l.lng, l.lat], zoom: l.zoom, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1200 });
  };

  if (semEstilo) throw new Error('estilo do mapa não carregou');
  return (
    <>
      <div className={`relative overflow-hidden rounded-3xl border border-white/10 bg-surface ${noite ? 'mapa-noite' : ''} ${className}`}>
        {/* h-full, não absolute: o CSS do MapLibre põe position: relative no contêiner */}
        <div ref={el} className="h-full w-full" role="region" aria-label={`Mapa de ${AREAS[area].rotulo.toLowerCase()}`} />
        {busca && <div className="absolute left-3 top-3 z-20 max-w-[calc(100%-1.5rem)]"><BuscaMapa aoIr={irPara} /></div>}
      </div>
      {/* a cor do ponto e o anel de resolvido não diziam nada sem legenda */}
      {!noite && <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-ink-muted">
        {(Object.values(AREAS[area].categorias) as { label: string; color: string }[]).map((c) => (
          <li key={c.label} className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: c.color }} />{c.label}</li>
        ))}
        <li className="flex items-center gap-1.5"><span aria-hidden="true" className="size-2.5 rounded-full border-2 border-[#2F9E44]" />Anel verde: já resolvido{(relatos ?? []).filter((r) => r.resolvido_em).length > ANEIS_DE_LONGE ? ' (aproxime o mapa)' : ''}</li>
      </ul>}
    </>
  );
}
