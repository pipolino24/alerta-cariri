import { ImageResponse } from 'next/og';

export const alt = 'Alerta Cariri — mapa colaborativo por um Cariri mais seguro';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: 'radial-gradient(60% 60% at 80% 20%, rgba(255,90,61,0.35), #0B0E12 70%)', color: '#F2F4F6', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          <div style={{ width: 22, height: 22, borderRadius: 999, background: '#FF5A3D' }} />
          <div style={{ fontSize: 28, letterSpacing: 10, color: '#8A939C' }}>ALERTA CARIRI</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>Mapa colaborativo por um Cariri mais seguro.</div>
          <div style={{ fontSize: 30, color: '#8A939C' }}>Relatos comunitários, revisados antes de publicar. Fase 1: Crato.</div>
        </div>
      </div>
    ),
    size,
  );
}
