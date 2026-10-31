import type { Metadata } from 'next';
import LoginForm from '@/components/LoginForm';

export const metadata: Metadata = { title: 'Entrar' };

export default function Page() {
  return (
    <div className="grade rise mx-auto max-w-sm px-5 pb-24 pt-16">
      <p className="eyebrow">Sua conta</p>
      <h1 className="mt-3 text-3xl font-bold tracking-[-0.02em]">Entrar.</h1>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">Com uma conta você acompanha o histórico dos seus relatos. Relatar continua possível sem conta.</p>
      <LoginForm />
    </div>
  );
}
