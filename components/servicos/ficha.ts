// Ficha de um relato de serviço público no mapa (HTML do popup do MapLibre) e a foto
// em tela cheia. Só no navegador.
import { responsavelDaUnidade, unidadePorNome } from '@/lib/unidades-saude';
import { PERIODS } from '@/lib/categories';
import { AREAS, CATEGORIAS, ORGAOS, ehAreaId, orgaoDoRelato, perguntasDe } from '@/lib/areas';
import { TARJA } from '@/lib/tarja';
import { aberto, hojeIso, passou, segueAcontecendo, type Relato } from './useRelatos';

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
// quem abre a ficha vai "passar por lá"
const PERIGO: Record<string, string> = {
  'Fio caído ou baixo': 'Não chegue perto: pode estar energizado. Risco agora, ligue <a href="tel:193">193</a>.',
  'Poste batido ou torto': 'Pode cair ou dar choque: não chegue perto e ligue para a Enel, <a href="tel:08002850196">0800 285 0196</a>.',
  Queimada: 'Fogo agora, perto de casas ou da mata: ligue <a href="tel:193">193</a>.',
  'Árvore caída': 'Na fiação ou na rua, sem chegar perto: ligue <a href="tel:193">193</a>.',
  'Escorpião ou animal peçonhento': 'Picou alguém: ligue <a href="tel:192">192</a>.',
};

