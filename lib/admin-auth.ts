import { NextResponse } from 'next/server';
import { currentUser } from './auth';
import { sql } from './db';

export type Admin = { id: string; email: string };

// Usuário logado no Supabase que também está na tabela admins.
export async function currentAdmin(): Promise<Admin | null> {
  const user = await currentUser();
  if (!user) return null;
  const rows = await sql`select 1 from admins where user_id = ${user.id}`;
  return rows.length ? { id: user.id, email: user.email } : null;
}

export async function requireAdmin() {
  const user = await currentUser();
  if (!user) return { response: NextResponse.json({ error: 'Entre na sua conta para continuar.' }, { status: 401 }) };
  const rows = await sql`select 1 from admins where user_id = ${user.id}`;
  // logado, mas sem permissão: 403, e não 401 ("sessão expirou" confundia quem perdeu o acesso)
  return rows.length ? { admin: { id: user.id, email: user.email } } : { response: NextResponse.json({ error: 'Acesso restrito à administração.' }, { status: 403 }) };
}

export async function requireUser() {
  const user = await currentUser();
  return user ? { user } : { response: NextResponse.json({ error: 'Entre na sua conta para continuar.' }, { status: 401 }) };
}
