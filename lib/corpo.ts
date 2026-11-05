// Corpo JSON com teto de tamanho medido pela própria rota. O middleware só confere o
// content-length declarado; pedido sem ele (chunked) passava sem limite até aqui.
export async function lerJson(req: Request, limite = 64_000): Promise<unknown> {
  const texto = await req.text().catch(() => '');
  if (texto.length > limite) return null;
  // byte nulo não existe em texto de verdade e o Postgres recusa: virava erro 500 em vez de "dados inválidos"
  if (texto.includes('\\u0000') || texto.includes('\0')) return null;
  try { return JSON.parse(texto); } catch { return null; }
}
