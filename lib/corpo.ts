// Corpo JSON com teto de tamanho medido pela própria rota. O middleware só confere o
// content-length declarado; pedido sem ele (chunked) passava sem limite até aqui.
export async function lerJson(req: Request, limite = 64_000): Promise<unknown> {
  const texto = await req.text().catch(() => '');
  if (texto.length > limite) return null;
  try { return JSON.parse(texto); } catch { return null; }
}
