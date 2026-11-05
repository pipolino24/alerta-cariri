'use client';

import { useEffect, useRef, useState } from 'react';
import CarregandoMapa from './CarregandoMapa';
import {
  AttributionControl,
  GeolocateControl,
  Map as MLMap,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type ExpressionSpecification,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { cuidarDaFicha, focarFicha } from '@/lib/popup';
import { CATEGORIES, PERIODS, ehSensivel, legalOf } from '@/lib/categories';
import { situacaoDo } from '@/lib/ajuda';
import { CITY, hojeNoCrato } from '@/lib/cities';
import { coletarDoNavegador } from '@/lib/device';
import { TARJA } from '@/lib/tarja';
import { CARIRI_BOUNDS, MAP_LOCALE, aoFalharEstilo, estiloMapa } from '@/lib/map';
import { temaAtual } from './useTema';
import { FLAG_REASONS } from '@/lib/flags';

// ponytail: o Turbopack não resolve a URL do module worker do MapLibre; servimos a cópia de public/maplibre (postinstall).
setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');

export type ReportFC = {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    geometry: { type: 'Point'; coordinates: [number, number] };
    properties: Record<string, string | null>;
  }[];
};
export type Mode = 'pontos' | 'calor';

const EMPTY: ReportFC = { type: 'FeatureCollection', features: [] };
// pontos-toque também: no calor, os alvos invisíveis ainda abriam fichas e mudavam o cursor
const POINT_LAYERS = ['clusters-halo', 'clusters', 'cluster-count', 'pontos-glow', 'pulso', 'pontos', 'pontos-toque'];
// Opacidades finais das camadas que se materializam a cada recorte novo.
type Opacidade = 'circle-opacity' | 'circle-stroke-opacity' | 'heatmap-opacity';
const SURGE: [string, Opacidade, number][] = [
  ['pontos', 'circle-opacity', 1],
  ['pontos', 'circle-stroke-opacity', 1],
  ['pontos-glow', 'circle-opacity', 0.22],
  ['clusters', 'circle-opacity', 1],
  ['clusters', 'circle-stroke-opacity', 1],
  ['clusters-halo', 'circle-opacity', 0.12],
];
const SEM_TRANSICAO = { duration: 0, delay: 0 };
const diasAtras = (n: number) => hojeNoCrato(-n);
const colorByCategory = [
  'match',
  ['get', 'category'],
  ...Object.entries(CATEGORIES).flatMap(([id, c]) => [id, c.color]),
  '#C9D1D9',
] as unknown as ExpressionSpecification;

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const confirmaTexto = (n: number) =>
  n === 0 ? 'Ninguém confirmou ainda.' : n === 1 ? '1 pessoa também viu ou soube.' : `${n} pessoas também viram ou souberam.`;
function when(p: Record<string, string | null>) {
  const d = new Date(p.occurred_on + 'T00:00:00');
  if (!p.period) return d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) + ' (mês aproximado)';
  const period = PERIODS[p.period as keyof typeof PERIODS]?.split(' (')[0] ?? '';
  return d.toLocaleDateString('pt-BR') + ' · ' + period;
}

export type Foco = { id: string; lng: number; lat: number; vez: number };
export type Caixa = [[number, number], [number, number]];
// Ir até um lugar buscado (bairro ou CEP): voa e marca o ponto com um alvo que pulsa.
export type Destino = { lng: number; lat: number; zoom: number; rotulo: string; vez: number };

// trocar o conteúdo de um balão aberto recria o botão de fechar sem nome para o leitor de tela
const comHtml = (pop: Popup, html: string) => {
  pop.setHTML(html);
  pop.getElement()?.querySelector('.maplibregl-popup-close-button')?.setAttribute('aria-label', 'Fechar');
  return pop;
};

