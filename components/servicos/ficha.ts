// Ficha de um relato de serviço público no mapa (HTML do popup do MapLibre) e a foto
// em tela cheia. Só no navegador.
import { responsavelDaUnidade, unidadePorNome } from '@/lib/unidades-saude';
import { PERIODS } from '@/lib/categories';
import { AREAS, CATEGORIAS, ORGAOS, ehAreaId, orgaoDoRelato, perguntasDe } from '@/lib/areas';
import { TARJA } from '@/lib/tarja';
import { aberto, passou, type Relato } from './useRelatos';

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// Propriedade aninhada (objeto, lista) chega do MapLibre como texto JSON.
export const lerJson = <T,>(v: unknown, padrao: T): T => {
  if (v && typeof v === 'object') return v as T;
  try { return typeof v === 'string' ? (JSON.parse(v) as T) : padrao; } catch { return padrao; }
};
export const tambemTexto = (n: number) =>
  n === 0 ? 'Ninguém mais disse ainda.' : n === 1 ? '1 pessoa também passa por isso.' : `${n} pessoas também passam por isso.`;
export const dataBr = (iso: string) => iso.split('-').reverse().join('/');
export const votosTexto = (r: number, a: number) =>
  r + a === 0 ? 'Ninguém atualizou ainda.' : [r && `${r} ${r === 1 ? 'diz' : 'dizem'} que resolveu`, a && `${a} ${a === 1 ? 'diz' : 'dizem'} que continua`].filter(Boolean).join(' · ');

