import { AREAS, type AreaId } from '@/lib/areas';

// Pictograma de cada área, cheio como placa de sinalização: mesmo grid de 24, sem traço
// fino genérico. A metáfora é do assunto (tampa de bueiro, poste, cone de obra).
// anima: toca a animação própria da área ao aparecer (a gota cai, o poste acende…);
// sem ela, a animação toca no hover de um item .item-area (seletor, listas de áreas).
export default function IconeArea({ area, className = 'size-5', anima = false }: { area: AreaId; className?: string; anima?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`${anima ? 'glifo-anima ' : ''}${className}`} data-glifo={area} fill="currentColor" fillRule="evenodd" clipRule="evenodd" aria-hidden="true">
      <path d={AREAS[area].icone} />
    </svg>
  );
}
