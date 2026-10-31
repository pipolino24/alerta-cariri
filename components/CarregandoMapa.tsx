// Tela enquanto o mapa carrega: radar girando sobre a grade, com o texto do instrumento.
// Sem estado: serve de "loading" do import dinâmico e de cobertura até o mapa desenhar.
export default function CarregandoMapa({ className = '', texto = 'Inicializando mapa' }: { className?: string; texto?: string }) {
  return (
    <div role="status" aria-label="Carregando mapa" className={`grade pointer-events-none absolute inset-0 grid place-items-center bg-surface ${className}`}>
      <div className="flex flex-col items-center gap-5">
        <div aria-hidden="true" className="radar-disco" />
        <p aria-hidden="true" className="rotulo cursor-pisca">{texto}</p>
      </div>
    </div>
  );
}
