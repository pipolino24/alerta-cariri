// Motivos de denúncia de um relato publicado (botão "Reportar" no mapa).
export const FLAG_REASONS = {
  identifica_pessoa: 'Identifica alguém (nome, placa, endereço, foto)',
  falso: 'Parece falso ou inventado',
  ofensivo: 'Ofensivo ou discriminatório',
  nao_e_ocorrencia: 'Não é uma ocorrência',
  duplicado: 'Repetido',
  outro: 'Outro motivo',
} as const;
export type FlagReason = keyof typeof FLAG_REASONS;
export const FLAG_REASON_IDS = Object.keys(FLAG_REASONS) as FlagReason[];
