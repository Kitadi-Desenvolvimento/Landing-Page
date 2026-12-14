export default function ChristmasOrnaments() {
  return (
    <svg
      aria-hidden="true"
      className="holiday-ornaments"
      focusable="false"
      viewBox="0 0 280 340"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <radialGradient id="ornament-berry" cx="32%" cy="24%" r="80%">
          <stop offset="0" stopColor="#c77c79" />
          <stop offset="0.44" stopColor="#8c3441" />
          <stop offset="1" stopColor="#4a101b" />
        </radialGradient>
        <radialGradient id="ornament-gold" cx="32%" cy="24%" r="80%">
          <stop offset="0" stopColor="#fff0bd" />
          <stop offset="0.48" stopColor="#d2ad64" />
          <stop offset="1" stopColor="#80602c" />
        </radialGradient>
        <radialGradient id="ornament-pine" cx="32%" cy="24%" r="80%">
          <stop offset="0" stopColor="#9aab8a" />
          <stop offset="0.5" stopColor="#55735e" />
          <stop offset="1" stopColor="#243f38" />
        </radialGradient>
        <filter id="ornament-shadow" x="-35%" y="-35%" width="170%" height="180%">
          <feGaussianBlur in="SourceAlpha" stdDeviation="5" />
          <feOffset dy="5" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.22" />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <g
        fill="none"
        stroke="#d4b16a"
        strokeLinecap="round"
        strokeOpacity=".52"
        strokeWidth="1.2"
      >
        <path d="M63 0v88" />
        <path d="M151 0v128" />
        <path d="M226 0v91" />
      </g>

      <g filter="url(#ornament-shadow)">
        <g>
          <path
            d="M57 91c0-10 12-10 12 0"
            fill="none"
            stroke="#e0c47e"
            strokeWidth="2"
          />
          <rect x="56" y="89" width="14" height="8" rx="2" fill="url(#ornament-gold)" />
          <circle cx="63" cy="119" r="24" fill="url(#ornament-berry)" />
          <circle cx="63" cy="119" r="23" fill="none" stroke="#e2c47d" strokeOpacity=".65" />
          <ellipse cx="55" cy="109" rx="4" ry="7" fill="#fff" opacity=".22" transform="rotate(28 55 109)" />
          <path d="M77 119a14 14 0 0 1-7 12" stroke="#f0d99c" strokeOpacity=".35" strokeWidth="1.5" />
        </g>

        <g>
          <path
            d="M144 131c0-11 14-11 14 0"
            fill="none"
            stroke="#e0c47e"
            strokeWidth="2"
          />
          <rect x="143" y="128" width="16" height="9" rx="2" fill="url(#ornament-gold)" />
          <circle cx="151" cy="178" r="39" fill="url(#ornament-gold)" />
          <circle cx="151" cy="178" r="37.5" fill="none" stroke="#fff1c6" strokeOpacity=".7" />
          <ellipse cx="138" cy="162" rx="5" ry="10" fill="#fff" opacity=".3" transform="rotate(28 138 162)" />
          <path d="M187 177a24 24 0 0 1-12 21" stroke="#fff5d5" strokeOpacity=".45" strokeWidth="2" />
          <path d="m151 151 2.4 7.5 7.6 2.5-7.6 2.5-2.4 7.5-2.5-7.5-7.5-2.5 7.5-2.5z" fill="#fff4d2" opacity=".76" />
        </g>

        <g>
          <path
            d="M220 94c0-9 12-9 12 0"
            fill="none"
            stroke="#e0c47e"
            strokeWidth="2"
          />
          <rect x="219" y="92" width="14" height="8" rx="2" fill="url(#ornament-gold)" />
          <circle cx="226" cy="120" r="22" fill="url(#ornament-pine)" />
          <circle cx="226" cy="120" r="21" fill="none" stroke="#d7d4a9" strokeOpacity=".65" />
          <ellipse cx="219" cy="111" rx="3.5" ry="6" fill="#fff" opacity=".24" transform="rotate(28 219 111)" />
          <path d="M246 120a13 13 0 0 1-7 11" stroke="#f0d99c" strokeOpacity=".38" strokeWidth="1.5" />
        </g>
      </g>

      <g fill="#f3d996">
        <path d="m31 185 2 5 5 2-5 2-2 5-2-5-5-2 5-2z" opacity=".72" />
        <path d="m235 219 1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" opacity=".55" />
        <circle cx="100" cy="234" r="1.8" opacity=".65" />
      </g>
    </svg>
  );
}
