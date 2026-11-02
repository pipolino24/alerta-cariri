import { ImageResponse } from 'next/og';

export const alt = 'Alerta Cariri: o que acontece no Crato, relatado por quem mora aqui';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Pontos de relato espalhados pelo radar, nas cores das categorias do mapa.
const PONTOS: [number, number, string][] = [
  [868, 236, '#E4AF61'], [948, 300, '#FF5A3D'], [902, 392, '#5DADE2'], [1010, 250, '#E4AF61'],
  [820, 330, '#7BD389'], [980, 420, '#FF6F9C'], [1060, 350, '#E4AF61'], [760, 270, '#C77DFF'],
  [930, 180, '#2EC4B6'], [1090, 230, '#E4AF61'], [840, 460, '#E4AF61'], [1020, 500, '#C9D1D9'],
];

// Fontes da marca, baixadas uma vez no build (a imagem é estática). Se o download falhar,
// a imagem sai com a fonte padrão em vez de derrubar o build.
async function fonte(url: string) {
  'use cache'; // baixa uma vez e reaproveita entre pedidos
  try {
    const r = await fetch(url);
    return r.ok ? await r.arrayBuffer() : null;
  } catch {
    return null;
  }
}

// Imagem de compartilhamento (WhatsApp, redes): a mesma "sala de monitoramento" do site —
// grade, radar centrado no Crato, pontos de relato e a marca.
export default async function Image() {
  const [titulo, mono] = [
    await fonte('https://cdn.jsdelivr.net/fontsource/fonts/montserrat@latest/latin-800-normal.woff'),
    await fonte('https://cdn.jsdelivr.net/fontsource/fonts/jetbrains-mono@latest/latin-500-normal.woff'),
  ];
  const linhas = Array.from({ length: 20 }, (_, i) => i * 64);
  const fontes = [
    ...(titulo ? [{ name: 'Montserrat', data: titulo, weight: 800 as const, style: 'normal' as const }] : []),
    ...(mono ? [{ name: 'JetBrains Mono', data: mono, weight: 500 as const, style: 'normal' as const }] : []),
  ];
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: '#0B0E12', color: '#F2F4F6', fontFamily: titulo ? 'Montserrat' : 'sans-serif' }}>
        {/* brilho e grade */}
        {/* o Satori não entende "inset": sem top/left/right/bottom o brilho tinha tamanho zero */}
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', background: 'radial-gradient(55% 75% at 78% 50%, rgba(255,90,61,0.22), rgba(11,14,18,0) 70%)' }} />
        <svg width="1200" height="630" viewBox="0 0 1200 630" style={{ position: 'absolute', top: 0, left: 0 }}>
          {linhas.map((x) => <line key={`v${x}`} x1={x} y1="0" x2={x} y2="630" stroke="rgba(255,255,255,0.045)" strokeWidth="1" />)}
          {linhas.slice(0, 11).map((y) => <line key={`h${y}`} x1="0" y1={y} x2="1200" y2={y} stroke="rgba(255,255,255,0.045)" strokeWidth="1" />)}
          {/* radar: anéis, cruz de mira e a varredura */}
          {[70, 140, 210, 280].map((r, i) => (
            <circle key={r} cx="925" cy="335" r={r} fill="none" stroke="#FF5A3D" strokeOpacity={0.5 - i * 0.1} strokeWidth="1.5" />
          ))}
          <line x1="925" y1="45" x2="925" y2="625" stroke="rgba(255,90,61,0.18)" strokeWidth="1" />
          <line x1="635" y1="335" x2="1200" y2="335" stroke="rgba(255,90,61,0.18)" strokeWidth="1" />
          <path d="M925 335 L1170 220 A280 280 0 0 1 1205 335 Z" fill="rgba(255,90,61,0.16)" />
          {PONTOS.map(([x, y, c]) => (
            <g key={`${x}${y}`}>
              <circle cx={x} cy={y} r="13" fill={c} fillOpacity="0.18" />
              <circle cx={x} cy={y} r="6" fill={c} stroke="#0B0E12" strokeWidth="2" />
            </g>
          ))}
          {/* cantos de mira */}
          <path d="M40 40 h40 M40 40 v40 M1160 40 h-40 M1160 40 v40 M40 590 h40 M40 590 v-40 M1160 590 h-40 M1160 590 v-40" stroke="#FF5A3D" strokeOpacity="0.7" strokeWidth="2" fill="none" />
        </svg>

        {/* texto */}
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '78px 0 78px 88px', width: 640 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
            <svg width="64" height="64" viewBox="0 0 32 32">
              <path d="M12.5 3.5a8.5 8.5 0 0 0-8.5 8.5c0 6.3 8.5 16.5 8.5 16.5S21 18.3 21 12a8.5 8.5 0 0 0-8.5-8.5Z" fill="none" stroke="#F2F4F6" strokeWidth="2.6" strokeLinejoin="round" />
              <circle cx="12.5" cy="12" r="3.2" fill="#FF5A3D" />
              <path d="M21.5 6.5a7 7 0 0 1 4 4" fill="none" stroke="#FF5A3D" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M23.5 2.5a11.5 11.5 0 0 1 6 6" fill="none" stroke="#FF5A3D" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', fontSize: 34, fontWeight: 800, letterSpacing: -0.5 }}>
                <span style={{ color: '#FF5A3D' }}>A</span>LERTA
              </div>
              <div style={{ fontSize: 15, letterSpacing: 9, marginTop: 2, fontFamily: mono ? 'JetBrains Mono' : 'monospace' }}>CARIRI</div>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
            <div style={{ fontSize: 64, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>Mapa colaborativo por um Cariri mais seguro.</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 18, letterSpacing: 2, color: '#8A939C', fontFamily: mono ? 'JetBrains Mono' : 'monospace' }}>
              <div style={{ width: 10, height: 10, borderRadius: 999, background: '#FF5A3D' }} />
              CRATO · RELATOS DA COMUNIDADE · BETA
            </div>
          </div>
        </div>
      </div>
    ),
    // lista vazia derruba o Satori ("No fonts are loaded"): sem fonte baixada, vai a padrão
    { ...size, fonts: fontes.length ? fontes : undefined },
  );
}
