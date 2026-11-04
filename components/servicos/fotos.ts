// Só no navegador.
// Foto em tela cheia, por cima de tudo: setas trocam, Esc ou toque fora fecha.
export function abrirFotos(ids: string[], inicio: number) {
  const volta = document.activeElement as HTMLElement | null;
  let i = inicio;
  const o = document.createElement('div');
  // aberto da página da noite (Iluminação), fica escuro também no tema claro, como a página
  o.className = volta?.closest('.noite') ? 'foto-luz noite' : 'foto-luz';
  o.setAttribute('role', 'dialog');
  o.setAttribute('aria-modal', 'true');
  o.setAttribute('aria-label', 'Fotos do relato');
  o.innerHTML =
    `<img alt="">` +
    `<button type="button" class="foto-luz-bt foto-luz-fechar" aria-label="Fechar">×</button>` +
    (ids.length > 1 ? `<button type="button" class="foto-luz-bt foto-luz-ant" aria-label="Foto anterior">‹</button><button type="button" class="foto-luz-bt foto-luz-prox" aria-label="Próxima foto">›</button>` : '') +
    `<p class="foto-luz-n" aria-live="polite"></p>`;
  const img = o.querySelector('img')!;
  const mostrar = () => {
    img.src = `/api/fotos/${encodeURIComponent(ids[i])}`;
    img.alt = `Foto ${i + 1} de ${ids.length} enviada com o relato`;
    o.querySelector('.foto-luz-n')!.textContent = `${i + 1} / ${ids.length} · foto enviada por morador e aprovada pela moderação`;
  };
  const fechar = () => { o.remove(); document.removeEventListener('keydown', tecla); removeEventListener('popstate', fechar); volta?.focus?.(); };
  // O "voltar" do Android fecha a foto, não sai da página: abrir empurra um passo no histórico (o mesmo
  // endereço, com o estado do Next) e fechar pelo × ou Esc volta esse passo; o popstate fecha.
  let empurrou = false;
  const pedirFechar = () => (empurrou ? history.back() : fechar());
  const andar = (d: number) => { i = (i + d + ids.length) % ids.length; mostrar(); };
  const tecla = (e: KeyboardEvent) => {
    if (e.key === 'Escape') pedirFechar();
    else if (e.key === 'ArrowRight') andar(1);
    else if (e.key === 'ArrowLeft') andar(-1);
    else if (e.key === 'Tab') {
      // o foco circula pelos botões do visualizador (fechar, anterior, próxima)
      e.preventDefault();
      const bts = [...o.querySelectorAll<HTMLElement>('button')];
      const i = bts.indexOf(document.activeElement as HTMLElement);
      bts[(i + (e.shiftKey ? -1 : 1) + bts.length) % bts.length]?.focus();
    }
  };
  o.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.classList.contains('foto-luz-ant')) andar(-1);
    else if (t.classList.contains('foto-luz-prox')) andar(1);
    else if (t !== img) pedirFechar();
  });
  document.addEventListener('keydown', tecla);
  try { history.pushState(history.state, ''); empurrou = true; } catch { /* sem histórico: fecha direto */ }
  addEventListener('popstate', fechar);
  mostrar();
  document.body.append(o);
  (o.querySelector('.foto-luz-fechar') as HTMLElement).focus();
}

