import { ImageResponse } from 'next/og';

// A marca (pino + ondas) num quadrado cheio, sem cantos: serve como ícone comum e como
// "maskable" (o Android recorta no formato que quiser; a marca fica na zona segura).
export function iconePng(lado: number) {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0B0E12' }}>
        <svg width={lado * 0.56} height={lado * 0.56} viewBox="0 0 32 32">
          <path d="M12.5 3.5a8.5 8.5 0 0 0-8.5 8.5c0 6.3 8.5 16.5 8.5 16.5S21 18.3 21 12a8.5 8.5 0 0 0-8.5-8.5Z" fill="none" stroke="#F2F4F6" strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="12.5" cy="12" r="3.2" fill="#FF5A3D" />
          <path d="M21.5 6.5a7 7 0 0 1 4 4" fill="none" stroke="#FF5A3D" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M23.5 2.5a11.5 11.5 0 0 1 6 6" fill="none" stroke="#FF5A3D" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </div>
    ),
    { width: lado, height: lado },
  );
}
