import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { veioDoLinkDoEmail } from '@/lib/sessao';

// Quem está logado, para o navegador (que não lê mais o cookie da sessão).
export async function GET() {
  const u = await currentUser();
  return NextResponse.json(
    { usuario: u ? { id: u.id, email: u.email, name: u.name } : null, recuperacao: u ? await veioDoLinkDoEmail() : false },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
