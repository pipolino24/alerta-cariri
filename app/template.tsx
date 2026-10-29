// Transição suave entre páginas (remonta a cada navegação).
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