// Ficha de serviço público: onde, quando, as respostas, se chegou ao órgão, fotos,
// e quem passa no lugar pode dizer se continua ou se já resolveram.
export function fichaServico(p: Record<string, string | null>) {
  const area = ehAreaId(p.area) ? p.area : 'outros';
  const a = AREAS[area];
  const cat = CATEGORIAS[p.category ?? ''];
  const det = lerJson<Record<string, string>>(p.detalhes, {});
  const fotos = lerJson<string[]>(p.fotos, []);
  const perguntas = perguntasDe(area, p.subtype ?? '').filter((q) => !q.privado && det[q.id]);
  const quando = new Date(p.occurred_on + 'T00:00:00').toLocaleDateString('pt-BR') + (det.hora ? ` · ${det.hora}` : p.period ? ` · ${PERIODS[p.period as keyof typeof PERIODS]?.split(' (')[0] ?? ''}` : '');
  // a mesma regra das listas (aberto/passou): três votos de "continua" reabrem o "já se resolveu"
  const votos = { aberto: Number(p.votos_aberto) || 0, resolvido: Number(p.votos_resolvido) || 0 };
  const rel = { subtype: p.subtype ?? '', detalhes: det, occurred_on: p.occurred_on ?? '', resolvido_em: p.resolvido_em, ainda_acontece: p.ainda_acontece, votos_aberto: votos.aberto, votos_resolvido: votos.resolvido } as Relato;
  const estado = p.resolvido_em
    ? `<p class="popup-estado popup-estado-ok">Resolvido em ${esc(dataBr(p.resolvido_em))}</p>`
    : passou(rel) ? ''
    : !aberto(rel) ? `<p class="popup-estado popup-estado-calmo">Já se resolveu, diz quem relatou</p>`
    : p.ainda_acontece === 'sim' || votos.aberto > votos.resolvido ? `<p class="popup-estado">Ainda acontece</p>` : '';
  const canal = det.canal ? (det.canal in ORGAOS ? ORGAOS[det.canal as keyof typeof ORGAOS].nome : 'outro órgão') : '';
  const comunicado = p.comunicado === 'sim' ? `Sim${canal ? `, ${esc(canal)}` : ''}${det.resposta ? ` · ${esc(det.resposta.toLowerCase())}` : ''}`
    : p.comunicado === 'nao' ? 'Ainda não' : 'Não sabe';
  // o mesmo da folha de cobrança: a unidade tem o seu responsável; repartição escrita à mão, o site não sabe de quem é
  const unidade = unidadePorNome(det.unidade);
  const quem = det.reparticao ? null : ORGAOS[unidade ? responsavelDaUnidade(unidade)[0] : orgaoDoRelato(area, { subtype: p.subtype ?? '', category: p.category, detalhes: det })];
  return (
    `<div class="popup-ficha" style="--cat:${cat?.color ?? a.cor}">` +
    `<p class="popup-kicker">${esc(a.curto)} · ${esc(cat?.label)}</p>` +
    `<p class="popup-title">${esc(p.subtype)}</p>` + estado +
    // quem abre a ficha vai "passar por lá": fio caído pode estar energizado
    (p.subtype === 'Fio caído ou baixo' && !p.resolvido_em ? `<p class="popup-perigo">Não chegue perto: pode estar energizado. Risco agora, ligue <a href="tel:193">193</a>.</p>` : '') +
    `<dl class="popup-dados">` +
    (det.unidade ? `<dt>Unidade</dt><dd>${esc(det.unidade)}</dd>` : '') +
    `<dt>Bairro</dt><dd>${esc(p.neighborhood)}</dd><dt>Quando</dt><dd>${esc(quando)}</dd>` +
    `<dt>Já avisaram?</dt><dd>${comunicado}</dd></dl>` +
    (perguntas.length ? `<ul class="popup-respostas">${perguntas.map((q) => `<li><span>${esc(q.rotulo)}</span><b>${esc(det[q.id])}</b></li>`).join('')}</ul>` : '') +
    (fotos.length ? `<div class="popup-fotos">${fotos.map((id, i) => `<button type="button" class="popup-foto" data-i="${i}" aria-label="Ampliar foto ${i + 1} de ${fotos.length}"><img src="/api/fotos/${esc(id)}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>` : '') +
    (p.public_summary ? `<p class="popup-texto">${esc(p.public_summary).split(TARJA).join(`<span class="tarja" role="img" aria-label="trecho censurado">${TARJA}</span>`)}</p>` : '') +
    (p.resolvido_em ? '' : `<div class="popup-confirma"><button type="button" class="popup-conf">Eu também passo por isso</button><span class="popup-conf-n" role="status">${tambemTexto(Number(p.confirmacoes) || 0)}</span></div>`) +
    `<div class="popup-situacao"><p class="popup-sit-q">Passou por lá?</p>` +
    `<div class="popup-sit-bts"><button type="button" class="popup-sit" data-voto="aberto">Continua assim</button><button type="button" class="popup-sit popup-sit-ok" data-voto="resolvido">Já resolveram</button></div>` +
    `<span class="popup-sit-n" role="status">${votosTexto(Number(p.votos_resolvido) || 0, Number(p.votos_aberto) || 0)}</span></div>` +
    (quem ? `<p class="popup-orgao">Quem resolve: <a href="${esc(quem.href ?? '/ajuda')}">${esc(quem.nome)} · ${esc(quem.contato)}</a></p>` : '') +
    `<p class="popup-note">Relato de morador, não confirmado pelo órgão. Local aproximado. <button type="button" class="popup-flag">Este relato está errado?</button></p>` +
    `</div>`
  );
}

// Foto em tela cheia, por cima de tudo: setas trocam, Esc ou toque fora fecha.
export function abrirFotos(ids: string[], inicio: number) {
  const volta = document.activeElement as HTMLElement | null;
  let i = inicio;
  const o = document.createElement('div');
  // aberto da página da noite (Iluminação), fica escuro também no tema claro, como a página
  o.className = volta?.closest('.noite') ? 'foto-luz noite' : 'foto-luz';
  o.setAttribute('role', 'dialog');
  o.setAttribute('aria-modal', 'true');
  o.setAttribute('aria-label', 'Fotos do relato');
  o.innerHTML =
    `<img alt="">` +
    `<button type="button" class="foto-luz-bt foto-luz-fechar" aria-label="Fechar">×</button>` +
    (ids.length > 1 ? `<button type="button" class="foto-luz-bt foto-luz-ant" aria-label="Foto anterior">‹</button><button type="button" class="foto-luz-bt foto-luz-prox" aria-label="Próxima foto">›</button>` : '') +
    `<p class="foto-luz-n" aria-live="polite"></p>`;
  const img = o.querySelector('img')!;
  const mostrar = () => {
    img.src = `/api/fotos/${encodeURIComponent(ids[i])}`;
    img.alt = `Foto ${i + 1} de ${ids.length} enviada com o relato`;
    o.querySelector('.foto-luz-n')!.textContent = `${i + 1} / ${ids.length} · foto enviada por morador e aprovada pela moderação`;
  };
  const fechar = () => { o.remove(); document.removeEventListener('keydown', tecla); removeEventListener('popstate', fechar); volta?.focus?.(); };
  // O "voltar" do Android fecha a foto, não sai da página: abrir empurra um passo no histórico (o mesmo
  // endereço, com o estado do Next) e fechar pelo × ou Esc volta esse passo; o popstate fecha.
  let empurrou = false;
  const pedirFechar = () => (empurrou ? history.back() : fechar());
  const andar = (d: number) => { i = (i + d + ids.length) % ids.length; mostrar(); };
  const tecla = (e: KeyboardEvent) => {
    if (e.key === 'Escape') pedirFechar();
    else if (e.key === 'ArrowRight') andar(1);
    else if (e.key === 'ArrowLeft') andar(-1);
    else if (e.key === 'Tab') {
      // o foco circula pelos botões do visualizador (fechar, anterior, próxima)
      e.preventDefault();
      const bts = [...o.querySelectorAll<HTMLElement>('button')];
      const i = bts.indexOf(document.activeElement as HTMLElement);
      bts[(i + (e.shiftKey ? -1 : 1) + bts.length) % bts.length]?.focus();
    }
  };
  o.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.classList.contains('foto-luz-ant')) andar(-1);
    else if (t.classList.contains('foto-luz-prox')) andar(1);
    else if (t !== img) pedirFechar();
  });
  document.addEventListener('keydown', tecla);
  try { history.pushState(history.state, ''); empurrou = true; } catch { /* sem histórico: fecha direto */ }
  addEventListener('popstate', fechar);
  mostrar();
  document.body.append(o);
  (o.querySelector('.foto-luz-fechar') as HTMLElement).focus();
}

