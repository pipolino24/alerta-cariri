// Rolagem suave, menos para quem pediu ao sistema para reduzir movimento. O CSS
// (scroll-behavior) não vale quando o JavaScript pede 'smooth' explicitamente.
export const comportamento = (): ScrollBehavior =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
