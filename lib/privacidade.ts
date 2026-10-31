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
