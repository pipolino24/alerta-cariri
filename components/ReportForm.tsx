'use client';

import { useEffect, useRef, useState } from 'react';
import CarregandoMapa from './CarregandoMapa';
import { SemMapa } from './servicos/MapaDinamico';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { BOLETIM, BOLETIM_IDS, PERIODS, PERIOD_IDS, RELATIONS, RELATION_IDS, ehDomiciliar, ehSensivel, legalOf } from '@/lib/categories';
import { ACTIVE_CITY, CITIES, CITY_IDS, hojeNoCrato, horaNoCrato, type CityId } from '@/lib/cities';
import { BAIRROS, BAIRRO_OUTRO, acharBairro, semDistrito } from '@/lib/bairros';
import { coletarDoNavegadorCompleto } from '@/lib/device';
import type { Geocode } from '@/lib/geocode';
import { useSessionUser } from './useSessionUser';
import { useTema } from './useTema';
import DatePicker from './DatePicker';
import ProximoPasso from './ProximoPasso';
import { guardarProtocolo } from './ProtocolLookup';
import { descreveAparencia } from '@/lib/aparencia';
import { DEGRAUS, DEGRAUS_DE_FORA, AREAS, DIAS_SERVICO, FALTA_DAGUA, RELACAO_SERVICO, categoriaDoTipo, ehAreaId, orgaoDoRelato, perguntasDe, rotaDaArea, soPeriodoNoRelato, type AreaId, type OrgaoId } from '@/lib/areas';
import { PONTO_DO_LUGAR, responsavelDaUnidade, unidadePorId } from '@/lib/unidades-saude';
import EscolhaArea from './relato/EscolhaArea';
import IconeArea from './IconeArea';
import UnidadeSaude from './relato/UnidadeSaude';
import PerguntasArea from './relato/PerguntasArea';
import Comunicacao from './relato/Comunicacao';
import FotosRelato, { type FotoPronta } from './relato/FotosRelato';
import OrgaoCartao from './relato/OrgaoCartao';
import { comportamento } from '@/lib/movimento';

const PickMap = dynamic(() => import('./PickMap'), {
  ssr: false,
  loading: () => <div className="relative h-72 md:h-80 baixo:h-[60dvh]"><CarregandoMapa className="rounded-b-2xl" /></div>,
});

const PASSOS_CRIME = ['Onde', 'O que aconteceu', 'Quando', 'Você'];
const PASSOS_SERVICO = ['Onde', 'O problema', 'Quando', 'Comunicação'];
const STEPS = PASSOS_CRIME; // quatro passos nas duas formas
type Point = { lng: number; lat: number };
type Errors = Record<string, string>;
type Status =
  | { kind: 'idle' }
  | { kind: 'sending' }
  | { kind: 'done'; protocol: string; published: boolean; category: string; subtype: string; boletim: string; area: AreaId; fotos: number; fotosFalhas: number; fotosMotivo?: string; orgaos: OrgaoId[]; enviandoFotos?: string; repetirFotos?: () => void; comunicou?: boolean; jaResolveu?: boolean; soCasa?: boolean; entrouEmCasa?: boolean };
type GeoState = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ok'; accuracy: number } | { kind: 'error'; msg: string };
type CepState = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ok'; g: Geocode } | { kind: 'error'; msg: string };
type View = { center: [number, number]; zoom: number } | null;

const maskCep = (v: string) => v.replace(/\D/g, '').slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');
const PRECISION_TEXT = {
  rua: 'Ponto colocado na rua do CEP. Arraste o marcador se precisar ajustar.',
  bairro: 'Centralizamos no bairro do CEP. Toque no mapa para marcar o ponto.',
  cidade: 'Sem coordenadas da rua. Toque no mapa para marcar o ponto.',
} as const;
type FieldEl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

// Rascunho do relato de serviço: celular barato mata a aba ao abrir a câmera, e recarregar levava tudo o que foi
// escrito. Fica só nesta aba (sessionStorage). Relato de crime e da casa de paciente não: num celular dividido, o
// rascunho entregaria (ver Esquecer). As fotos não entram: a pessoa escolhe de novo, e o aviso diz isso.
// Um rascunho por endereço: aberto pela ficha de outra unidade, o rascunho da primeira publicava o relato na unidade errada.
const chaveRascunho = () => `ac-rascunho-relato:${location.search}`;
const CAMPOS_RASCUNHO = /^(description|hora|period|relation|comunicado|comunicacao\.\w+|ainda_acontece)$/;
type Rascunho = {
  area: AreaId; unidade: string; cat: string; subtype: string; bairro: string; otherName: string; cep: string; cepOk: Geocode | null;
  pt: { lng: number; lat: number } | null; pontoPor?: 'gps' | 'cep' | 'mapa'; occurredOn: string; semHora: boolean; semCep: boolean;
  respostas: Record<string, string>; step: number; envio: string; campos: Record<string, string>; abertoEm: number | null;
};
const lerRascunho = (): Rascunho | null => { try { return JSON.parse(sessionStorage.getItem(chaveRascunho()) ?? 'null'); } catch { return null; } };
// A tela do protocolo some ao recarregar, e celular barato mata a aba: nesta aba, o número segue à mão. Relato de crime e da casa de paciente não (ver Esquecer).
const CHAVE_ULTIMO = 'ac-ultimo-protocolo';
const apagarRascunho = () => { try { sessionStorage.removeItem(chaveRascunho()); } catch { /* sem armazenamento */ } };
const preencher = (el: FieldEl, v: string) => {
  // pelo setter nativo: é o que faz o React ver a mudança nos campos que ele controla
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')?.set?.call(el, v);
  el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
};

// o que falta em cada campo: "Preencha este campo", no CEP, não dizia que dá para marcar "Não sei o CEP"
const FALTA: Record<string, string> = {
  cep: 'Digite o CEP, ou marque "Não sei o CEP".',
  bairro: 'Escolha o bairro.',
  subtype: 'Escolha o problema.',
  description: 'Conte em poucas palavras o que está acontecendo.',
  occurred_on: 'Digite a data ou toque em Hoje.',
  hora: 'Informe a hora, mesmo aproximada.',
  period: 'Escolha o período do dia.',
};

function validityMessage(el: FieldEl) {
  const v = el.validity;
  if (v.valid) return '';
  if (v.valueMissing && FALTA[el.name]) return FALTA[el.name];
  if (v.valueMissing) return el.type === 'radio' || el.tagName === 'SELECT' ? 'Escolha uma opção.' : 'Preencha este campo.';
  if (v.tooShort) return `Escreva pelo menos ${(el as HTMLTextAreaElement).minLength} caracteres.`;
  if (v.tooLong) return `No máximo ${(el as HTMLTextAreaElement).maxLength} caracteres.`;
  if (v.customError) return el.validationMessage;
  if (v.rangeUnderflow || v.rangeOverflow) return 'Data fora do intervalo aceito.';
  return 'Valor inválido.';
}

