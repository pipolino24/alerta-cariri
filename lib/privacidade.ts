import { z } from 'zod';

z.config(z.locales.ptBR());

// Direitos do titular (LGPD, art. 18). O rótulo é o que a pessoa lê no formulário.
export const PEDIDOS = {
  acesso: {
    label: 'Ver meus dados',
    hint: 'Receber tudo o que guardamos sobre você.',
  },
  correcao: {
    label: 'Corrigir um dado',
    hint: 'Algo está errado ou desatualizado.',
  },
  exclusao: {
    label: 'Apagar meus dados',
    hint: 'Tirar um relato do ar ou encerrar sua conta.',
  },
  portabilidade: {
    label: 'Levar meus dados',
    hint: 'Receber em arquivo, para usar em outro lugar.',
  },
  revogacao: {
    label: 'Retirar meu consentimento',
    hint: 'Deixar de autorizar o uso dos dados opcionais.',
  },
  outro: {
    label: 'Outro assunto',
    hint: 'Dúvida ou reclamação sobre privacidade.',
  },
} as const;

export type PedidoId = keyof typeof PEDIDOS;
export const PEDIDO_IDS = Object.keys(PEDIDOS) as [PedidoId, ...PedidoId[]];

export const pedidoInput = z.object({
  kind: z.enum(PEDIDO_IDS),
  email: z.email('Informe um e-mail válido para podermos responder.').max(160),
  // Protocolo do relato, quando o pedido é sobre um relato específico.
  protocol: z.string().trim().max(20).optional().default(''),
  message: z.string().trim().max(2000).optional().default(''),
  website: z.string().max(0).optional(), // isca anti-robô
});
