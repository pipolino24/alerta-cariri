import type { Metadata } from 'next';
import SignupForm from '@/components/SignupForm';

export const metadata: Metadata = { title: 'Criar conta' };

export default function Page() {
  return (
    <div className="grade rise mx-auto max-w-sm px-5 pb-24 pt-16">
      <p className="eyebrow">Sua conta</p>
      <h1 className="mt-3 text-3xl font-bold tracking-[-0.02em]">Criar conta.</h1>
      <p className="mt-3 text-sm leading-relaxed text-ink-muted">Guarde o histórico dos seus relatos e acompanhe cada um deles.</p>
      <SignupForm />
    </div>
  );
}
