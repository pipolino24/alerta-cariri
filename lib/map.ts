import type { LngLatBoundsLike, Map as MLMap } from 'maplibre-gl';

export const MAP_STYLE = 'https://tiles.openfreemap.org/styles/dark';
// Estilo do mapa conforme o tema da página.
export const estiloMapa = (claro: boolean) => (claro ? 'https://tiles.openfreemap.org/styles/positron' : MAP_STYLE);

// Região do Cariri: o usuário não consegue arrastar o mapa para fora daqui.
export const CARIRI_BOUNDS: LngLatBoundsLike = [
  [-39.95, -7.75],
  [-38.85, -6.75],
];

// Textos da interface do MapLibre em português.
export const MAP_LOCALE: Record<string, string> = {
  'CooperativeGesturesHandler.WindowsHelpText': 'Use Ctrl + rolagem para dar zoom no mapa',
  'CooperativeGesturesHandler.MacHelpText': 'Use ⌘ + rolagem para dar zoom no mapa',
  'CooperativeGesturesHandler.MobileHelpText': 'Use dois dedos para mover o mapa',
  'NavigationControl.ZoomIn': 'Aproximar',
  'NavigationControl.ZoomOut': 'Afastar',
  'AttributionControl.ToggleAttribution': 'Créditos do mapa',
  'GeolocateControl.FindMyLocation': 'Usar minha localização',
  'GeolocateControl.LocationNotAvailable': 'Localização indisponível',
  'Map.Title': 'Mapa',
  'Popup.Close': 'Fechar',
  'Marker.Title': 'Marcador no mapa',
};

// O estilo do mapa não veio (sem conexão, bloqueado no aparelho): a caixa ficava branca, sem nenhum aviso.
// Só conta o erro de antes do estilo chegar: bloco solto que falha depois não tira o mapa da tela.
export const aoFalharEstilo = (m: MLMap, falhou: () => void) => {
  let chegou = false;
  m.once('style.load', () => { chegou = true; });
  m.on('error', () => { if (!chegou) falhou(); });
};
