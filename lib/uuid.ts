// Confere o formato antes de mandar para o banco. Um id torto no `where id = ...`
// estoura "invalid input syntax for type uuid" e vira 500 no log em vez de 400.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ehUuid = (v: string) => UUID.test(v);

// Os protocolos de 8 caracteres, de antes, continuam valendo (ver newProtocol).
export const FORMATO_PROTOCOLO = /^AC-[0-9A-F]{8}(?:[0-9A-F]{4})?$/;
