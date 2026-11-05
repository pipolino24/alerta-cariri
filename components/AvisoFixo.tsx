import { CITY } from '@/lib/cities';
import { DEMONSTRACAO_NO_AR } from '@/lib/demonstracao';

// Aviso permanente, visível em todas as páginas, no computador e no celular.
// Não é dispensável: o site publica relatos e precisa deixar claro o que ele não é.
// Enquanto os AC-DEMO estiverem no ar (lib/demonstracao.ts), os números não são reais, e o aviso diz isso.
// No papel o cabeçalho some, e a folha ia sem o aviso: um boletim ou documento com relato inventado não pode chegar a um órgão.
export function AvisoNoPapel() {
  if (!DEMONSTRACAO_NO_AR) return null;
  return <p className="mb-4 hidden border border-black p-2 text-center text-xs font-semibold print:block">Versão de teste: os relatos desta folha são de demonstração, não aconteceram. Não entregue a nenhum órgão.</p>;
}

export default function AvisoFixo() {
  return (
    <div className="border-b border-amber/20 bg-amber/10 px-4 py-2 text-[0.6875rem] leading-snug text-ink-muted sm:px-5 sm:text-xs baixo:py-1">
      {/* Celular em pé: a mensagem enxuta, para sobrar altura para o mapa. */}
      {/* celular deitado e zoom alto: uma linha só. Cortada no fim, sumia justo o 190 */}
      <p className="hidden truncate text-center baixo:block">
        {DEMONSTRACAO_NO_AR ? <>Relatos de <span className="font-semibold text-ink">demonstração</span>.</> : 'Relato não chega à polícia.'} Emergência: <span className="font-semibold text-ink">190</span>, <span className="font-semibold text-ink">192</span>.
      </p>
      <p className="hidden text-center max-sm:block baixo:hidden">
        {DEMONSTRACAO_NO_AR && <>Versão de teste: os relatos de agora são de <span className="font-semibold text-ink">demonstração</span>. </>}O relato não chega à polícia nem à Prefeitura. Emergência: <span className="font-semibold text-ink">190</span> (polícia), <span className="font-semibold text-ink">192</span> (SAMU).
      </p>
      <p className="mx-auto max-w-5xl text-center max-sm:hidden baixo:hidden">
        {DEMONSTRACAO_NO_AR && <>Versão de teste, só no {CITY.label}: os relatos de agora são de <span className="font-semibold text-ink">demonstração</span>, não aconteceram. </>}O relato é público e <span className="font-semibold text-ink">não chega à polícia nem à
        Prefeitura</span>: crime se registra na Polícia Civil, e em emergência ligue <span className="font-semibold text-ink">190</span> (polícia) ou <span className="font-semibold text-ink">192</span> (SAMU).
      </p>
    </div>
  );
}