export default function MapView({ data, mode, foco, caixa, destino }: { data: ReportFC | null; mode: Mode; foco?: Foco | null; caixa?: Caixa | null; destino?: Destino | null }) {
  const [semEstilo, setSemEstilo] = useState(false);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const popup = useRef<Popup | null>(null);
  const latest = useRef({ data, mode });
  const apply = useRef<() => void>(() => {});
  const focar = useRef<(f: Foco) => void>(() => {});
  // relato escolhido antes de o mapa terminar de carregar: atendido no fim do "load"
  const focoPendente = useRef<Foco | null>(null);
  const origem = useRef<Element | null>(null); // quem pediu a ficha: o foco volta para lá ao fechar
  // Enquadramento do bairro escolhido (null = cidade toda); guardado até o mapa carregar.
  const enquadrar = useRef<(c: Caixa | null) => void>(() => {});
  const caixaPendente = useRef<Caixa | null | undefined>(undefined);
  const caixaAnterior = useRef<Caixa | null>(null);
  const irPara = useRef<(d: Destino) => void>(() => {});
  const destinoPendente = useRef<Destino | null>(null);
  // cobertura do radar até o mapa E os dados estarem prontos; some com fade em vez de cortar seco
  const [carga, setCarga] = useState<'carregando' | 'saindo' | 'pronto'>('carregando');

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // No computador a roda do mouse dá zoom direto, sem segurar Ctrl: o mapa ocupa a tela
    // inteira e quem quiser descer tem o botão "Ver números". No celular o gesto cooperativo
    // continua: sem ele, um dedo no mapa prenderia a rolagem da página.
    const mouse = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    // o Explorer remonta o mapa quando o tema muda (key)
    const claro = temaAtual() === 'light';
    const m = new MLMap({
      container: el.current!,
      style: estiloMapa(claro),
      center: CITY.center,
      // Começa um pouco mais perto e recua até 13 na entrada, sem sair do nível 13: cruzar
      // níveis (o antigo 11,6 → 13) desmontava e remontava os agrupamentos no meio da animação.
      zoom: reduceMotion ? 13 : 13.35,
      minZoom: 10,
      maxBounds: CARIRI_BOUNDS,
      cooperativeGestures: !mouse,
      locale: MAP_LOCALE,
      attributionControl: false,
    });
    aoFalharEstilo(m, () => setSemEstilo(true));
    m.addControl(new AttributionControl({ compact: false }), 'bottom-left');
    // Só em desenvolvimento: deixa os testes de ponta a ponta clicarem num ponto.
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __mapa?: MLMap }).__mapa = m;
    m.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');
    // Recentrar como controle do próprio mapa: empilha acima do zoom e acompanha o tamanho
    // dele em qualquer tela. Solto por cima, ficava escondido atrás do zoom no celular.
    const recentrar = document.createElement('div');
    recentrar.className = 'maplibregl-ctrl maplibregl-ctrl-group';
    recentrar.innerHTML = `<button type="button" class="ctrl-recentrar" aria-label="Recentrar em ${CITY.label}" title="Recentrar em ${CITY.label}">${CITY.label}</button>`;
    recentrar.querySelector('button')!.onclick = () => m.flyTo({ center: CITY.center, zoom: 13 });
    m.addControl({ onAdd: () => recentrar, onRemove: () => recentrar.remove() }, 'bottom-right');
    // "Perto de mim": centraliza onde a pessoa está. A posição fica só no navegador,
    // nada é enviado ao servidor.
    m.addControl(
      new GeolocateControl({ positionOptions: { enableHighAccuracy: true }, fitBoundsOptions: { maxZoom: 15 }, trackUserLocation: false }),
      'bottom-right',
    );

    // O estilo do OpenFreeMap referencia imagens que às vezes não vêm no sprite;
    // sem isso o console enche de aviso.
    m.on('styleimagemissing', (e: { id: string }) => {
      if (!m.hasImage(e.id)) m.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
    });

    // Entrada coreografada: a cobertura só sai quando o mapa carregou E os dados chegaram,
    // e aí tudo acontece de uma vez (cobertura some, pontos surgem atrás
    // dela, câmera assenta). Prazo de 8 s: servidor de blocos fora do ar não prende a tela.
    let carregou = false;
    let revelado = false;
    let revelarCamadas = () => {};
    const tirarCobertura = () => {
      setCarga((c) => (c === 'carregando' ? 'saindo' : c));
      setTimeout(() => setCarga('pronto'), 600);
    };
    const revelar = () => {
      if (revelado) return;
      revelado = true;
      tirarCobertura();
      revelarCamadas();
    };
    const tentarRevelar = () => { if (carregou && latest.current.data) revelar(); };
    const prazoCobertura = setTimeout(revelar, 8000);

    m.on('load', () => {
      m.addSource('relatos', { type: 'geojson', data: EMPTY, cluster: true, clusterRadius: 40, clusterMaxZoom: 15 });
      m.addSource('relatos-calor', { type: 'geojson', data: EMPTY });

      // Intensidade do calor representa VOLUME de relatos, não gravidade.
      m.addLayer({
        id: 'calor',
        type: 'heatmap',
        source: 'relatos-calor',
        layout: { visibility: 'none' },
        paint: {
          'heatmap-weight': 1,
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 11, 0.6, 15, 1.4],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 11, 14, 15, 36],
          'heatmap-opacity': 0.85,
          'heatmap-opacity-transition': SEM_TRANSICAO,
          'heatmap-color': [
            'interpolate', ['linear'], ['heatmap-density'],
            0, 'rgba(228,175,97,0)',
            0.2, 'rgba(228,175,97,0.25)',
            0.5, 'rgba(228,175,97,0.65)',
            0.8, 'rgba(255,90,61,0.85)',
            1, 'rgba(255,217,207,1)',
          ],
        },
      });
      m.addLayer({
        id: 'clusters-halo',
        type: 'circle',
        source: 'relatos',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': '#FF5A3D',
          'circle-opacity': 0.12,
          'circle-opacity-transition': SEM_TRANSICAO,
          'circle-radius': ['step', ['get', 'point_count'], 21, 10, 26, 50, 33],
        },
      });
      m.addLayer({
        id: 'clusters',
        type: 'circle',
        source: 'relatos',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': claro ? '#FFFFFF' : '#1A2229',
          'circle-opacity-transition': SEM_TRANSICAO,
          'circle-stroke-color': '#FF5A3D',
          'circle-stroke-width': 1.5,
          'circle-stroke-opacity-transition': SEM_TRANSICAO,
          'circle-radius': ['step', ['get', 'point_count'], 14, 10, 18, 50, 24],
        },
      });
      m.addLayer({
        id: 'cluster-count',
        type: 'symbol',
        source: 'relatos',
        filter: ['has', 'point_count'],
        layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12, 'text-font': ['Noto Sans Regular'] },
        paint: { 'text-color': claro ? '#15191D' : '#F2F4F6' },
      });
      m.addLayer({
        id: 'pontos-glow',
        type: 'circle',
        source: 'relatos',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': colorByCategory,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 9, 15, 16],
          'circle-opacity': 0.22,
          'circle-opacity-transition': SEM_TRANSICAO,
          'circle-blur': 0.7,
        },
      });
      // Anel de radar nos relatos dos últimos 7 dias: o raio e a opacidade mudam a cada
      // quadro no laço "pulsar" abaixo. Casos sensíveis (sem período) não pulsam: a data
      // deles é só o mês.
      m.addLayer({
        id: 'pulso',
        type: 'circle',
        source: 'relatos',
        filter: ['boolean', false],
        paint: {
          'circle-color': 'rgba(0,0,0,0)',
          'circle-radius': 6,
          'circle-radius-transition': SEM_TRANSICAO,
          'circle-stroke-color': colorByCategory,
          'circle-stroke-width': 1.5,
          'circle-stroke-opacity': 0,
          'circle-stroke-opacity-transition': SEM_TRANSICAO,
        },
      });
      m.addLayer({
        id: 'pontos',
        type: 'circle',
        source: 'relatos',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': colorByCategory,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 4, 15, 7],
          'circle-opacity-transition': SEM_TRANSICAO,
          'circle-stroke-color': claro ? '#FFFFFF' : '#0B0E12',
          'circle-stroke-width': 1.5,
          'circle-stroke-opacity-transition': SEM_TRANSICAO,
        },
      });
      // Alvo de toque: o ponto desenhado tem 4px de raio, pequeno demais para o dedo.
      // Esta camada é invisível e existe só para receber o toque com folga.
      m.addLayer({
        id: 'pontos-toque',
        type: 'circle',
        source: 'relatos',
        filter: ['!', ['has', 'point_count']],
        paint: { 'circle-color': '#000', 'circle-opacity': 0, 'circle-radius': 18 },
      });

      m.on('click', 'clusters', (e: MapLayerMouseEvent) => {
        const f = m.queryRenderedFeatures(e.point, { layers: ['clusters'] })[0];
        if (!f) return;
        const center = (f.geometry as unknown as { coordinates: [number, number] }).coordinates;
        (m.getSource('relatos') as GeoJSONSource)
          .getClusterExpansionZoom(f.properties.cluster_id)
          .then((zoom: number) => (reduceMotion ? m.jumpTo({ center, zoom }) : m.easeTo({ center, zoom })));
      });
      // Abre a ficha de um ponto: no clique e quando a lista "Últimos relatos" pede foco.
      const abrirFicha = (f: { properties: unknown; geometry: unknown }) => {
        const p = f.properties as Record<string, string | null>;
        const cat = CATEGORIES[p.category as keyof typeof CATEGORIES];
        const legal = legalOf(p.subtype ?? '');
        popup.current?.remove();
        const id = p.id ?? '';
        // Ficha do relato: barra e rótulo na cor da categoria, dados em quadro.
        const detail =
          `<div class="popup-ficha" style="--cat:${cat?.color ?? '#C9D1D9'}">` +
          `<p class="popup-kicker">${esc(cat?.label)}</p>` +
          `<p class="popup-title">${esc(p.subtype)}</p>` +
          (legal ? `<p class="popup-legal">Pode ser: ${esc(legal)}</p>` : '') +
          `<dl class="popup-dados"><dt>Bairro</dt><dd>${esc(p.neighborhood)}</dd><dt>Quando</dt><dd>${esc(when(p))}</dd></dl>` +
          // esc() primeiro: a tarja é o único HTML que entra no texto, e o texto
          // já chega do servidor com █████ no lugar do trecho censurado.
          (p.public_summary ? `<p class="popup-texto">${esc(p.public_summary).split(TARJA).join(`<span class="tarja" role="img" aria-label="trecho censurado">${TARJA}</span>`)}</p>` : p.period ? '' : '<p class="popup-note">Caso sensível: o texto não aparece, para proteger quem passou por isso.</p>') +
          // confirmação anônima: só nos casos com dia e período (os sensíveis ficam de fora)
          (p.period ? `<div class="popup-confirma"><button type="button" class="popup-conf">Eu também vi ou soube disso</button><span class="popup-conf-n" role="status">${confirmaTexto(Number(p.confirmacoes) || 0)}</span></div>` : '') +
          // quem abre a ficha de uma violência doméstica pode estar passando por ela: o caminho da ajuda
          // fica ali, sem precisar procurar (a seção certa da página /ajuda)
          (ehSensivel(p.category ?? '', p.subtype ?? '') ? `<p class="popup-ajuda">${situacaoDo(p.category ?? '', p.subtype ?? '').id === 'anonimo' ? 'Quer passar uma informação sem se identificar?' : 'Você ou alguém perto passa por isso?'} <a href="/ajuda#${situacaoDo(p.category ?? '', p.subtype ?? '').id}">${situacaoDo(p.category ?? '', p.subtype ?? '').id === 'anonimo' ? 'Veja como' : 'Onde buscar ajuda'}</a></p>` : '') +
          `<p class="popup-note">Relato da comunidade, não verificado. Local aproximado. <button type="button" class="popup-flag" data-id="${esc(id)}">Este relato está errado?</button></p>` +
          `</div>`;
        const pop = new Popup({ maxWidth: '300px', offset: 10, focusAfterOpen: false })
          .setLngLat((f.geometry as unknown as { coordinates: [number, number] }).coordinates)
          .setHTML(detail)
          .addTo(m);
        popup.current = pop;
        cuidarDaFicha(m, pop, origem.current);
        // Denúncia: troca o conteúdo do popup por um formulário curto e envia para /api/reports/:id/flag.
        pop.getElement()?.addEventListener('click', async (ev) => {
          const t = ev.target as HTMLElement;
          if (t.classList.contains('popup-flag')) {
            comHtml(pop, 
              `<p class="popup-kicker" style="color:var(--color-accent)">Reportar relato</p>` +
                `<form class="popup-form">` +
                `<select name="reason" class="popup-select" required aria-label="Qual o problema do relato"><option value="" disabled selected>Qual o problema?</option>` +
                Object.entries(FLAG_REASONS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('') +
                `</select>` +
                `<textarea name="details" class="popup-textarea" maxlength="500" rows="3" placeholder="Detalhes (opcional)" aria-label="Detalhes (opcional)"></textarea>` +
                `<div class="popup-actions"><button type="submit" class="popup-btn popup-btn-primary">Enviar</button><button type="button" class="popup-btn popup-cancel">Cancelar</button></div>` +
                `</form>`,
            );
            pop.getElement()?.querySelector<HTMLElement>('.popup-select')?.focus();
            pop.getElement()?.querySelector('.popup-form')?.addEventListener('submit', async (se) => {
              se.preventDefault();
              const form = se.target as HTMLFormElement;
              const btn = form.querySelector<HTMLButtonElement>('.popup-btn-primary');
              if (btn?.getAttribute('aria-disabled') === 'true') return;
              if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = 'Enviando…'; }
              const fd = new FormData(form);
              const r = await fetch(`/api/flags/${encodeURIComponent(id)}`, {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ reason: fd.get('reason'), details: fd.get('details'), device: coletarDoNavegador() }),
              }).catch(() => null);
              // role="status" para o leitor de tela anunciar o resultado: o botão que
              // tinha o foco some com o setHTML e, sem isso, nada é dito sobre o envio.
              comHtml(pop, 
                r?.ok
                  ? `<div role="status" tabindex="-1"><p class="popup-kicker" style="color:var(--color-ok)">Obrigado</p><p>Sua denúncia foi registrada. A administração vai revisar o relato.</p></div>`
                  : `<div role="status" tabindex="-1"><p class="popup-kicker" style="color:var(--color-accent)">Não deu certo</p><p>Não foi possível registrar agora. Tente de novo em instantes.</p></div>`,
              );
              // devolve o foco para dentro do popup, que foi reescrito por baixo da pessoa
              (pop.getElement()?.querySelector('[role="status"]') as HTMLElement | null)?.focus?.();
            });
          }
          if (t.classList.contains('popup-conf')) {
            const b = t as HTMLButtonElement;
            if (b.getAttribute('aria-disabled') === 'true') return;
            b.setAttribute('aria-disabled', 'true');
            b.textContent = 'Enviando…';
            const r = await fetch(`/api/confirmacoes/${encodeURIComponent(id)}`, { method: 'POST', signal: AbortSignal.timeout?.(15_000) }).catch(() => null);
            const j = await r?.json().catch(() => null);
            const n = pop.getElement()?.querySelector('.popup-conf-n');
            if (r?.ok) {
              b.textContent = 'Você confirmou';
              b.classList.add('popup-conf-feito');
              if (n) n.textContent = j?.nova === false ? 'Esta conexão já tinha confirmado.' : confirmaTexto(j?.n ?? 1);
            } else {
              b.textContent = 'Eu também vi ou soube disso';
              b.removeAttribute('aria-disabled');
              if (n) n.textContent = j?.error ?? 'Não deu para confirmar agora.';
            }
          }
          if (t.classList.contains('popup-cancel')) { comHtml(pop, detail); focarFicha(pop); }
        });
      };
      m.on('click', 'pontos-toque', (e: MapLayerMouseEvent) => {
        const f = e.features?.[0];
        if (f) abrirFicha(f);
      });
      // Voa até o relato escolhido na lista e abre a ficha quando ele estiver desenhado.
      let focoAtual = 0;
      focar.current = (alvo) => {
        focoPendente.current = null;
        origem.current = document.activeElement;
        const minha = ++focoAtual;
        // caso sensível: o ponto é a zona, e o zoom de rua pousava no telhado de alguém. Nesse zoom ele
        // ainda está no agrupamento e não é desenhado sozinho: a ficha abre com o dado, não com o desenho
        const doDado = latest.current.data?.features.find((f) => f.properties.id === alvo.id);
        const sensivel = !!doDado && !doDado.properties.period;
        const abrir = () => {
          if (minha !== focoAtual) return; // outro relato foi escolhido no meio do voo
          const f = m.queryRenderedFeatures({ layers: ['pontos-toque'] }).find((x) => x.properties.id === alvo.id) ?? (sensivel ? doDado : undefined);
          if (f) abrirFicha(f);
        };
        popup.current?.remove();
        const destino = { center: [alvo.lng, alvo.lat] as [number, number], zoom: sensivel ? 14 : 16 };
        if (reduceMotion) m.jumpTo(destino);
        else m.flyTo({ ...destino, duration: 1800, curve: 1.6 });
        // "idle" só vem com o mapa parado e desenhado. "moveend" do jumpTo dispara antes de
        // qualquer ouvinte ser registrado e deixava um ouvinte velho abrindo a ficha errada.
        m.once('idle', abrir);
      };
      let alvo: Marker | null = null;
      let tiraAlvo = 0;
      irPara.current = (d) => {
        destinoPendente.current = null;
        focoAtual++;
        popup.current?.remove();
        const destino = { center: [d.lng, d.lat] as [number, number], zoom: d.zoom };
        if (reduceMotion) m.jumpTo(destino);
        else m.flyTo({ ...destino, duration: 1600, curve: 1.5 });
        // alvo que pulsa onde a câmera parou, e some sozinho
        alvo?.remove();
        clearTimeout(tiraAlvo);
        const el = document.createElement('div');
        el.className = 'alvo-busca';
        el.innerHTML = `<span></span><span></span><b>${d.rotulo.replace(/[<>&"]/g, '')}</b>`;
        el.setAttribute('aria-hidden', 'true');
        alvo = new Marker({ element: el }).setLngLat(destino.center).addTo(m);
        tiraAlvo = window.setTimeout(() => { alvo?.remove(); alvo = null; }, 6000);
      };
      enquadrar.current = (c) => {
        caixaPendente.current = undefined;
        focoAtual++; // um voo pendente da lista não abre ficha depois de reenquadrar
        popup.current?.remove();
        const duration = reduceMotion ? 0 : 1400;
        if (c) m.fitBounds(c, { padding: 80, maxZoom: 15, duration });
        else m.flyTo({ center: CITY.center, zoom: 13, duration });
      };
      for (const layer of ['clusters', 'pontos-toque']) {
        m.on('mouseenter', layer, () => (m.getCanvas().style.cursor = 'pointer'));
        m.on('mouseleave', layer, () => (m.getCanvas().style.cursor = ''));
      }

      // Materializa: as camadas vão de "de" × final até a opacidade final.
      // Uma alça por grupo: a carga de dados (pontos) não pode cancelar o surgimento do calor.
      const rafs: Record<'pontos' | 'calor', number> = { pontos: 0, calor: 0 };
      const CALOR: [string, Opacidade, number][] = [['calor', 'heatmap-opacity', 0.85]];
      const animar = (grupo: 'pontos' | 'calor', itens: [string, Opacidade, number][], ms = 700, de = 0) => {
        cancelAnimationFrame(rafs[grupo]);
        if (reduceMotion) { for (const [l, prop, fim] of itens) m.setPaintProperty(l, prop, fim); return; }
        // valor inicial já no quadro atual: sem isto a camada aparecia um quadro cheia antes de sumir
        for (const [l, prop, fim] of itens) m.setPaintProperty(l, prop, fim * de);
        const t0 = performance.now();
        const passo = (t: number) => {
          // o carimbo do quadro pode vir um pouco antes de t0: sem o max, a opacidade sai negativa
          const e = 1 - Math.pow(1 - Math.min(1, Math.max(0, (t - t0) / ms)), 3);
          for (const [l, prop, fim] of itens) m.setPaintProperty(l, prop, fim * (de + (1 - de) * e));
          if (e < 1) rafs[grupo] = requestAnimationFrame(passo);
        };
        rafs[grupo] = requestAnimationFrame(passo);
      };
      // tudo invisível até a revelação (a cobertura do radar está por cima)
      for (const [l, prop] of [...SURGE, ...CALOR]) m.setPaintProperty(l, prop, 0);

      revelarCamadas = () => {
        if (latest.current.mode === 'calor') animar('calor', CALOR, 900);
        else animar('pontos', SURGE, 1100);
        if (!reduceMotion) m.easeTo({ zoom: 13, duration: 1800, easing: (t) => 1 - Math.pow(1 - t, 3) });
        // pedidos feitos antes (link com ?bairro=, toque na lista) vêm depois e mandam na câmera
        if (caixaPendente.current !== undefined) enquadrar.current(caixaPendente.current);
        if (focoPendente.current) focar.current(focoPendente.current);
        if (destinoPendente.current) irPara.current(destinoPendente.current);
        pulsar();
      };

      let ultimoModo: Mode | null = null;
      let ultimoDado: ReportFC | null = null;
      let recentes = 0;
      apply.current = () => {
        const fc = latest.current.data ?? EMPTY;
        const heat = latest.current.mode === 'calor';
        if (fc !== ultimoDado) {
          ultimoDado = fc;
          // caso sensível sem bairro não vira ponto: todos no mesmo lugar formavam um amontoado falso ao norte da cidade. Segue nos números e na lista
          (m.getSource('relatos') as GeoJSONSource).setData({ ...fc, features: fc.features.filter((f) => f.properties.period || f.properties.neighborhood !== 'Outra localidade') });
          // caso sensível é uma zona de ~1 km: três na mesma célula empilhavam o calor cheio num ponto só, como se fosse um endereço
          (m.getSource('relatos-calor') as GeoJSONSource).setData({ ...fc, features: fc.features.filter((f) => f.properties.period) });
          const desde = diasAtras(1); // hoje e ontem: de uma semana atrás, um anel pulsando parece que está acontecendo agora
          recentes = fc.features.filter((f) => f.properties.period && (f.properties.occurred_on ?? '') >= desde).length;
          m.setFilter('pulso', ['all', ['!', ['has', 'point_count']], ['to-boolean', ['get', 'period']], ['>=', ['get', 'occurred_on'], desde]]);
          // recorte novo depois da entrada: os pontos só "piscam" de leve
          // (35% → 100%), em vez de sumir por inteiro a cada filtro
          if (revelado && latest.current.data) {
            if (heat) animar('calor', CALOR, 450, 0.35);
            else animar('pontos', SURGE, 450, 0.35);
          }
        }
        m.setLayoutProperty('calor', 'visibility', heat ? 'visible' : 'none');
        for (const l of POINT_LAYERS) m.setLayoutProperty(l, 'visibility', heat ? 'none' : 'visible');
        // troca de modo: a camada que aparece surge em vez de pular na tela
        if (revelado && ultimoModo !== null && ultimoModo !== latest.current.mode) {
          if (heat) animar('calor', CALOR, 600);
          else animar('pontos', SURGE, 600);
        }
        ultimoModo = latest.current.mode;
        tentarRevelar();
        pulsar();
      };

      // Pulso: três voltas ao chegar relato de hoje ou de ontem, com o mapa na tela, aba visível e modo pontos. Depois para: em laço, parecia alarme.
      let rafPulso = 0;
      let naTela = true;
      const pulsar = () => {
        cancelAnimationFrame(rafPulso);
        if (reduceMotion || !revelado || !naTela || document.hidden || latest.current.mode === 'calor' || recentes === 0) {
          m.setPaintProperty('pulso', 'circle-stroke-opacity', 0);
          return;
        }
        // 60 quadros com curva de saída: a 30 o anel andava aos trancos. O raio cresce rápido e
        // desacelera; a opacidade cai devagar no começo e some no fim (sem "piscar" ao recomeçar).
        let inicio = 0;
        const passo = (t: number) => {
          inicio ||= t;
          if (t - inicio > 3 * 2600) { m.setPaintProperty('pulso', 'circle-stroke-opacity', 0); return; }
          const fase = ((t - inicio) % 2600) / 2600;
          m.setPaintProperty('pulso', 'circle-radius', 5 + 18 * (1 - Math.pow(1 - fase, 3)));
          m.setPaintProperty('pulso', 'circle-stroke-opacity', 0.6 * Math.pow(1 - fase, 1.6));
          rafPulso = requestAnimationFrame(passo);
        };
        rafPulso = requestAnimationFrame(passo);
      };
      const io = new IntersectionObserver((es) => { naTela = es[es.length - 1].isIntersecting; pulsar(); });
      io.observe(el.current!);
      document.addEventListener('visibilitychange', pulsar);
      m.once('remove', () => {
        cancelAnimationFrame(rafs.pontos);
        cancelAnimationFrame(rafs.calor);
        cancelAnimationFrame(rafPulso);
        io.disconnect();
        document.removeEventListener('visibilitychange', pulsar);
      });

      carregou = true;
      apply.current(); // aplica os dados que já chegaram e revela, se for o caso
    });


    map.current = m;
    return () => {
      clearTimeout(prazoCobertura);
      apply.current = () => {};
      focar.current = () => {};
      enquadrar.current = () => {};
      irPara.current = () => {};
      popup.current = null;
      map.current = null;
      m.remove();
    };
  }, []);

  useEffect(() => {
    latest.current = { data, mode };
    apply.current();
  }, [data, mode]);

  // bairro escolhido: enquadra os relatos dele; bairro limpo: volta para a cidade (só se havia um)
  useEffect(() => {
    if (caixa === undefined || (!caixa && !caixaAnterior.current)) return;
    caixaAnterior.current = caixa;
    caixaPendente.current = caixa;
    enquadrar.current(caixa);
  }, [caixa]);

  // o mapa nasce de novo ao trocar o tema: foco e destino que já existiam não são repetidos
  const vistos = useRef({ foco: foco?.vez, destino: destino?.vez });
  useEffect(() => {
    if (!foco || foco.vez === vistos.current.foco) return;
    vistos.current.foco = foco.vez;
    focoPendente.current = foco;
    focar.current(foco);
  }, [foco]);

  useEffect(() => {
    if (!destino || destino.vez === vistos.current.destino) return;
    vistos.current.destino = destino.vez;
    destinoPendente.current = destino;
    irPara.current(destino);
  }, [destino]);

  if (semEstilo) throw new Error('estilo do mapa não carregou');
  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={el} className="h-full w-full" role="region" aria-label="Mapa de relatos" />
      {carga !== 'pronto' && <CarregandoMapa className={`z-[2] transition-opacity duration-500 ${carga === 'saindo' ? 'opacity-0' : ''}`} />}
    </div>
  );
}
