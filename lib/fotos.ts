import sharp from 'sharp';

// Só JPG, PNG e WEBP pelos primeiros bytes do arquivo: SVG, TIFF, GIF e afins nunca chegam
// ao sharp, mesmo vindo com Content-Type de JPEG. (Bloquear os leitores no sharp valia para
// o processo inteiro e quebrava o ícone do site gerado no build.)
export const formatoAceito = (b: Buffer) =>
  (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) ||
  (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') ||
  (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP');

// Fotos dos relatos de serviço público. O navegador já reduz e tira o EXIF, mas o
// servidor não confia: decodifica de novo, gira pela orientação, limita o tamanho e
// regrava em JPEG. O sharp não copia metadado nenhum (GPS, aparelho, data).
export const MAX_BYTES = 2_000_000; // por foto, depois de reduzida no navegador
export const MAX_POR_RELATO = 4;
export const MAX_POR_DIA = 40; // por conexão: muita gente divide o mesmo IP, e o TETO_BANCO segura o abuso
export const TETO_BANCO = 200 * 1024 * 1024; // disjuntor: acima disso, o campo de fotos some
export const TIPOS_ACEITOS = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function reprocessar(entrada: Buffer) {
  if (!formatoAceito(entrada)) throw new Error('formato');
  const { data, info } = await sharp(entrada, { limitInputPixels: 40_000_000, failOn: 'error' })
    .rotate()
    .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#fff' }) // PNG transparente não vira preto no JPEG
    .jpeg({ quality: 80, mozjpeg: true })
    .timeout({ seconds: 5 })
    .toBuffer({ resolveWithObject: true });
  const hash = Buffer.from(await crypto.subtle.digest('SHA-256', data)).toString('hex');
  return { dados: data, largura: info.width, altura: info.height, bytes: data.length, hash };
}

export const sha256Texto = async (t: string) =>
  Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))).toString('hex');
