/**
 * Ilustraciones propias y decorativas del hero (manzana, regla, lápiz, escuadra y libros), en SVG simple
 * sobre el degradado. Ocultas al lector de pantalla.
 */
export function IlustracionesHero() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 600 260"
      preserveAspectRatio="xMaxYMid slice"
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none absolute inset-0 h-full w-full text-primary-foreground opacity-25 md:opacity-90"
    >
      {/* Libros */}
      <g fill="currentColor" fillOpacity="0.85">
        <rect x="370" y="168" width="150" height="26" rx="4" />
        <rect x="385" y="140" width="125" height="26" rx="4" fillOpacity="0.6" />
        <rect x="360" y="112" width="140" height="26" rx="4" fillOpacity="0.4" />
      </g>
      <g stroke="currentColor" strokeOpacity="0.4" strokeWidth="3">
        <line x1="385" y1="181" x2="505" y2="181" />
        <line x1="400" y1="153" x2="495" y2="153" />
        <line x1="375" y1="125" x2="485" y2="125" />
      </g>

      {/* Manzana */}
      <g fill="currentColor">
        <path
          fillOpacity="0.85"
          d="M545 120c-18-14-40-4-40 22 0 28 18 50 32 50 6 0 8-3 14-3s8 3 14 3c14 0 32-22 32-50 0-26-22-36-40-22-3 2-6 2-12 0Z"
          transform="translate(-60 -30) scale(0.9)"
        />
        <path fillOpacity="0.6" d="M486 82c14-4 24 4 26 16-14 4-26-2-26-16Z" />
      </g>

      {/* Regla */}
      <g transform="rotate(-18 250 190)">
        <rect x="120" y="170" width="260" height="44" rx="4" fill="currentColor" fillOpacity="0.55" />
        <g stroke="currentColor" strokeWidth="3" strokeOpacity="0.9">
          <line x1="140" y1="170" x2="140" y2="188" />
          <line x1="170" y1="170" x2="170" y2="182" />
          <line x1="200" y1="170" x2="200" y2="188" />
          <line x1="230" y1="170" x2="230" y2="182" />
          <line x1="260" y1="170" x2="260" y2="188" />
          <line x1="290" y1="170" x2="290" y2="182" />
          <line x1="320" y1="170" x2="320" y2="188" />
          <line x1="350" y1="170" x2="350" y2="182" />
        </g>
      </g>

      {/* Lápiz */}
      <g transform="rotate(32 300 70)" fill="currentColor">
        <rect x="170" y="56" width="190" height="30" fillOpacity="0.85" />
        <polygon points="360,56 410,71 360,86" fillOpacity="0.55" />
        <rect x="150" y="56" width="20" height="30" rx="3" fillOpacity="0.4" />
      </g>

      {/* Escuadra */}
      <path
        fill="currentColor"
        fillOpacity="0.5"
        fillRule="evenodd"
        d="M40 40h120L40 190V40Zm28 34v58l42-58H68Z"
        transform="translate(20 20)"
      />
    </svg>
  );
}
