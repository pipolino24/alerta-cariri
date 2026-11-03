import { ImageResponse } from 'next/og';
import { AREAS, type AreaId } from './areas';

// Prévia do link (WhatsApp, redes) de cada página: o mesmo desenho dela. Fio na cor da área no topo, o
// pictograma, o título da página (sem a animação) e a frase do que cabe ali. Sem radar, grade nem brilho.
export const OG_TITULO: Record<AreaId, string> = {
  seguranca: 'O que acontece nas ruas do Crato.',
  agua: 'Tem água na sua rua?',
  esgoto: 'Esgoto na rua não é normal.',
  saude: 'Seu posto está funcionando?',
  ruas: 'Buraco não é paisagem.',
  iluminacao: 'A rua apagou?',
  limpeza: 'O lixo passou na sua rua?',
  obras: 'Obra parada também é dinheiro público.',
  educacao: 'Escola é direito. Falta não é rotina.',
  ambiente: 'O verde do Crato também se relata.',
  outros: 'Serviço público que não funcionou.',
};

// Fonte da marca, baixada uma vez e reaproveitada. Se o download falhar, sai a fonte padrão em vez
// de derrubar a imagem.
async function fonte(peso: 500 | 800) {
  'use cache';
  try {
    const r = await fetch(`https://cdn.jsdelivr.net/fontsource/fonts/montserrat@latest/latin-${peso}-normal.woff`);
    return r.ok ? await r.arrayBuffer() : null;
  } catch {
    return null;
  }
}

// O desenho comum: área (cor, pictograma, título, frase) ou o site todo.
async function desenho({ cor, icone, titulo, frase, rodape }: { cor: string; icone: React.ReactNode; titulo: string; frase: string; rodape: string }) {
  const [forte, normal] = await Promise.all([fonte(800), fonte(500)]);
  const fontes = [
    ...(forte ? [{ name: 'Montserrat', data: forte, weight: 800 as const, style: 'normal' as const }] : []),
    ...(normal ? [{ name: 'Montserrat', data: normal, weight: 500 as const, style: 'normal' as const }] : []),
  ];
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#0B0E12', color: '#F2F4F6', fontFamily: fontes.length ? 'Montserrat' : 'sans-serif' }}>
        <div style={{ display: 'flex', height: 14, background: cor }} />
        <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'space-between', padding: '60px 88px 64px' }}>
          {icone}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div style={{ display: 'flex', fontSize: 74, fontWeight: 800, lineHeight: 1.04, letterSpacing: -2.5, maxWidth: 1000 }}>{titulo}</div>
            <div style={{ display: 'flex', fontSize: 30, fontWeight: 500, lineHeight: 1.3, color: '#8A939C', maxWidth: 980 }}>{frase}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 26 }}>
            <div style={{ display: 'flex', fontWeight: 800, letterSpacing: 1 }}><span style={{ color: '#FF5A3D' }}>A</span>LERTA CARIRI</div>
            <div style={{ display: 'flex', fontWeight: 500, color: '#8A939C' }}>{rodape}</div>
          </div>
        </div>
      </div>
    ),
    // lista vazia derruba o Satori ("No fonts are loaded"): sem fonte baixada, vai a padrão
    { width: 1200, height: 630, fonts: fontes.length ? fontes : undefined },
  );
}

export async function imagemDaArea(area: AreaId) {
  const A = AREAS[area];
  return desenho({
    cor: A.cor, titulo: OG_TITULO[area], frase: A.frase, rodape: `Crato · ${A.curto} · relatos da comunidade`,
    icone: <svg width="112" height="112" viewBox="0 0 24 24"><path d={A.icone} fill={A.cor} fillRule="evenodd" clipRule="evenodd" /></svg>,
  });
}

// O site todo (páginas sem imagem própria): o pino da marca e todas as áreas
export async function imagemDoSite() {
  return desenho({
    cor: '#FF5A3D', titulo: 'O Crato relatado por quem mora aqui.', rodape: 'Crato · relatos da comunidade',
    frase: 'Segurança, água, esgoto, saúde, ruas, iluminação, lixo, obras, escolas e meio ambiente, num mapa só.',
    icone: (
      <svg width="112" height="112" viewBox="0 0 32 32">
        <path d="M12.5 3.5a8.5 8.5 0 0 0-8.5 8.5c0 6.3 8.5 16.5 8.5 16.5S21 18.3 21 12a8.5 8.5 0 0 0-8.5-8.5Z" fill="none" stroke="#F2F4F6" strokeWidth="2.6" strokeLinejoin="round" />
        <circle cx="12.5" cy="12" r="3.2" fill="#FF5A3D" />
        <path d="M21.5 6.5a7 7 0 0 1 4 4" fill="none" stroke="#FF5A3D" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M23.5 2.5a11.5 11.5 0 0 1 6 6" fill="none" stroke="#FF5A3D" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
    ),
  });
}
