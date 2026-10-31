import { z } from 'zod';
import { PEDIDO_IDS } from './privacidade';

z.config(z.locales.ptBR());

// Validação do pedido de privacidade. Só servidor: fica fora de lib/privacidade.ts
// para o zod não ir para o navegador junto com os rótulos do formulário.
export const pedidoInput = z.object({
  kind: z.enum(PEDIDO_IDS),
  email: z.email('Informe um e-mail válido para podermos responder.').max(160),
  // Protocolo do relato, quando o pedido é sobre um relato específico.
  protocol: z.string().trim().max(20).optional().default(''),
  message: z.string().trim().max(2000).optional().default(''),
  website: z.string().max(0).optional(), // isca anti-robô
});
