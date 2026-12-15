/** Flat illustrations for the landing page, drawn with the theme colors. */

const navy = "var(--color-secondary)";
const coral = "var(--color-primary)";
const green = "var(--color-accent)";
const mint = "color-mix(in srgb, var(--color-accent) 40%, white)";
const cream = "var(--color-base-200)";

function Coin({ x, y, r = 22 }: { x: number; y: number; r?: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={coral} stroke={navy} strokeWidth="3" />
      <text
        x={x}
        y={y + r * 0.38}
        textAnchor="middle"
        fontSize={r * 1.1}
        fontWeight="700"
        fill={navy}
      >
        $
      </text>
    </g>
  );
}

function Flower({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} fill={green}>
      <path d="M0 0C-4-14-14-16-18-14-16-6-10 0 0 0Z" />
      <path d="M0 0C4-14 14-16 18-14 16-6 10 0 0 0Z" />
      <path d="M0 0C-5-10-4-18 0-22 4-18 5-10 0 0Z" />
    </g>
  );
}

/** The group jar: what friends fill together. Takes the place of a photo. */
export function JarScene() {
  return (
    <svg
      viewBox="0 0 480 400"
      role="img"
      aria-label="A collection jar filling up with coins"
      className="h-auto w-full"
    >
      {/* Leaves behind the jar */}
      <path
        d="M352 318C300 262 300 150 372 46c66 70 78 150 50 214-14 32-42 54-70 58Z"
        fill={green}
      />
      <path
        d="M362 316V120m0 74 30-30m-30 76 36-34m-36-22-24-26m24 86-30-30"
        stroke={mint}
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M118 320C74 296 56 244 76 184c46 16 72 64 66 104-2 16-10 28-24 32Z"
        fill={mint}
      />

      {/* Ground */}
      <ellipse cx="240" cy="340" rx="200" ry="12" fill={cream} />

      {/* Jar */}
      <path
        d="M168 118h144c0 20 30 30 30 70v118c0 20-14 32-34 32H172c-20 0-34-12-34-32V188c0-40 30-50 30-70Z"
        fill="white"
        stroke={navy}
        strokeWidth="5"
        strokeLinejoin="round"
      />
      <path
        d="M141 214c34-14 66 12 100 2s66-18 98-6v96c0 18-13 30-31 30H172c-18 0-31-12-31-30Z"
        fill={mint}
      />
      <Coin x={180} y={306} />
      <Coin x={226} y={312} />
      <Coin x={272} y={304} />
      <Coin x={308} y={310} r={20} />
      <Coin x={202} y={270} />
      <Coin x={250} y={266} />
      <Coin x={296} y={268} />
      <Coin x={174} y={244} r={18} />
      <path
        d="M158 196v92"
        stroke={cream}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <rect x="156" y="90" width="168" height="30" rx="10" fill={navy} />
      <path
        d="M212 105h56"
        stroke="white"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* Coins dropping in */}
      <Coin x={242} y={52} r={24} />
      <Coin x={190} y={30} r={16} />
      <Coin x={288} y={20} r={13} />

      {/* Progress tag */}
      <g>
        <rect x="14" y="120" width="132" height="62" rx="14" fill={navy} />
        <text x="30" y="146" fontSize="20" fontWeight="700" fill="white">
          $350
          <tspan fontSize="13" fontWeight="400" dx="6">
            of $500
          </tspan>
        </text>
        <rect x="30" y="158" width="100" height="8" rx="4" fill={cream} />
        <rect x="30" y="158" width="70" height="8" rx="4" fill={coral} />
      </g>

      <Flower x={84} y={338} />
      <Flower x={396} y={340} />
      <Flower x={426} y={342} />
    </svg>
  );
}

function Spot({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 160 120" aria-hidden="true" className="h-28 w-40">
      <path
        d="M22 92C2 66 20 34 48 36 56 8 100 2 116 30c30-4 44 34 26 60-10 14-30 16-60 14s-48 2-60-12Z"
        fill={green}
        opacity="0.85"
      />
      {children}
    </svg>
  );
}

const outline = { stroke: navy, strokeWidth: 3, strokeLinejoin: "round" } as const;

/** Step 1: a new collection form. */
export function CreateArt() {
  return (
    <Spot>
      <rect x="46" y="22" width="68" height="84" rx="10" fill="white" {...outline} />
      <path
        d="M58 40h44M58 54h30M58 68h38"
        stroke={navy}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <rect x="58" y="80" width="44" height="14" rx="7" fill={coral} />
      <Coin x={118} y={28} r={15} />
    </Spot>
  );
}

/** Step 2: the link and QR code on a phone. */
export function ShareArt() {
  return (
    <Spot>
      <rect x="52" y="12" width="56" height="98" rx="12" fill="white" {...outline} />
      <path
        d="M64 36h12v12H64zM84 36h12v12H84zM64 56h12v12H64zM84 56h6v6h-6zM90 62h6v6h-6z"
        fill={navy}
      />
      <rect x="64" y="84" width="32" height="10" rx="5" fill={coral} />
      <path d="m112 40 34-14-12 34-7-13Z" fill={coral} {...outline} />
    </Spot>
  );
}

/** Step 3: the progress going up. */
export function ProgressArt() {
  return (
    <Spot>
      <rect x="30" y="34" width="100" height="70" rx="12" fill="white" {...outline} />
      <path d="M46 88V74M66 88V66M86 88V58" stroke={navy} strokeWidth="10" />
      <path d="M106 88V48" stroke={coral} strokeWidth="10" />
      <circle cx="126" cy="34" r="16" fill={coral} {...outline} />
      <path
        d="m118 34 6 6 10-12"
        fill="none"
        stroke={navy}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Spot>
  );
}

/** The jar and coin at icon size, for empty lists. */
export function JarMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="mx-auto mb-3 size-12">
      <path
        d="M17 18h14c0 3 5 4 5 9v12c0 3-2 5-5 5H17c-3 0-5-2-5-5V27c0-5 5-6 5-9Z"
        fill="none"
        {...outline}
        strokeWidth="2"
      />
      <rect x="16" y="13" width="16" height="5" rx="2" fill={navy} />
      <circle cx="24" cy="6" r="5" fill={coral} />
    </svg>
  );
}
