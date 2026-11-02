// Tela enquanto o mapa carrega: um fundo que respira devagar e o aviso em texto.
// Sem estado: serve de "loading" do import dinâmico e de cobertura até o mapa desenhar.
export default function CarregandoMapa({ className = '', texto = 'Carregando o mapa' }: { className?: string; texto?: string }) {
  return (
    <div role="status" aria-label="Carregando mapa" className={`shimmer pointer-events-none absolute inset-0 grid place-items-center bg-surface ${className}`}>
      <p className="text-sm text-ink-muted">{texto}…</p>
    </div>
  );
}
