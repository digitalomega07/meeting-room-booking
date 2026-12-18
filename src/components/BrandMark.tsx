interface BrandMarkProps {
  size?: 'header' | 'auth';
}

export function BrandMark({ size = 'header' }: BrandMarkProps) {
  return (
    <div className={`brand-logo-wrap brand-logo-${size}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/omega-financial-logo-transparent.png"
        alt="Omega Financial"
        className="brand-logo-img"
      />
    </div>
  );
}
