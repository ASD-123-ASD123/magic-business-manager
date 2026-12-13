import { brand } from '../theme';

/** شعار MAGIC: حرف M ذهبي داخل مربع أسود + اسم العلامة. */
export function Logo({
  size = 36,
  showText = true,
  dark = true,
}: {
  size?: number;
  showText?: boolean;
  dark?: boolean;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, direction: 'ltr' }}>
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
        <defs>
          <linearGradient id="magic-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={brand.goldLight} />
            <stop offset="1" stopColor={brand.gold} />
          </linearGradient>
        </defs>
        <rect
          width="64"
          height="64"
          rx="14"
          fill={brand.black}
          stroke="url(#magic-gold)"
          strokeWidth="2"
        />
        <path
          d="M14 46V18l18 18 18-18v28"
          fill="none"
          stroke="url(#magic-gold)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showText && (
        <div style={{ lineHeight: 1.05 }}>
          <div
            style={{ fontWeight: 800, letterSpacing: 3, fontSize: size * 0.5, color: brand.gold }}
          >
            MAGIC
          </div>
          <div
            style={{
              fontSize: size * 0.26,
              letterSpacing: 1.2,
              color: dark ? '#BFBFBF' : '#595959',
            }}
          >
            BUSINESS MANAGER
          </div>
        </div>
      )}
    </div>
  );
}