export function fichaServico(p: Record<string, string | null>) {
  const area = ehAreaId(p.area) ? p.area : 'outros';
  const a = AREAS[area];
  const cat = CATEGORIAS[p.category ?? ''];
  const det = lerJson<Record<string, string>>(p.detalhes, {});
  const fotos = lerJson<string[]>(p.fotos, []);
  const perguntas = perguntasDe(area, p.subtype ?? '').filter((q) => !q.privado && !q.discreto && det[q.id] && det[q.id] !== 'Só a minha casa' && !(q.id === 'vizinhos' && det[q.id] === 'Não'));
  // "Começou hoje", lido 5 dias depois, diz outra coisa: o hoje era o do relato
  const resposta = (id: string) => (id === 'dias' && det.dias === 'Começou hoje' && p.occurred_on !== hojeIso() ? 'Começou no dia do relato' : det[id]);
  const quando = new Date(p.occurred_on + 'T00:00:00').toLocaleDateString('pt-BR') + (det.hora ? ` · ${det.hora}` : p.period && area !== 'saude' && area !== 'educacao' && p.subtype !== 'Coleta não passou' ? ` · ${PERIODS[p.period as keyof typeof PERIODS]?.split(' (')[0] ?? ''}` : ''); // no posto e na escola, o turno diz quem foi
  // a mesma regra das listas (aberto/passou): três votos de "continua" reabrem o "já se resolveu"
  const votos = { aberto: Number(p.votos_aberto) || 0, resolvido: Number(p.votos_resolvido) || 0 };
  const rel = { subtype: p.subtype ?? '', detalhes: det, occurred_on: p.occurred_on ?? '', resolvido_em: p.resolvido_em, ainda_acontece: p.ainda_acontece, votos_aberto: votos.aberto, votos_resolvido: votos.resolvido } as Relato;
  const estado = p.resolvido_em
    ? `<p class="popup-estado popup-estado-ok">Resolvido em ${esc(dataBr(p.resolvido_em))}</p>`
    : passou(rel) ? ''
    : !aberto(rel) ? `<p class="popup-estado popup-estado-calmo">Já se resolveu, diz quem relatou</p>`
    : segueAcontecendo(rel) ? `<p class="popup-estado">Ainda acontece</p>` : '';
  const canal = det.canal ? (det.canal in ORGAOS ? ORGAOS[det.canal as keyof typeof ORGAOS].nome : 'outro órgão') : '';
  const comunicado = p.comunicado === 'sim' ? `Sim${canal ? `, ${esc(canal)}` : ''}${det.resposta ? ` · ${esc(det.resposta.toLowerCase())}` : ''}`
    : p.comunicado === 'nao' ? 'Ainda não' : 'Não sabe';
  // o mesmo da folha de cobrança: a unidade tem o seu responsável; repartição escrita à mão, o site não sabe de quem é
  const unidade = unidadePorNome(det.unidade);
  // sem o nome (saiu por ser um relato só), o site não sabe de quem é a repartição: a Ouvidoria da Prefeitura num caso do INSS mandava ao lugar errado
  const semDono = !!det.reparticao || area === 'outros';
  const quem = semDono ? null : ORGAOS[unidade ? responsavelDaUnidade(unidade)[0] : p.category === 'iluminacao_publica' ? 'iluminacaoPublica' : orgaoDoRelato(area, { subtype: p.subtype ?? '', category: p.category, detalhes: det })];
  return (
    `<div class="popup-ficha" style="--cat:${cat?.color ?? a.cor}">` +
    `<p class="popup-kicker">${esc(a.curto)} · ${esc(cat?.label)}</p>` +
    `<p class="popup-title">${esc(p.subtype)}</p>` + estado +
    (PERIGO[p.subtype ?? ''] && !p.resolvido_em ? `<p class="popup-perigo">${PERIGO[p.subtype ?? '']}</p>` : '') +
    `<dl class="popup-dados">` +
    (det.unidade ? `<dt>Unidade</dt><dd>${esc(det.unidade)}</dd>` : '') +
    `<dt>Bairro</dt><dd>${esc(p.neighborhood)}</dd><dt>Quando</dt><dd>${esc(quando)}</dd>` +
    (p.comunicado ? `<dt>Já avisaram?</dt><dd>${comunicado}</dd>` : '') + `</dl>` +
    (perguntas.length ? `<ul class="popup-respostas">${perguntas.map((q) => `<li><span>${esc(q.rotulo)}</span><b>${esc(resposta(q.id))}</b></li>`).join('')}</ul>` : '') +
    (fotos.length ? `<div class="popup-fotos">${fotos.map((id, i) => `<button type="button" class="popup-foto" data-i="${i}" aria-label="Ampliar foto ${i + 1} de ${fotos.length}"><img src="/api/fotos/${esc(id)}" alt="" loading="lazy" decoding="async"></button>`).join('')}</div>` : '') +
    (p.public_summary ? `<p class="popup-texto">${esc(p.public_summary).split(TARJA).join(`<span class="tarja" role="img" aria-label="trecho censurado">${TARJA}</span>`)}</p>` : '') +
    (p.resolvido_em ? '' : `<div class="popup-confirma"><button type="button" class="popup-conf">Eu também passo por isso</button><span class="popup-conf-n" role="status">${tambemTexto(Number(p.confirmacoes) || 0)}</span></div>`) +
    `<div class="popup-situacao"><p class="popup-sit-q">Passou por lá?</p>` +
    `<div class="popup-sit-bts"><button type="button" class="popup-sit" data-voto="aberto">Continua assim</button><button type="button" class="popup-sit popup-sit-ok" data-voto="resolvido">Já resolveram</button></div>` +
    `<span class="popup-sit-n" role="status">${votosTexto(Number(p.votos_resolvido) || 0, Number(p.votos_aberto) || 0)}</span></div>` +
    (quem ? `<p class="popup-orgao">Quem resolve: <a href="${esc(quem.href ?? '/ajuda')}">${esc(quem.nome)} · ${esc(quem.contato)}</a></p>` : semDono ? `<p class="popup-orgao">Quem resolve depende da repartição. Da Prefeitura: Ouvidoria. Do Estado: 155. Federal: Fala.BR.</p>` : '') +
    `<p class="popup-note">Relato de morador, não confirmado pelo órgão. Local aproximado. <button type="button" class="popup-flag">Este relato está errado?</button></p>` +
    `</div>`
  );
}
