import type { Map as MLMap, Popup } from 'maplibre-gl';

// Ficha aberta no mapa. O foco vai para o título, não para a primeira ação: o leitor de tela diz de qual relato se
// trata, e um Enter repetido não confirma sem querer. Esc fecha e, ao fechar, o foco volta para quem abriu (com o X
// sumindo da tela o foco caía no <body> e a pessoa perdia o lugar na lista). Crie o Popup com focusAfterOpen: false.
export function focarFicha(pop: Popup) {
  const raiz = pop.getElement();
  const titulo = raiz?.querySelector<HTMLElement>('.popup-title') ?? raiz?.querySelector<HTMLElement>('.popup-kicker');
  titulo?.setAttribute('tabindex', '-1');
  titulo?.focus({ preventScroll: true });
}

// No celular, o voltar fecha a ficha, em vez de sair da página. Um passo só, mesmo trocando de ficha: tocar noutro ponto não empilha "voltar".
let passo = false;
let aberta: Popup | null = null;
const voltou = () => { passo = false; aberta?.remove(); };
function passoDaFicha(pop: Popup) {
  if (!passo) { history.pushState(history.state, ''); passo = true; addEventListener('popstate', voltou, { once: true }); }
  aberta = pop;
  pop.once('close', () => {
    if (aberta !== pop) return;
    aberta = null;
    // depois do que estiver rodando: trocar de ficha fecha uma e abre outra na mesma hora, e o passo continua
    queueMicrotask(() => { if (!aberta && passo) { passo = false; removeEventListener('popstate', voltou); history.back(); } });
  });
}
// O mapa está saindo da tela (navegou, trocou de tema): um back() aqui correria com a navegação. O passo fica para trás.
export function soltarFicha() { if (passo) removeEventListener('popstate', voltou); passo = false; aberta = null; }

export function cuidarDaFicha(m: MLMap, pop: Popup, origem?: Element | null) {
  passoDaFicha(pop);
  focarFicha(pop);
  pop.getElement()?.addEventListener('keydown', (e) => { if (e.key === 'Escape') pop.remove(); });
  pop.once('close', () => { if (document.activeElement === document.body && origem instanceof HTMLElement && origem.isConnected) origem.focus({ preventScroll: true }); });
  // A ficha tem teto de altura e rola por dentro, mas o ponto no meio de um mapa de celular ainda deixa parte dela
  // fora do quadro, e o mapa corta: "Já resolveram" e "Este relato está errado?" ficavam inalcançáveis.
  const el = pop.getElement();
  if (!el) return;
  const quadro = m.getContainer().getBoundingClientRect();
  const ficha = el.getBoundingClientRect();
  const acima = quadro.top + 8 - ficha.top;
  const abaixo = ficha.bottom - (quadro.bottom - 8);
  const dy = acima > 0 ? -acima : abaixo > 0 ? abaixo : 0;
  if (dy) m.panBy([0, dy], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300 });
}
