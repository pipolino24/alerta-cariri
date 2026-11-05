import Link from 'next/link';

// Renderiza a marcação mínima das respostas: **negrito** e [rótulo](/link).
export default function Texto({ t, aoNavegar }: { t: string; aoNavegar?: () => void }) {
  const partes = t.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return (
    <>
      {partes.map((p, i) => {
        const negrito = p.match(/^\*\*([^*]+)\*\*$/);
        if (negrito) return <strong key={i} className="font-semibold text-ink">{negrito[1]}</strong>;
        const link = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        if (link) {
          // já no mapa, o link do tour não navega (o Next só trocaria o hash): começa direto
          const clique = (e: React.MouseEvent) => {
            aoNavegar?.();
            if (link[2] === '/#tour' && location.pathname === '/') { e.preventDefault(); window.dispatchEvent(new Event('ac:tour')); }
          };
          return <Link key={i} href={link[2]} onClick={clique} className="font-medium text-amber underline underline-offset-4">{link[1]}</Link>;
        }
        return p;
      })}
    </>
  );
}