function Field({ id, label, error, hint, children }: { id: string; label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {children}
      {error ? (
        <p id={`${id}-erro`} role="alert" className="mt-1.5 text-xs font-medium text-accent">{error}</p>
      ) : hint ? (
        <p id={`${id}-dica`} className="mt-1.5 text-xs leading-relaxed text-ink-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export default function ReportForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const steps = useRef<(HTMLDivElement | null)[]>([]);
  const mapBox = useRef<HTMLDivElement>(null);
  // Rastreabilidade (vai só para o painel): quando o formulário abriu, de onde veio
  // o ponto marcado e, se a pessoa tocou em "Estou no local", a leitura do GPS.
  const abertoEm = useRef<number | null>(null);
  const enviando = useRef(false);
  const pontoPor = useRef<'gps' | 'cep' | 'mapa' | undefined>(undefined);
  const gpsLido = useRef<{ lat: number; lng: number; precisao: number; dentroDaCidade: boolean } | undefined>(undefined);
  useEffect(() => {
    abertoEm.current ??= Date.now();
  }, []);
  const [occurredOn, setOccurredOn] = useState('');
  const [horaDoLink, setHoraDoLink] = useState('');

  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Errors>({});
  const [city, setCity] = useState<CityId>(ACTIVE_CITY);
  const [bairro, setBairro] = useState('');
  const [otherName, setOtherName] = useState('');
  const [pt, setPt] = useState<Point | null>(null);
  const [view, setView] = useState<View>(null);
  const [geo, setGeo] = useState<GeoState>({ kind: 'idle' });
  const [cep, setCep] = useState('');
  const [cepSt, setCepSt] = useState<CepState>({ kind: 'idle' });
  const buscaCep = useRef(0); // número de ordem da busca de CEP; só a última vale
  const sessionUser = useSessionUser();
  const tema = useTema();
  // Área do relato: vem do endereço (/relatar?area=agua, ?unidade=…, ?bairro=…) ou da primeira tela
  const [area, setArea] = useState<AreaId | null>(null);
  const [unidade, setUnidade] = useState('');
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [fotos, setFotos] = useState<FotoPronta[]>([]);
  const [semHora, setSemHora] = useState(false);
  // não sabe o CEP (sítio, rua sem CEP próprio): o ponto marcado basta, e uma pessoa confere antes de publicar
  const [semCep, setSemCep] = useState(false);
  const [mapaFalhou, setMapaFalhou] = useState(false);
  const [recuperado, setRecuperado] = useState(false);
  // identifica este envio: tocar de novo depois de a resposta se perder no 3G não cria outro relato
  const envio = useRef('');
  const camposRascunho = useRef<Record<string, string> | null>(null);
  // só desfaz no histórico o que foi empilhado nesta abertura: depois de recarregar, "Voltar" não pode sair da página
  const empilhados = useRef(0);
  const enviado = useRef(false);
  const [ultimo, setUltimo] = useState('');
  const [cat, setCat] = useState<string>('patrimonio');
  const [subtype, setSubtype] = useState('');
  // Lido depois da montagem: o HTML do servidor não sabe da URL (mesmo motivo do mapa).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    envio.current = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    try { setUltimo(sessionStorage.getItem(CHAVE_ULTIMO) ?? ''); } catch { /* sem armazenamento */ }
    const rascunho = lerRascunho();
    if (rascunho) {
      setArea(rascunho.area); setUnidade(rascunho.unidade); setCat(rascunho.cat); setSubtype(rascunho.subtype);
      setBairro(rascunho.bairro); setOtherName(rascunho.otherName); setCep(rascunho.cep);
      if (rascunho.cepOk) setCepSt({ kind: 'ok', g: rascunho.cepOk });
      if (rascunho.pt) { setPt(rascunho.pt); setView({ center: [rascunho.pt.lng, rascunho.pt.lat], zoom: 16 }); }
      pontoPor.current = rascunho.pontoPor;
      setOccurredOn(rascunho.occurredOn); setSemHora(rascunho.semHora); setSemCep(rascunho.semCep); setRespostas(rascunho.respostas);
      setStep(rascunho.step); envio.current = rascunho.envio; camposRascunho.current = rascunho.campos;
      // o tempo de quem voltou conta desde a primeira abertura: "enviado em 8 segundos" seria lido como robô
      if (rascunho.abertoEm) abertoEm.current = rascunho.abertoEm;
      setRecuperado(true);
      return;
    }
    const b = BAIRROS.find((x) => x.name === q.get('bairro'));
    if (b) setBairro(b.name);
    const a = q.get('area');
    if (!ehAreaId(a)) return;
    setArea(a);
    // ?tipo=Coleta não passou (link "a coleta não passou aqui"): já chega com categoria e tipo
    const tipo = q.get('tipo') ?? '';
    const c = categoriaDoTipo(a, tipo);
    setCat(c ?? Object.keys(AREAS[a].categorias)[0]);
    if (c) setSubtype(tipo);
    // ?agora=1 ("faltou água aqui"): às 6h sem água, já chega com o dia e a hora de agora
    if (q.get('agora')) { setOccurredOn(hojeNoCrato()); setHoraDoLink(horaNoCrato()); }
    // ?plaqueta=10432 (busca de poste), ?reparticao=… ("encontrei fechada" em Outros): a resposta de texto já
    // vem preenchida. Antes só a plaqueta: o relato da repartição saía sem o nome e não somava a ela
    const pre = Object.fromEntries(perguntasDe(a, tipo).filter((p) => (p.tipo === 'texto' || p.opcoes?.includes(q.get(p.id) ?? '')) && q.get(p.id)?.trim()).map((p) => [p.id, q.get(p.id)!.trim().slice(0, 80)]));
    if (Object.keys(pre).length) setRespostas(pre);
    const u = q.get('unidade');
    if (a === 'saude' && u && unidadePorId(u)) setUnidade(u);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  const seg = area === 'seguranca';
  const A = area ? AREAS[area] : null;
  const PASSOS = seg ? PASSOS_CRIME : PASSOS_SERVICO;
  const unidadeSel = area === 'saude' && unidade ? unidadePorId(unidade) : undefined;
  const comPonto = !!unidadeSel?.ponto;
  const daCasa = respostas.alcance === 'Só a minha casa' || respostas.vizinhos === 'Não' || respostas.dentro === 'Sim' || subtype === 'Vazamento no hidrômetro';
  // as mesmas regras do servidor (app/api/reports): perguntar a hora e jogar fora só cansava
  const soPeriodo = !!area && (soPeriodoNoRelato(area, subtype) || daCasa || (bairro === BAIRRO_OUTRO && ['agua', 'esgoto', 'ambiente', 'ruas', 'iluminacao'].includes(area)));
  const domiciliar = ehDomiciliar(area, subtype, unidadeSel?.nome);
  function escolherArea(a: AreaId | null) {
    // outro relato, outra marca: senão a resposta perdida do anterior devolveria o protocolo dele
    envio.current = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
    setFotos([]); // "Trocar área" promete recomeçar: a foto do relato anterior não vai para este
    setRecuperado(false); // a faixa "Recuperamos…" e o "voltar" do celular eram do relato anterior
    enviado.current = false;
    if (empilhados.current > 0) { const n = empilhados.current; empilhados.current = 0; history.go(-n); }
    setArea(a);
    if (a) setCat(Object.keys(AREAS[a].categorias)[0]);
    setSubtype('');
    setRespostas({});
    setUnidade('');
    setAparencia(null);
    setErrors({});
    setStep(0);
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: comportamento() }));
  }
  // Com sessão aberta, o relato pode ficar fora da conta. Nos casos sensíveis já vem
  // desmarcado: num celular dividido, a conta aberta pode ser a de outra pessoa.
  const [vincularEscolha, setVincular] = useState<boolean | null>(null);
  const vincular = vincularEscolha ?? !((seg && ehSensivel(cat, subtype)) || domiciliar);
  const [st, setSt] = useState<Status>({ kind: 'idle' });

  function salvarRascunho() {
    if (!area || seg || domiciliar || st.kind === 'done') return apagarRascunho();
    const campos: Record<string, string> = {};
    formRef.current?.querySelectorAll<FieldEl>('input[name], textarea[name], select[name]').forEach((el) => {
      if (!CAMPOS_RASCUNHO.test(el.name) || (el.type === 'radio' && !(el as HTMLInputElement).checked) || !el.value) return;
      campos[el.name] = el.value;
    });
    // sem nada preenchido ainda, não há o que recuperar ("Recuperamos…" numa ficha que a pessoa só abriu)
    if (!pt && !cep && !occurredOn && !Object.keys(campos).length) return apagarRascunho();
    const r: Rascunho = {
      area, unidade, cat, subtype, bairro, otherName, cep, cepOk: cepSt.kind === 'ok' ? cepSt.g : null, pt, pontoPor: pontoPor.current,
      occurredOn, semHora, semCep, respostas, step, envio: envio.current, campos, abertoEm: abertoEm.current,
    };
    try { sessionStorage.setItem(chaveRascunho(), JSON.stringify(r)); } catch { /* sem armazenamento: segue sem rascunho */ }
  }
  // o que o React controla salva a cada mudança de estado; o que ele não controla (descrição, hora), no onChange do formulário
  const salvarAgora = useRef(salvarRascunho);
  const esperaSalvar = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    salvarAgora.current = salvarRascunho;
    const t = setTimeout(salvarRascunho, 400);
    return () => clearTimeout(t);
  });
  // os campos que o React não controla voltam quando a etapa deles existe; os de "sim, comuniquei" só depois do clique no "sim"
  useEffect(() => {
    const campos = camposRascunho.current;
    if (!campos || !area) return;
    camposRascunho.current = null;
    const aplicar = () => {
      for (const [nome, v] of Object.entries(campos)) {
        formRef.current?.querySelectorAll<FieldEl>(`[name="${nome}"]`).forEach((el) => {
          if (el.type === 'radio') { if (el.value === v && !(el as HTMLInputElement).checked) (el as HTMLInputElement).click(); }
          else if (!el.value) preencher(el, v);
        });
      }
    };
    requestAnimationFrame(() => { aplicar(); setTimeout(aplicar, 80); });
  }, [area]);
  // o "voltar" do celular volta uma etapa do relato, em vez de sair da página
  useEffect(() => {
    const voltou = (e: PopStateEvent) => {
      // enviado, as etapas já não existem: o voltar sai do relato, em vez de três toques que não mudam nada na tela
      if (enviado.current) { const n = empilhados.current; empilhados.current = 0; if (n > 0) history.go(-n); return; }
      const p = e.state?.passoRelato;
      empilhados.current = Math.max(0, empilhados.current - 1);
      setErrors({});
      setEntrada('entra-esq');
      setStep(typeof p === 'number' ? p : 0);
    };
    addEventListener('popstate', voltou);
    return () => removeEventListener('popstate', voltou);
  }, []);
  // "Sair rápido" é para a violência em casa: no relato de serviço, ele ficava por cima do "Continuar" e apagava tudo
  useEffect(() => {
    document.body.toggleAttribute('data-relato-servico', !!area && !seg);
    return () => document.body.removeAttribute('data-relato-servico');
  }, [area, seg]);
  // o protocolo recebe o foco: o leitor de tela lê, e o teclado não cai no início da página
  const protocoloRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (st.kind !== 'done') return;
    protocoloRef.current?.focus({ preventScroll: true });
    // o protocolo é o que a pessoa precisa guardar: no celular, ficava abaixo do fim da tela, depois do título e das dúvidas
    protocoloRef.current?.closest('.card')?.scrollIntoView({ block: 'start' });
  }, [st.kind]);
  // classe de entrada da etapa visível: pela direita ao avançar, pela esquerda ao voltar
  const [entrada, setEntrada] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiaFalhou, setCopiaFalhou] = useState(false);
  const copiar = (p: string) => (navigator.clipboard?.writeText(p) ?? Promise.reject(new Error('sem área de transferência'))).then(() => setCopied(true), () => setCopiaFalhou(true));
  const [aparencia, setAparencia] = useState<string | null>(null);


  const bairroCenter = BAIRROS.find((b) => b.name === bairro)?.center;
  // sem mapa (aparelho sem WebGL, pedaço cortado no 3G): o ponto vem do GPS, do CEP ou do centro do bairro
  // unidade da lista sem ponto conferido (todos os hospitais, por exemplo): o relato é dela, e o ponto fica no bairro
  // dela se a pessoa não marcar outro
  // ("Distrito de Ponta da Serra" e os sítios não estão em BAIRROS: o relato ia parar no centro da cidade)
  const centroDaUnidade = unidadeSel ? acharBairro(semDistrito(unidadeSel.bairro))?.center ?? PONTO_DO_LUGAR.get(unidadeSel.bairro) ?? CITIES[city].center : undefined;
  const reserva = centroDaUnidade ?? (mapaFalhou ? bairroCenter : undefined);
  const pontoFinal = pt ?? (reserva ? { lng: reserva[0], lat: reserva[1] } : null);
  const mapCenter = view?.center ?? centroDaUnidade ?? bairroCenter ?? CITIES[city].center;
  const mapZoom = view?.zoom ?? (centroDaUnidade || bairroCenter ? 15 : 13);
  const legal = seg ? legalOf(subtype) : undefined;

  const clearErr = (name: string) => setErrors((prev) => { if (!prev[name]) return prev; const n = { ...prev }; delete n[name]; return n; });
  const placePoint = (p: Point, zoom: number) => { setPt(p); setView({ center: [p.lng, p.lat], zoom }); clearErr('location'); };

  // Localização do aparelho: funciona no computador e no celular (Android/iPhone); o navegador pede permissão.
  function locate() {
    if (!('geolocation' in navigator)) return setGeo({ kind: 'error', msg: 'Seu navegador não oferece localização. Marque o local no mapa.' });
    if (!window.isSecureContext) return setGeo({ kind: 'error', msg: 'A localização só funciona em conexão segura (https). Marque o local no mapa.' });
    setGeo({ kind: 'loading' });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lng: pos.coords.longitude, lat: pos.coords.latitude };
        const b = CITIES[city].bbox;
        const dentro = !(p.lat < b.minLat || p.lat > b.maxLat || p.lng < b.minLng || p.lng > b.maxLng);
        gpsLido.current = { lat: p.lat, lng: p.lng, precisao: Math.round(pos.coords.accuracy), dentroDaCidade: dentro };
        if (!dentro) {
          return setGeo({ kind: 'error', msg: `Você parece estar fora de ${CITIES[city].label}. Marque o local do acontecimento no mapa.` });
        }
        pontoPor.current = 'gps';
        placePoint(p, 16);
        setGeo({ kind: 'ok', accuracy: pos.coords.accuracy });
      },
      (e) =>
        setGeo({
          kind: 'error',
          msg: e.code === e.PERMISSION_DENIED
            ? 'Permissão negada. Libere a localização nas configurações do navegador ou marque o local no mapa.'
            : 'Não foi possível obter sua localização. Tente de novo ou marque o local no mapa.',
        }),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 },
    );
  }

  // CEP: endereço pela BrasilAPI, coordenada da rua pelo OpenStreetMap (ver app/api/geocode).
  // A busca dispara a cada CEP completo digitado. Sem o número de ordem abaixo, a resposta
  // de um CEP corrigido podia chegar ANTES da do CEP errado, e o formulário ficava com o
  // bairro e o ponto do CEP velho — gravando o relato no lugar errado, sem aviso nenhum.
  async function lookupCep(value = cep) {
    const digits = value.replace(/\D/g, '');
    if (digits.length !== 8) return setCepSt({ kind: 'error', msg: 'Digite os 8 números do CEP.' });
    const vez = ++buscaCep.current;
    const atual = () => vez === buscaCep.current;
    setCepSt({ kind: 'loading' });
    const r = await fetch(`/api/geocode?cep=${digits}`, { signal: AbortSignal.timeout?.(15_000) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!atual()) return;
    if (!r?.ok) return setCepSt({ kind: 'error', msg: j?.error ?? 'Não foi possível consultar o CEP agora.' });
    const g = j as Geocode;
    if (!g.cityId) return setCepSt({ kind: 'error', msg: `Este CEP é de ${g.city}/${g.state}, fora da área coberta.` });
    if (!CITIES[g.cityId].active) return setCepSt({ kind: 'error', msg: `Este CEP é de ${g.city}, que ainda não está ativa. Nesta fase, só ${CITIES[city].label}.` });
    if (g.cityId !== city) setCity(g.cityId);
    const b = acharBairro(g.neighborhood);
    if (b) setBairro(b.name);
    else if (g.neighborhood) { setBairro(BAIRRO_OUTRO); setOtherName(g.neighborhood); }
    else setBairro(''); // CEP geral da cidade: a pessoa escolhe o bairro (não fica o do CEP anterior)
    clearErr('bairro');
    // Marca o ponto sempre que vier coordenada, não só na precisão de rua: o ponto é
    // obrigatório para continuar, e antes quem recebia precisão de bairro ficava preso
    // no passo 1 sem outro jeito de marcar além de clicar no mapa.
    // (o que a pessoa marcou com o GPS ou no mapa vale mais que o centro da rua: a resposta não move o marcador)
    if (g.lng != null && g.lat != null && pontoPor.current !== 'gps' && pontoPor.current !== 'mapa') {
      pontoPor.current = 'cep';
      placePoint({ lng: g.lng, lat: g.lat }, g.precision === 'rua' ? 16 : g.precision === 'bairro' ? 15 : 13);
    }
    clearErr('cep');
    setCepSt({ kind: 'ok', g });
  }

  function validateStep(i: number): Errors {
    const e: Errors = {};
    steps.current[i]?.querySelectorAll<FieldEl>('input, select, textarea').forEach((el) => {
      if (el.name && el.name !== 'website' && !el.checkValidity()) e[el.name] = validityMessage(el);
    });
    // unidade de saúde com ponto conferido: o lugar é ela, sem CEP nem mapa
    if (i === 0 && !unidadeSel && !semCep && !e.cep && cepSt.kind !== 'ok') e.cep = 'Busque um CEP do Crato para continuar.';
    if (i === 0 && !comPonto && !pontoFinal) e.location = mapaFalhou ? 'Escolha o bairro ou toque em "Estou no local": sem o mapa, o ponto vem daí.' : 'Marque o local aproximado no mapa.';
    // a hora que ainda não chegou: o servidor recusa, mas aqui a pessoa não perde uma ida e volta no 3G
    if (i === 2 && !seg && !semHora && !soPeriodo && occurredOn === hojeNoCrato()) {
      const h = steps.current[2]?.querySelector<HTMLInputElement>('[name="hora"]')?.value;
      if (h && h > horaNoCrato()) e.hora = 'Essa hora ainda não chegou. Se foi ontem, mude a data.';
    }
    return e;
  }

  function showErrors(e: Errors, i: number) {
    setErrors(e);
    setStep(i);
    const first = Object.keys(e)[0];
    requestAnimationFrame(() => {
      const target = first === 'location' ? mapBox.current : steps.current[i]?.querySelector<HTMLElement>(`[name="${first}"]`);
      target?.scrollIntoView({ behavior: comportamento(), block: 'center' });
      if (target && first !== 'location') target.focus({ preventScroll: true });
    });
  }

  function voltarPasso() {
    if (empilhados.current > 0) history.back();
    else go(step - 1);
  }

  function go(i: number) {
    if (i > step) { history.pushState({ ...history.state, passoRelato: i }, ''); empilhados.current++; }
    setErrors({});
    setEntrada(i > step ? 'entra-dir' : 'entra-esq');
    setStep(i);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: comportamento(), block: 'start' });
      steps.current[i]?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    });
  }

  function next() {
    const e = validateStep(step);
    if (Object.keys(e).length) return showErrors(e, step);
    go(step + 1);
  }

  // Fotos: uma por pedido, com a chave que veio na resposta (vale 30 minutos, dá para tentar de novo)
  async function enviarFotos(protocolo: string, chave: string, lista: FotoPronta[]) {
    const falhas: FotoPronta[] = [];
    let recusadas = 0, motivo = '';
    for (const [i, f] of lista.entries()) {
      setSt((s) => (s.kind === 'done' ? { ...s, enviandoFotos: `Enviando foto ${i + 1} de ${lista.length}…`, repetirFotos: undefined } : s));
      const rf = await fetch('/api/fotos', {
        method: 'POST',
        headers: { 'content-type': 'image/jpeg', 'x-protocolo': protocolo, 'x-fotos-token': chave },
        body: f.blob,
        signal: AbortSignal.timeout?.(60_000),
      }).catch(() => null);
      if (rf?.ok) setSt((s) => (s.kind === 'done' ? { ...s, fotos: s.fotos + 1 } : s));
      // rede ou servidor: vale tentar de novo. O servidor recusou: repetir daria o mesmo erro, então a pessoa lê o motivo
      else if (!rf || rf.status >= 500) falhas.push(f);
      else { recusadas++; motivo = (await rf.json().catch(() => null))?.error ?? ''; }
    }
    setSt((s) => (s.kind === 'done' ? { ...s, enviandoFotos: undefined, fotosFalhas: falhas.length + recusadas, fotosMotivo: motivo, repetirFotos: falhas.length ? () => void enviarFotos(protocolo, chave, falhas) : undefined } : s));
  }

  async function onSubmit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    // Clique duplo ou Enter duplo mandava dois POSTs e publicava o mesmo relato duas vezes.
    if (enviando.current) return;
    for (let i = 0; i < STEPS.length; i++) {
      const e = validateStep(i);
      if (Object.keys(e).length) return showErrors(e, i);
    }
    enviando.current = true;
    setSt({ kind: 'sending' });
    const fd = new FormData(ev.currentTarget);
    const texto = (k: string) => { const v = String(fd.get(k) ?? '').trim(); return v || undefined; };
    const hora = !seg && !semHora && !soPeriodo ? texto('hora') : undefined;
    const body = {
      area,
      city,
      cep: unidadeSel || semCep ? undefined : cep.replace(/\D/g, '') || undefined,
      sem_cep: !unidadeSel && semCep ? true : undefined,
      envio: envio.current,
      neighborhood: unidadeSel ? unidadeSel.bairro : bairro === BAIRRO_OUTRO ? otherName.trim() : bairro,
      category: fd.get('category'),
      subtype: fd.get('subtype'),
      occurred_on: occurredOn,
      period: hora ? undefined : fd.get('period'),
      description: fd.get('description'),
      relation: fd.get('relation'),
      ...(seg
        ? { police_report: fd.get('police_report') }
        : {
            hora,
            unidade: unidadeSel?.id,
            // só respostas das perguntas do tipo escolhido (trocar o tipo deixava respostas que o servidor recusa)
            detalhes: Object.fromEntries(Object.entries(respostas).filter(([k, v]) => v.trim() && perguntasDe(area!, subtype).some((q) => q.id === k))),
            comunicado: fd.get('comunicado'),
            ainda_acontece: texto('ainda_acontece'),
            comunicacao: { canal: texto('comunicacao.canal'), protocolo: texto('comunicacao.protocolo'), resposta: texto('comunicacao.resposta'), motivo: texto('comunicacao.motivo') },
            fotos: A?.fotos && !domiciliar ? fotos.length : 0,
          }),
      ...(sessionUser ? { vincular } : {}),
      website: fd.get('website') ?? '',
      device: await coletarDoNavegadorCompleto({
        tempoNoFormulario: abertoEm.current ? Math.min(Date.now() - abertoEm.current, 86_400_000) : undefined, // o servidor aceita até 24 h
        pontoPor: pontoPor.current,
        gps: gpsLido.current,
      }),
      ...(comPonto ? { lng: unidadeSel!.ponto![0], lat: unidadeSel!.ponto![1] } : pontoFinal),
    };
    // 45 s: no 3G travado o botão ficava em "Enviando…" para sempre
    const r = await fetch('/api/reports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout?.(45_000) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (r?.ok && j?.protocol) {
      apagarRascunho();
      if (!seg && !domiciliar) { try { sessionStorage.setItem(CHAVE_ULTIMO, j.protocol); } catch { /* sem armazenamento */ } }
      // quem responde por ESTE relato vem primeiro: buraco numa BR é do DNIT, semáforo é do Demutran (a tela mostra 4)
      const primeiro = orgaoDoRelato(area!, { subtype: String(body.subtype), category: String(body.category), detalhes: respostas });
      const degraus = DEGRAUS[String(body.category)];
      // repartição escrita à mão pode ser da Prefeitura, do Estado ou da União: destacar a Ouvidoria da Prefeitura num relato do INSS mandava ao lugar errado
      const orgaos = area === 'outros' && respostas.reparticao ? (['ouvidoria', 'ceara155', 'falabr'] as OrgaoId[]) : unidadeSel ? responsavelDaUnidade(unidadeSel) : area === 'ruas' && DEGRAUS_DE_FORA[primeiro] ? [...DEGRAUS_DE_FORA[primeiro]!] : degraus?.includes(primeiro) ? [...degraus] : [primeiro, ...((degraus ?? A?.orgaos ?? []) as readonly OrgaoId[]).filter((o) => o !== primeiro)];
      enviado.current = true;
      setSt({
        kind: 'done', protocol: j.protocol, published: j.status === 'publicado',
        category: String(body.category), subtype: String(body.subtype), boletim: String(fd.get('police_report')),
        area: area!, fotos: 0, fotosFalhas: 0, orgaos, enviandoFotos: j.fotos_token && fotos.length ? `Enviando foto 1 de ${fotos.length}…` : undefined,
        comunicou: fd.get('comunicado') === 'sim', jaResolveu: fd.get('ainda_acontece') === 'nao', soCasa: respostas.alcance === 'Só a minha casa' || respostas.vizinhos === 'Não' || subtype === 'Vazamento no hidrômetro', entrouEmCasa: respostas.dentro === 'Sim',
      });
      requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: comportamento() }));
      // o protocolo aparece já: antes ele esperava as fotos, e quem fechava a página no 3G ficava sem ele
      if (j.fotos_token && fotos.length) void enviarFotos(j.protocol, j.fotos_token, fotos);
      return;
    }
    enviando.current = false;
    setSt({ kind: 'idle' });
    const issues: { path: string; message: string }[] = j?.issues ?? [];
    if (issues.length) {
      const e: Errors = {};
      let target = step;
      let achou = false;
      for (const it of issues) {
        const name = it.path === 'lat' || it.path === 'lng' ? 'location' : it.path === 'neighborhood' ? (bairro === BAIRRO_OUTRO ? 'neighborhood_other' : 'bairro') : it.path;
        e[name] = it.message;
        const idx = name === 'location' ? 0 : steps.current.findIndex((s) => s?.querySelector(`[name="${name}"]`));
        if (idx >= 0) { target = Math.min(target, idx); achou = true; }
      }
      // erro sem campo na tela (ex.: dados do aparelho): sem isso o botão voltava e nada aparecia
      if (!achou) e.form = issues[0].message || 'Não foi possível enviar agora. Recarregue a página e tente de novo.';
      return showErrors(e, target);
    }
    // sem resposta, não dá para saber: o relato pode ter chegado. O envio tem marca, então repetir não duplica
    setErrors({ form: !r ? 'Não sabemos se chegou: a conexão caiu. Pode tocar em enviar de novo, não duplica.' : j?.error ?? 'Não foi possível enviar agora. Tente de novo em instantes.' });
  }

  if (st.kind === 'done' && st.area !== 'seguranca') {
    const X = AREAS[st.area];
    return (
      <div style={{ '--area': X.cor } as React.CSSProperties} className="card relative mt-10 overflow-hidden p-8 text-center md:p-12" role="status">
        <span className="relative mx-auto mb-5 block w-fit text-(--area-tinta)">
          <svg viewBox="0 0 24 24" className="desenha-ja size-14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle pathLength="1" cx="12" cy="12" r="9" /><path pathLength="1" d="m8 12.5 2.7 2.7L16 9.8" />
          </svg>
        </span>
        <p className="relative text-sm font-semibold text-(--area-tinta)">{st.published ? 'Relato publicado' : 'Relato recebido'} · {X.curto}</p>
        <p ref={protocoloRef} tabIndex={-1} className="relative mt-4 select-all whitespace-nowrap font-mono text-[clamp(1.25rem,7vw,2.25rem)] font-medium tracking-[0.04em] outline-none md:text-5xl">{st.protocol}</p>
        <p className="relative mx-auto mt-5 max-w-md text-sm leading-relaxed text-ink-muted">
          {st.published ? (st.soCasa ? `Em até 2 minutos ele entra no mapa da página de ${X.rotulo.toLowerCase()}, em ponto aproximado. Como é só a sua casa, fica fora das listas e do quadro do bairro.` : `Em até 2 minutos ele aparece na página de ${X.rotulo.toLowerCase()}.`) : ehDomiciliar(st.area, st.subtype) ? 'Este tipo não vai ao mapa: uma pessoa lê, e ele entra só no total do mês, para não apontar a casa de quem está doente.' : 'Uma pessoa lê antes de publicar. Pode sair com trechos cobertos, ou não sair se identificar alguém. Não há prazo garantido.'}{' '}
          {st.enviandoFotos && `${st.enviandoFotos} `}
          {st.fotos > 0 && `${st.fotos === 1 ? 'A foto chegou e aparece' : `As ${st.fotos} fotos chegaram e aparecem`} depois da moderação. `}
          {st.fotosFalhas > 0 && `${st.fotosFalhas} foto${st.fotosFalhas === 1 ? ' não foi' : 's não foram'} enviada${st.fotosFalhas === 1 ? '' : 's'}; o relato ficou sem ela${st.fotosFalhas === 1 ? '' : 's'}. `}
          {st.fotosMotivo && `${st.fotosMotivo} `}
          {st.published ? 'Guarde o protocolo: com ele você avisa quando for resolvido.' : 'Guarde o protocolo: com ele você acompanha e, depois de publicado, avisa quando resolverem.'}
          {st.repetirFotos && <button type="button" onClick={st.repetirFotos} className="mt-2 block w-full font-semibold underline underline-offset-4">Tentar enviar de novo</button>}
        </p>
        <div className="relative mt-8 flex flex-wrap justify-center gap-3">
          <button type="button" className="btn-secondary" onClick={() => copiar(st.protocol)}>
            {copied ? <><svg viewBox="0 0 24 24" className="desenha-ja size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path pathLength="1" d="m5 12.5 4.5 4.5L19 7.5" /></svg>Copiado</> : copiaFalhou ? 'Anote o número acima' : 'Copiar protocolo'}
          </button>
          <Link href="/protocolo" onClick={() => guardarProtocolo(st.protocol)} className="btn-secondary">Acompanhar</Link>
          <Link href={rotaDaArea(st.area)} className="btn-area">Ver {X.curto.toLowerCase()}</Link>
        </div>
        <section className="relative mt-10 border-t border-white/10 pt-8 text-left">
          <p className="text-sm font-semibold text-(--area-tinta)">Próximo passo</p>
          {/* quem disse que já se resolveu, ou que já avisou, lia "comunique o órgão" */}
          <h2 className="mt-2 text-xl font-semibold tracking-[-0.01em]">{st.jaResolveu ? 'Já se resolveu: fica como registro.' : st.comunicou ? 'Você já avisou. Guarde o protocolo do órgão.' : 'O relato não chega sozinho a quem resolve.'}</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            {st.jaResolveu ? 'Voltou a acontecer? Relate de novo: é assim que o que se repete aparece. Quem responde por isto:'
              : st.comunicou ? 'O Alerta Cariri mostra o problema para a cidade. Se não resolverem, cada um destes é um degrau acima:'
              : 'O Alerta Cariri mostra o problema para a cidade. Para ele entrar na fila de quem conserta, comunique o órgão e anote o protocolo dele. Se não resolverem, cada um destes é um degrau acima:'}
          </p>
          {st.soCasa && st.area === 'esgoto' && <p className="mt-3 text-sm leading-relaxed"><span className="font-semibold">Só na sua casa:</span> pode ser a instalação de dentro, e aí o conserto é por conta do morador (Res. ARIS-CE 13/2022, art. 20). Na ligação da casa com a rede, é com a Ambiental.</p>}
          {st.entrouEmCasa && <p className="mt-3 text-sm leading-relaxed"><span className="font-semibold">Entrou em casa:</span> evite contato com a água e a lama, e mantenha as crianças longe. Febre e dor muscular até 30 dias depois: procure um posto e conte que teve contato com essa água. <Link href="/esgoto" className="font-semibold underline underline-offset-4">Como limpar</Link></p>}
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {st.orgaos.slice(0, 4).map((o, i) => <OrgaoCartao key={o} id={o} destaque={i === 0 && st.area !== 'outros'} />)}
          </div>
          {!st.jaResolveu && <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {(st.area === 'agua' || st.area === 'esgoto') && <Link href={`${rotaDaArea(st.area)}#prazo`} className="inline-block font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2">Ver em que dia o prazo vence</Link>}
            {!st.comunicou && st.published && <Link href="/protocolo" onClick={() => guardarProtocolo(st.protocol)} className="inline-block font-semibold underline decoration-white/25 underline-offset-4 hover:decoration-current pointer-coarse:py-2">Avisou depois? Marque aqui</Link>}
          </p>}
        </section>
      </div>
    );
  }

  if (st.kind === 'done') {
    return (
      <div className="card relative mt-10 overflow-hidden p-8 text-center md:p-12" role="status">
        <span className="relative mx-auto mb-5 block w-fit text-accent">
          <svg viewBox="0 0 24 24" className="desenha-ja size-14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle pathLength="1" cx="12" cy="12" r="9" /><path pathLength="1" d="m8 12.5 2.7 2.7L16 9.8" />
          </svg>
        </span>
        <p className="relative text-sm font-semibold text-amber">{st.published ? 'Relato publicado' : 'Relato recebido'}</p>
        <p ref={protocoloRef} tabIndex={-1} className="relative mt-4 select-all whitespace-nowrap font-mono text-[clamp(1.25rem,7vw,2.25rem)] font-medium tracking-[0.04em] outline-none md:text-5xl">{st.protocol}</p>
        <p className="relative mx-auto mt-5 max-w-md text-sm leading-relaxed text-ink-muted">
          {st.published
            ? 'Seu relato já está no mapa, com localização generalizada e dados identificáveis mascarados. Guarde o protocolo para acompanhar.'
            : ehSensivel(st.category, st.subtype)
              ? 'Casos como este sempre passam por revisão humana antes de ir ao mapa, para proteger quem sofreu e quem relatou. Guarde o protocolo para acompanhar.'
              : 'Uma pessoa lê antes de publicar. Pode sair com trechos cobertos, ou não sair se identificar alguém. Não há prazo garantido. Guarde o protocolo: ele é a única forma de acompanhar um relato enviado sem conta.'}
        </p>
        <div className="relative mt-8 flex flex-wrap justify-center gap-3">
          <button type="button" className="btn-secondary" onClick={() => copiar(st.protocol)}>
            {copied ? <><svg viewBox="0 0 24 24" className="desenha-ja size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path pathLength="1" d="m5 12.5 4.5 4.5L19 7.5" /></svg>Copiado</> : copiaFalhou ? 'Anote o número acima' : 'Copiar protocolo'}
          </button>
          <Link href="/protocolo" onClick={() => guardarProtocolo(st.protocol)} className="btn-secondary">Acompanhar</Link>
          <Link href="/" className="btn-primary">Voltar ao mapa</Link>
        </div>
        <ProximoPasso category={st.category} subtype={st.subtype} boletim={st.boletim} />
      </div>
    );
  }

  const a11y = (name: string, hintId?: string) => ({
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${name}-erro` : hintId,
  });

  const avisoUltimo = ultimo && (
    <p className="mb-4 rounded-2xl border border-white/10 bg-white/[.03] px-4 py-3 text-sm">
      Seu último relato enviado nesta aba: <Link href="/protocolo" onClick={() => guardarProtocolo(ultimo)} className="font-semibold underline underline-offset-4">{ultimo}</Link>. Guarde esse número.
    </p>
  );
  if (!area) return <>{avisoUltimo && <div className="mt-8">{avisoUltimo}</div>}<EscolhaArea aoEscolher={escolherArea} /></>;

  return (
    <form
      onChange={() => { clearTimeout(esperaSalvar.current); esperaSalvar.current = setTimeout(() => salvarAgora.current(), 600); }}
      style={{ '--area': A!.cor } as React.CSSProperties}
      ref={formRef}
      onSubmit={onSubmit}
      onChangeCapture={(e) => { const name = (e.target as unknown as FieldEl).name; if (name && errors[name]) setErrors((prev) => { const n = { ...prev }; delete n[name]; return n; }); }}
      noValidate
      className="card mt-10 p-6 text-left md:p-9"
    >
      <div className="mb-6 flex items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 text-sm font-semibold">
          <IconeArea area={area} className="size-5 text-(--area-tinta)" />
          {A!.rotulo}
        </p>
        <button type="button" onClick={() => { if (!subtype && !pt && !cep || confirm('Trocar de área apaga o que você já preencheu. Continuar?')) escolherArea(null); }} className="text-xs font-semibold text-amber underline underline-offset-4">Trocar área</button>
      </div>
      {avisoUltimo}
      {recuperado && (
        <p role="status" className="mb-4 rounded-2xl border border-white/10 bg-white/[.03] px-4 py-3 text-sm">
          Recuperamos o que você tinha preenchido. As fotos precisam ser escolhidas de novo.{' '}
          <button type="button" onClick={() => { apagarRascunho(); location.reload(); }} className="font-semibold underline underline-offset-4">Começar de novo</button>
        </p>
      )}
      {/* a unidade só aparece no passo 1: sem isto, dava para publicar na unidade errada sem ver qual era */}
      {unidadeSel && step > 0 && (
        <p className="mb-4 text-sm">Sobre: <span className="font-semibold">{unidadeSel.nome}</span> · <button type="button" onClick={() => go(0)} className="text-xs font-semibold text-amber underline underline-offset-4">Trocar</button></p>
      )}
      <ol className="grid grid-cols-4 gap-2" aria-label="Etapas do relato">
        {PASSOS.map((s, i) => (
          <li key={s} aria-current={i === step ? 'step' : undefined}>
            {/* trilho com o preenchimento correndo da esquerda: a barra enche ao avançar */}
            <div className="h-1 overflow-hidden rounded-full bg-white/10">
              <div className={`h-full origin-left rounded-full bg-(--area) transition-transform duration-500 ease-out ${i <= step ? 'scale-x-100' : 'scale-x-0'}`} />
            </div>
            <span className={`mt-2 block truncate text-[0.6875rem] font-medium transition-colors ${i === step ? 'text-ink' : i < step ? 'text-(--area-tinta)' : 'text-ink-muted'}`}>
              {s}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-6 text-xs text-ink-muted">Passo {step + 1} de {STEPS.length}</p>

      {/* Passo 1 · Onde */}
      <div ref={(n) => { steps.current[0] = n; }} hidden={step !== 0} className={`mt-2 space-y-6 ${step === 0 ? entrada : ''}`}>
        <h2 tabIndex={-1} className="text-2xl font-bold tracking-[-0.02em] outline-none">{seg ? 'Onde aconteceu?' : area === 'saude' ? 'Em que unidade, ou onde?' : 'Onde é o problema?'}</h2>

        {area === 'saude' && (
          <div>
            <UnidadeSaude valor={unidade} aoEscolher={setUnidade} />
            {!unidade && <p className="mt-2 text-xs text-ink-muted">Não foi numa unidade da lista (transporte de paciente, por exemplo)? Informe o CEP abaixo.</p>}
          </div>
        )}

        {!comPonto && <>
        {!semCep && !unidadeSel && <Field id="cep" label="CEP do local" error={errors.cep} hint="Nesta fase só aceitamos CEPs do Crato. Não sabe o CEP exato? Use o da rua mais próxima; o ponto você ajusta no mapa.">
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              id="cep"
              name="cep"
              required
              maxLength={9}
              inputMode="numeric"
              autoComplete="off"
              value={cep}
              onChange={(e) => {
                const v = maskCep(e.target.value);
                setCep(v);
                buscaCep.current++; // resposta de uma busca antiga não vale mais
                setCepSt({ kind: 'idle' });
                if (v.replace(/\D/g, '').length === 8) lookupCep(v);
              }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); lookupCep(); } }}
              placeholder="63105-000"
              className="field !mt-0 w-44"
              {...a11y('cep', 'cep-dica')}
            />
            <button type="button" onClick={() => lookupCep()} disabled={cepSt.kind === 'loading'} className="btn-secondary !py-2.5 text-xs disabled:opacity-60">
              {cepSt.kind === 'loading' ? 'Buscando…' : 'Buscar'}
            </button>
          </div>
          {cepSt.kind === 'error' && <p role="alert" className="mt-2 text-xs font-medium text-accent">{cepSt.msg}</p>}
          {cepSt.kind === 'ok' && (
            <p className="mt-2 text-xs text-ink-muted" role="status">
              <span className="text-ok">✓ CEP do {cepSt.g.city}.</span>{' '}
              <span className="text-ink">{[cepSt.g.street, cepSt.g.neighborhood].filter(Boolean).join(', ')}</span>
              {cepSt.g.precision ? `. ${PRECISION_TEXT[cepSt.g.precision]}` : '. Endereço sem coordenadas. Toque no mapa para marcar o ponto.'}
            </p>
          )}
        </Field>}
        {/* sítio não tem CEP próprio, e o serviço de CEP pode estar fora: nada disso pode ser um beco sem saída */}
        {!unidadeSel && <label className="-mt-3 flex items-start gap-2 text-xs text-ink-muted">
          <input type="checkbox" checked={semCep} onChange={(e) => { setSemCep(e.target.checked); clearErr('cep'); }} className="mt-0.5 size-4 shrink-0 accent-(--area)" />
          <span>Não sei o CEP{semCep ? '. Escolha o bairro e marque o ponto no mapa; uma pessoa confere antes de publicar.' : ''}</span>
        </label>}

        {!unidadeSel && <div className="grid gap-5 sm:grid-cols-2">
          <Field id="city" label="Cidade" error={errors.city}>
            <select id="city" name="city" required className="field" value={city} onChange={(e) => { setCity(e.target.value as CityId); setView(null); }} {...a11y('city')}>
              {CITY_IDS.map((id) => (
                <option key={id} value={id} disabled={!CITIES[id].active}>{CITIES[id].label}{CITIES[id].active ? '' : ' · em breve'}</option>
              ))}
            </select>
          </Field>
          <Field id="bairro" label="Bairro ou localidade" error={errors.bairro} hint="Preenchido pelo CEP; ajuste se precisar.">
            <select id="bairro" name="bairro" required className="field" value={bairro} onChange={(e) => { setBairro(e.target.value); setView(null); }} {...a11y('bairro', 'bairro-dica')}>
              <option value="" disabled>Selecione</option>
              {BAIRROS.map((b) => <option key={b.name} value={b.name}>{b.name}</option>)}
              <option value={BAIRRO_OUTRO}>Outro lugar…</option>
            </select>
          </Field>
        </div>}
        {!unidadeSel && bairro === BAIRRO_OUTRO && (
          <Field id="neighborhood_other" label="Qual localidade?" error={errors.neighborhood_other}>
            <input id="neighborhood_other" name="neighborhood_other" required minLength={2} maxLength={80} className="field" value={otherName} onChange={(e) => setOtherName(e.target.value)} placeholder="Ex.: Sítio Lameiro, distrito de Santa Rosa" {...a11y('neighborhood_other')} />
          </Field>
        )}

        <div ref={mapBox} className=" rounded-2xl border border-white/10 bg-white/[0.03] p-4 md:p-5">
          <p className="text-sm font-medium">{unidadeSel ? 'Se puder, marque o lugar da unidade no mapa' : 'Ajuste o ponto no mapa'}</p>
          <p className="mb-3 mt-1.5 text-xs leading-relaxed text-ink-muted">
            Toque no local aproximado ou arraste o marcador. O ponto exato fica em base privada; o mapa público mostra só a área (~100 m).
          </p>
          {/* com a unidade escolhida, "estou no local" num sítio publicava o ponto da casa (25 unidades não têm ponto na lista) */}
          {!unidadeSel && <div className="mb-3 flex flex-wrap items-center gap-3">
            <button type="button" onClick={locate} disabled={geo.kind === 'loading'} className="btn-secondary !py-2.5 text-xs disabled:opacity-60">
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
              </svg>
              {geo.kind === 'loading' ? 'Localizando…' : 'Estou no local: usar minha localização'}
            </button>
            <span className="text-xs text-ink-muted">Computador, Android ou iPhone: o navegador pede permissão.</span>
          </div>}
          {geo.kind === 'error' && <p role="alert" className="mb-3 text-xs font-medium text-accent">{geo.msg}</p>}
          {geo.kind === 'ok' && (
            <p className="mb-3 text-xs text-ok" role="status">
              Localização obtida (precisão de ~{Math.round(geo.accuracy)} m). Arraste o marcador se precisar ajustar.
            </p>
          )}
          <div className={`overflow-hidden rounded-2xl border transition-colors ${errors.location ? 'border-accent' : 'border-white/10'}`}>
            <SemMapa aoFalhar={() => setMapaFalhou(true)} texto="Não deu para abrir o mapa agora. Toque em &quot;Estou no local&quot; ou escolha o bairro: o ponto vem daí.">
              <PickMap key={tema} center={mapCenter} zoom={mapZoom} point={pt} active={step === 0} onPick={(p) => { pontoPor.current = 'mapa'; setPt(p); clearErr('location'); }} />
            </SemMapa>
          </div>
          <p className={`mt-2 text-xs ${errors.location ? 'font-medium text-accent' : 'text-ink-muted'}`} aria-live="polite">
            {errors.location ?? (pt ? 'Ponto marcado. Arraste o marcador se precisar ajustar.' : pontoFinal ? 'O ponto vai ser o centro do bairro.' : 'Nenhum ponto marcado ainda.')}
          </p>
        </div>
        </>}
      </div>

      {/* Passo 2 · O que aconteceu */}
      <div ref={(n) => { steps.current[1] = n; }} hidden={step !== 1} className={`mt-2 space-y-6 ${step === 1 ? entrada : ''}`}>
        <h2 tabIndex={-1} className="text-2xl font-bold tracking-[-0.02em] outline-none">{seg ? 'O que aconteceu?' : 'Qual é o problema?'}</h2>
        <div>
          {/* um seletor só: com "Categoria" antes, "Falta de remédio" nem aparecia em "Tipo" e a dica pedia "o mais parecido" */}
          <input type="hidden" name="category" value={cat} />
          <Field id="subtype" label="Qual é o problema" error={errors.subtype} hint={legal ? `Referência jurídica: ${legal}. A administração pode reclassificar.` : seg ? 'Classificação preliminar; a administração pode reclassificar.' : 'Escolha o mais parecido; a administração pode ajustar.'}>
            <select id="subtype" name="subtype" required className="field" value={subtype} onChange={(e) => { setCat((e.target.selectedOptions[0].parentElement as HTMLElement).dataset.cat ?? cat); setSubtype(e.target.value); }} {...a11y('subtype', 'subtype-dica')}>
              <option value="" disabled>Selecione</option>
              {Object.entries(A!.categorias as Record<string, { label: string; subtypes: readonly { label: string; tela?: string }[] }>).map(([id, c]) => (
                <optgroup key={id} label={c.label} data-cat={id}>{c.subtypes.map((t) => <option key={t.label} value={t.label}>{t.tela ?? t.label}</option>)}</optgroup>
              ))}
            </select>
          </Field>
        </div>
        {!seg && <PerguntasArea area={area} tipo={subtype} respostas={respostas} aoMudar={(id, v) => setRespostas((r) => ({ ...r, [id]: v }))} erros={errors} />}
        <Field id="description" label={seg ? 'Descreva o fato' : 'Conte o que está acontecendo'} error={errors.description} hint={`Entre ${seg ? 20 : 10} e 2000 caracteres. Não escreva nome, telefone nem endereço: o site recusa.${seg ? ' Por segurança, este texto não fica guardado no aparelho: se recarregar a página, ele some.' : ''}${area === 'educacao' ? ' Escreva "uma criança", não "meu filho": o relato com parente vai para a moderação antes de sair.' : ''}`}>
          <textarea id="description" name="description" required minLength={seg ? 20 : 10} maxLength={2000} rows={seg ? 5 : 4} className="field" placeholder={seg ? 'O que você viu ou viveu, sem nomes, placas, endereços exatos ou dados de terceiros.' : 'O que está acontecendo, desde quando, como afeta quem mora ali. Sem nome de servidor, médico ou vizinho.'} onChange={(e) => setAparencia(seg ? descreveAparencia(e.target.value) : null)} {...a11y('description', 'description-dica')} />
        </Field>
        {seg && <p className="-mt-2 text-xs leading-relaxed text-ink-muted">Sabe quem foi ou a placa? Não escreva aqui. Denuncie ao <a href="tel:181" className="font-semibold underline underline-offset-4">181</a>, sem dizer seu nome, ou pelo WhatsApp (85) 3101-0181.</p>}
        {/* foto de porta, de medidor ou de ambulância desfaria o ponto a ~1 km */}
        {!seg && A!.fotos && !domiciliar && !daCasa && <FotosRelato fotos={fotos} aoMudar={setFotos} />}
        {/* Aviso, não bloqueio: o relato ainda pode ser enviado, mas passa por revisão humana. */}
        <p aria-live="polite" className={aparencia ? '-mt-2 rounded-2xl border border-amber/30 bg-amber/10 px-4 py-3 text-xs leading-relaxed text-ink-muted' : 'sr-only'}>
          {aparencia && (
            <>
              <span className="font-semibold text-amber">“{aparencia}”</span>: descreva o que a pessoa fez, não a cor da
              pele. Isso não ajuda a entender o fato e pode recair sobre quem não tem nada a ver. Com essa descrição, o
              relato passa por revisão antes de ir ao mapa.
            </>
          )}
        </p>

        {/* A regra tem que estar aqui, onde a pessoa escreve. Numa página que
            ninguém abre antes de relatar ela não evita um relato recusado. */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-xs font-semibold text-ink">Antes de continuar</p>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
            {seg
              ? 'Não escreva nada que identifique alguém: nome, apelido, endereço, placa ou telefone, nem de quem fez nem de quem sofreu. Você pode estar enganado, e acusar quem não fez nada causa um dano que não se desfaz.'
              : 'Relate o serviço, não a pessoa: nada de nome de médico, professor, servidor ou vizinho. O problema é o posto sem médico, não quem estava de plantão.'}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            <Link href="/regras" target="_blank" rel="noopener" className="text-amber underline underline-offset-4">Ver as regras do relato</Link>, com exemplo do
            que funciona e do que não funciona.
          </p>
        </div>
      </div>

      {/* Passo 3 · Quando */}
      <div ref={(n) => { steps.current[2] = n; }} hidden={step !== 2} className={`mt-2 space-y-6 ${step === 2 ? entrada : ''}`}>
        <h2 tabIndex={-1} className="text-2xl font-bold tracking-[-0.02em] outline-none">Quando foi?</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="occurred_on" label="Data" error={errors.occurred_on} hint={seg ? 'Digite ou escolha no calendário.' : FALTA_DAGUA.has(subtype) ? `Se ainda está faltando, escolha hoje. Até ${DIAS_SERVICO} dias atrás.` : `Digite ou escolha no calendário. Até ${DIAS_SERVICO} dias atrás.`}>
            <DatePicker id="occurred_on" name="occurred_on" value={occurredOn} onChange={(v) => { setOccurredOn(v); if (v) clearErr('occurred_on'); }} foraDoIntervalo={seg ? undefined : `Só os últimos ${DIAS_SERVICO} dias. Se o problema continua, use a data de hoje.`} min={seg ? '2020-01-01' : hojeNoCrato(-DIAS_SERVICO)} maxToday required {...a11y('occurred_on', 'occurred_on-dica')} />
            <span className="mt-2 flex gap-2">
              {([['Hoje', 0], ['Ontem', -1]] as const).map(([rotulo, d]) => <button key={rotulo} type="button" onClick={() => { setOccurredOn(hojeNoCrato(d)); clearErr('occurred_on'); }} className="rounded-full border border-white/12 bg-white/5 px-3 py-1 text-xs font-semibold hover:bg-white/10">{rotulo}</button>)}
            </span>
          </Field>
          {seg || semHora || soPeriodo ? (
            <Field id="period" label="Período do dia" error={errors.period}>
              <select id="period" name="period" required className="field" defaultValue="" {...a11y('period')}>
                <option value="" disabled>Selecione</option>
                {PERIOD_IDS.map((id) => <option key={id} value={id}>{PERIODS[id]}</option>)}
              </select>
            </Field>
          ) : (
            <Field id="hora" label={FALTA_DAGUA.has(subtype) ? 'A que horas você notou?' : 'Hora, mesmo aproximada'} error={errors.hora}>
              <input id="hora" name="hora" type="time" required defaultValue={horaDoLink} className="field" {...a11y('hora')} />
              <button type="button" onClick={() => { const h = steps.current[2]?.querySelector<HTMLInputElement>('[name="hora"]'); if (h) { preencher(h, horaNoCrato()); clearErr('hora'); } }} className="mt-2 rounded-full border border-white/12 bg-white/5 px-3 py-1 text-xs font-semibold hover:bg-white/10">Agora</button>
            </Field>
          )}
        </div>
        {!seg && (
          <>
            {!soPeriodo && <label className="-mt-2 flex items-center gap-2 text-xs text-ink-muted">
              <input type="checkbox" checked={semHora} onChange={(e) => setSemHora(e.target.checked)} className="size-4 accent-(--area)" />
              Não sei a hora, só o período do dia
            </label>}
            <fieldset>
              <legend className="text-sm font-medium">O problema continua? <span className="font-normal text-ink-muted">(opcional)</span></legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {([['sim', 'Sim, continua'], ['nao', 'Não, já se resolveu'], ['nao_sei', 'Não sei']] as const).map(([v, r]) => (
                  <label key={v} className="cursor-pointer rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-ink-muted transition-[background-color,color,border-color,transform] duration-200 active:scale-95 has-[:checked]:border-(--area) has-[:checked]:bg-(--area) has-[:checked]:font-semibold has-[:checked]:text-on-vivid has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-(--area)">
                    <input type="radio" name="ainda_acontece" value={v} className="sr-only" /> {r}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        )}
      </div>

      {/* Passo 4 · Você */}
      <div ref={(n) => { steps.current[3] = n; }} hidden={step !== 3} className={`mt-2 space-y-6 ${step === 3 ? entrada : ''}`}>
        <h2 tabIndex={-1} className="text-2xl font-bold tracking-[-0.02em] outline-none">{seg ? 'Sobre você' : 'Você e o órgão'}</h2>
        <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs leading-relaxed text-ink-muted">
          {sessionUser
            ? vincular
              ? <>Relatando com a conta <span className="text-ink">{sessionUser.email}</span>. O relato fica no seu histórico; o mapa nunca mostra quem relatou.</>
              : <>Este relato <span className="text-ink">não vai ficar na conta {sessionUser.email}</span>. Guarde o protocolo: é o único jeito de acompanhar.</>
            : <>Relato anônimo. Se quiser guardar o histórico dos seus relatos, <Link href="/entrar?next=/relatar" target="_blank" rel="noopener" className="text-amber underline underline-offset-4">entre</Link> ou <Link href="/cadastro" target="_blank" rel="noopener" className="text-amber underline underline-offset-4">crie uma conta</Link> (opcional).</>}
        </p>
        {sessionUser && (
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={vincular} onChange={(e) => setVincular(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-accent" />
            <span>
              Guardar este relato no histórico da minha conta
              <span className="mt-0.5 block text-xs text-ink-muted">Se outra pessoa usa este celular ou esta conta, deixe desmarcado.</span>
            </span>
          </label>
        )}
        <fieldset>
          <legend className="text-sm font-medium">{seg ? 'Sua relação com o fato' : 'Como isso chega até você?'}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {RELATION_IDS.map((id) => (
              <label key={id} className="cursor-pointer rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-ink-muted transition-[background-color,color,border-color,transform] duration-200 active:scale-95 has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:font-semibold has-[:checked]:text-on-accent has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-night">
                <input type="radio" name="relation" value={id} required className="sr-only" /> {seg ? RELATIONS[id] : RELACAO_SERVICO[id]}
              </label>
            ))}
          </div>
          {errors.relation && <p role="alert" className="mt-1.5 text-xs font-medium text-accent">{errors.relation}</p>}
        </fieldset>

        {!seg && <Comunicacao area={area} primeiro={orgaoDoRelato(area, { subtype, category: cat, detalhes: respostas })} erros={errors} />}

        {/* A resposta não aparece no mapa. Serve para medir quanto crime nunca
            chega à polícia — número que só um registro fora dela consegue ter. */}
        {seg && <fieldset>
          <legend className="text-sm font-medium">Houve boletim de ocorrência?</legend>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
            Esta resposta não vai para o mapa. Ela entra só na conta de quantos crimes nunca chegam à polícia.
            Não registrar não é problema nenhum aqui.
          </p>
          <div className="mt-3 space-y-2">
            {BOLETIM_IDS.map((id) => (
              <label
                key={id}
                className="flex cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 transition-colors has-[:checked]:border-accent/60 has-[:checked]:bg-accent/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent"
              >
                <input type="radio" name="police_report" value={id} required className="mt-0.5 size-4 shrink-0 accent-accent" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{BOLETIM[id].label}</span>
                  <span className="block text-xs leading-relaxed text-ink-muted">{BOLETIM[id].hint}</span>
                </span>
              </label>
            ))}
          </div>
          {errors.police_report && <p role="alert" className="mt-1.5 text-xs font-medium text-accent">{errors.police_report}</p>}
        </fieldset>}

        <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
        <label className="flex items-start gap-3 text-sm leading-relaxed text-ink-muted">
          <input
            type="checkbox" name="consent" required className="mt-1 size-4 rounded accent-accent"
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby={errors.consent ? 'consent-erro' : undefined}
          />
          <span>
            {seg
              ? 'Entendi que o relato é público e não substitui o boletim de ocorrência, que passa por checagem automática e pode ser removido pela administração,'
              : 'Entendi que o relato é público e não é enviado ao órgão responsável, que fotos só aparecem depois da moderação, que passa por checagem automática e pode ser removido pela administração,'} que não devo incluir dados que identifiquem pessoas, e que o site registra meu
            endereço de IP e informações do aparelho para apurar relatos falsos e abusos. Li os{' '}
            <Link href="/termos" target="_blank" rel="noopener" className="text-amber underline underline-offset-4">termos de uso</Link> e a{' '}
            <Link href="/privacidade" target="_blank" rel="noopener" className="text-amber underline underline-offset-4">política de privacidade</Link>.
          </span>
        </label>
        {errors.consent && <p id="consent-erro" role="alert" className="-mt-3 text-xs font-medium text-accent">Marque para continuar.</p>}
      </div>

      {errors.form && <p role="alert" className="mt-6 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3 text-sm">{errors.form}</p>}

      <div className="mt-10 flex items-center justify-between gap-3">
        <button type="button" onClick={voltarPasso} className={`btn-secondary ${step === 0 ? 'invisible' : ''}`}>Voltar</button>
        {step < STEPS.length - 1 ? (
          <button key="next" type="button" onClick={next} className={seg ? 'btn-primary' : 'btn-area'}>Continuar</button>
        ) : (
          <button key="submit" type="submit" disabled={st.kind === 'sending'} className={`${seg ? 'btn-primary' : 'btn-area'} disabled:opacity-60`}>
            {st.kind === 'sending' ? 'Enviando…' : 'Enviar relato'}
          </button>
        )}
      </div>
      {/* no 3G, "Enviando…" parado parece travado: a barra mostra que segue indo */}
      {st.kind === 'sending' && <div aria-hidden="true" className="progress relative mt-3 h-0.5 rounded-full" />}
    </form>
  );
}
