import { useId } from 'react';
import IconeArea from '../IconeArea';
import type { AreaId } from '@/lib/areas';

// Emblema do topo de cada área: uma cena pequena, desenhada, ligada ao assunto (sirene da
// ambulância, giroflex da polícia, livro abrindo, folhas ao vento). Áreas sem cena própria
// usam o pictograma com a animação dele. Decorativo: o título ao lado diz o que é.
// Cores: currentColor é a tinta da área; luzes de sirene têm cor própria (vermelho, azul).
export default function Emblema({ area, className = 'size-14' }: { area: AreaId; className?: string }) {
  const id = useId();
  if (area === 'saude' || area === 'seguranca') {
    const policia = area === 'seguranca';
    const corB = policia ? '#3B82F6' : 'color-mix(in srgb, var(--color-ink) 40%, #fff)';
    return (
      <svg viewBox="0 0 64 64" className={`emblema ${policia ? 'emblema-policia' : 'emblema-ambulancia'} ${className}`} aria-hidden="true">
        {/* brilho das luzes, atrás de tudo: gradiente que se apaga para fora (sem filtro de desfoque) */}
        <defs>
          <radialGradient id={`${id}a`}><stop offset="0" stopColor="#EF4444" /><stop offset="1" stopColor="#EF4444" stopOpacity="0" /></radialGradient>
          <radialGradient id={`${id}b`}><stop offset="0" style={{ stopColor: corB }} /><stop offset="1" style={{ stopColor: corB }} stopOpacity="0" /></radialGradient>
        </defs>
        <circle className="giro giro-a" cx="22" cy="10" r="15" fill={`url(#${id}a)`} />
        <circle className="giro giro-b" cx="42" cy="10" r="15" fill={`url(#${id}b)`} />
        {/* barra de luzes */}
        <rect x="12" y="3" width="40" height="14" rx="6" fill="currentColor" opacity=".22" />
        <rect className="lampada-a" x="14" y="5" width="17" height="10" rx="4.5" fill="#EF4444" />
        <rect className="lampada-b" x="33" y="5" width="17" height="10" rx="4.5" fill={policia ? '#3B82F6' : undefined} />
        {!policia && (
          // o som da sirene: arcos que saem dos dois lados
          <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path className="som som-1" d="M9 5.5a7 7 0 0 0 0 9" />
            <path className="som som-2" d="M5 2.5a12 12 0 0 0 0 15" />
            <path className="som som-1" d="M55 5.5a7 7 0 0 1 0 9" />
            <path className="som som-2" d="M59 2.5a12 12 0 0 1 0 15" />
          </g>
        )}
        {policia
          ? <path d="M32 21 18 26.5v10.2c0 8.4 5.8 15.6 14 18.3 8.2-2.7 14-9.9 14-18.3V26.5L32 21Z" fill="currentColor" />
          : <path d="M27 22h10v10h10v10H37v10H27V42H17V32h10V22Z" fill="currentColor" />}
      </svg>
    );
  }
  if (area === 'educacao') {
    const pagina = (lado: 1 | -1) => `M32 22C${32 + 8 * lado} 17 ${32 + 18 * lado} 17 ${32 + 25 * lado} 20V54C${32 + 18 * lado} 51 ${32 + 8 * lado} 51 32 56Z`;
    const linhas = (lado: 1 | -1) => [28, 34, 40, 46].map((y) => `M${32 + 6 * lado} ${y}C${32 + 11 * lado} ${y - 2} ${32 + 16 * lado} ${y - 2} ${32 + 20 * lado} ${y - 0.6}`).join('');
    return (
      <svg viewBox="0 0 64 64" className={`emblema emblema-livro ${className}`} aria-hidden="true">
        <g className="livro-esq"><path d={pagina(-1)} fill="currentColor" /><path d={linhas(-1)} stroke="var(--color-night)" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity=".45" /></g>
        <g className="livro-dir"><path d={pagina(1)} fill="currentColor" /><path d={linhas(1)} stroke="var(--color-night)" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity=".45" /></g>
        {/* a folha que vira, de um lado para o outro */}
        <path className="livro-folha" d={pagina(1)} fill="currentColor" stroke="var(--color-night)" strokeWidth="1.2" />
      </svg>
    );
  }
  return <IconeArea area={area} anima className={className} />;
}

// Brisa do Ambiente: folhas atravessando o topo da página, levadas pelo vento.
const FOLHAS = [
  { top: '18%', dur: '11s', delay: '0s', tam: 14 },
  { top: '42%', dur: '14s', delay: '-4s', tam: 10 },
  { top: '64%', dur: '12s', delay: '-8s', tam: 16 },
  { top: '30%', dur: '16s', delay: '-11s', tam: 9 },
  { top: '78%', dur: '13s', delay: '-2s', tam: 12 },
];
export function Brisa() {
  return (
    <div aria-hidden="true" className="brisa pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      {FOLHAS.map((f, i) => (
        <span key={i} className="folha-vento" style={{ top: f.top, animationDuration: f.dur, animationDelay: f.delay } as React.CSSProperties}>
          <svg viewBox="0 0 24 24" width={f.tam} height={f.tam} fill="currentColor"><path d="M20.5 3.5C11 3.5 4.6 8 4.6 14.6c0 1.4.3 2.6.8 3.7L3.3 20.4l1.4 1.4 2.1-2.1c1.1.6 2.3.9 3.7.9C17 20.6 21.4 14 20.5 3.5Z" /></svg>
        </span>
      ))}
    </div>
  );
}
