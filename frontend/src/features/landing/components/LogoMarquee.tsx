interface Brand {
  name: string;
  mark: string; // single-letter monogram
}

const BRANDS: Brand[] = [
  { name: 'X', mark: 'X' },
  { name: 'Z', mark: 'Z' },
  { name: 'Y', mark: 'Y' },
];

function LogoItem({ name, mark }: Brand) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 10,
        padding: '0 2.25rem',
        color: 'rgb(var(--text-muted) / 0.45)',
        transition: 'color 0.25s ease',
        whiteSpace: 'nowrap',
      }}
      onMouseEnter={e => (e.currentTarget.style.color = 'rgb(var(--text-muted) / 0.85)')}
      onMouseLeave={e => (e.currentTarget.style.color = 'rgb(var(--text-muted) / 0.45)')}
    >
      <span
        aria-hidden="true"
        style={{
          width: 26,
          height: 26,
          borderRadius: 7,
          border: '1.5px solid currentColor',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontFamily: 'Outfit, sans-serif',
          fontWeight: 700,
          fontSize: '0.85rem',
          flexShrink: 0,
        }}
      >
        {mark}
      </span>
      <span
        style={{
          fontFamily: 'Outfit, sans-serif',
          fontWeight: 700,
          fontSize: '1.05rem',
          letterSpacing: '-0.01em',
        }}
      >
        {name}
      </span>
    </div>
  );
}

export function LogoMarquee() {
  // Track is duplicated so the -50% translate loops seamlessly.
  const track = [...BRANDS, ...BRANDS];
  return (
    <div className="lp-marquee-mask">
      <div className="lp-marquee">
        {track.map((b, i) => (
          <LogoItem key={`${b.name}-${i}`} {...b} />
        ))}
      </div>
    </div>
  );
}
