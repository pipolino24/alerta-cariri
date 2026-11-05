export function Mark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <path
        d="M12.5 3.5a8.5 8.5 0 0 0-8.5 8.5c0 6.3 8.5 16.5 8.5 16.5S21 18.3 21 12a8.5 8.5 0 0 0-8.5-8.5Z"
        fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinejoin="round"
      />
      <circle cx="12.5" cy="12" r="3.2" fill="#FF5A3D" />
      <path className="onda-1" d="M21.5 6.5a7 7 0 0 1 4 4" fill="none" stroke="#FF5A3D" strokeWidth="2.6" strokeLinecap="round" />
      <path className="onda-2" d="M23.5 2.5a11.5 11.5 0 0 1 6 6" fill="none" stroke="#FF5A3D" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export default function Logo({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  const lg = size === 'lg';
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark className={lg ? 'size-12' : 'size-7'} />
      <span className="leading-none">
        <span className={`block font-extrabold tracking-tight ${lg ? 'text-4xl' : 'text-[1.0625rem]'}`}>
          <span className="text-accent">A</span>LERTA
        </span>{' '}
        <span className={`mt-1 block font-medium text-ink ${lg ? 'text-base tracking-[0.5em]' : 'text-[0.5625rem] tracking-[0.46em]'}`}>CARIRI</span>
      </span>
    </span>
  );
}
