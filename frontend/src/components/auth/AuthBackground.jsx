import { useEffect, useState } from 'react';

/*
 * Login/register background: a parade of line-drawn students walking from left
 * to right behind the login card, each busy with something (reading, carrying a
 * laptop, coffee, music, a stack of books, waving a diploma).
 *
 * Colours come from --walker-line / --walker-fill (index.css), which follow the
 * theme: navy lines in light mode, gold lines in dark mode. All motion is CSS
 * (transform only); with "reduce motion" the figures simply stand still.
 *
 * Every figure uses the same 120×216 canvas facing right: hips at (60,124),
 * shoulders at (60,66), neck at (60,50), feet on y=213.
 */

const HIP = { transformOrigin: '60px 124px' };
const SHOULDER = { transformOrigin: '60px 66px' };

// Outlined limb: a thick line with a thinner fill line on top.
const Tube = ({ d, solid }) => (
  <>
    <path className="w-tube-o" d={d} />
    <path className={`w-tube-i${solid ? ' w-tube-solid' : ''}`} d={d} />
  </>
);

const Leg = ({ phase, solid }) => (
  <g className={`w-leg ${phase}`} style={HIP}>
    <Tube d="M60 124 L60 204" solid={solid} />
    <path className="w-solid" d="M53 206 Q53 201 59 201 H63 Q74 202 78 209 Q79 213 75 213 H55 Q53 213 53 210 Z" />
  </g>
);

const Legs = ({ solid }) => (
  <g>
    <Leg phase="a" solid={solid} />
    <Leg phase="b" solid={solid} />
  </g>
);

const SwingArm = ({ phase, solid }) => (
  <g className={`w-arm ${phase}`} style={SHOULDER}>
    <Tube d="M60 66 L60 110" solid={solid} />
    <circle className="w-fill" cx="60" cy="115" r="4.5" />
  </g>
);

const Hand = ({ x, y }) => <circle className="w-fill" cx={x} cy={y} r="4.5" />;

const Torso = ({ solid, gown }) => (
  <>
    <path className="w-fill" d="M56 42 H65 V62 H56 Z" />
    <path
      className={solid ? 'w-solid' : 'w-fill'}
      d={gown ? 'M45 64 Q60 56 75 64 L81 150 Q60 155 39 150 Z' : 'M45 64 Q60 56 75 64 L77 128 Q60 132 43 128 Z'}
    />
  </>
);

const HAIR = {
  short: <path className="w-solid" d="M48 34 C46 22 54 17 63 17 C72 17 78 23 77 30 C71 26 64 26 58 28 C55 31 54 35 53 39 C50 39 48 37 48 34 Z" />,
  bun: (
    <>
      <circle className="w-solid" cx="49" cy="20" r="6.5" />
      <path className="w-solid" d="M48 34 C46 22 54 17 63 17 C72 17 78 23 77 30 C71 26 64 26 58 28 C55 31 54 35 53 39 C50 39 48 37 48 34 Z" />
    </>
  ),
  long: <path className="w-solid" d="M48 34 C46 22 54 17 63 17 C72 17 78 23 77 30 C70 25 62 26 58 30 C55 38 56 48 60 58 C53 62 46 58 44 52 C45 46 47 40 48 34 Z" />,
  cap: (
    <>
      <path className="w-solid" d="M48 31 C48 19 56 15 63 15 C71 15 77 21 77 29 Z" />
      <path className="w-solid" d="M75 27 C82 27 88 29 91 31 C87 33 80 32 75 31 Z" />
    </>
  ),
  curly: (
    <g className="w-solid">
      <circle cx="53" cy="22" r="6" />
      <circle cx="61" cy="18" r="6" />
      <circle cx="70" cy="19" r="5.5" />
      <circle cx="76" cy="25" r="4" />
      <circle cx="49" cy="30" r="5" />
      <circle cx="50" cy="38" r="4" />
    </g>
  ),
  grad: (
    <>
      <path className="w-solid" d="M48 34 C46 24 52 21 60 22 L72 24 C76 26 77 28 77 31 C70 28 63 28 58 30 C55 33 54 36 53 39 C50 39 48 37 48 34 Z" />
      <path className="w-fill" d="M52 23 V28 Q63 32 74 28 V23" />
      <path className="w-solid" d="M43 21 L63 13 L83 21 L63 29 Z" />
      <path className="w-line" d="M63 21 L81 24 V34" />
      <circle className="w-dot" cx="81" cy="35" r="2" />
    </>
  ),
};

const Head = ({ hair, glasses, headphones, tilt = 0, nod }) => (
  <g className={nod ? 'w-nod' : undefined} style={{ transformOrigin: '60px 50px' }}>
    <g transform={tilt ? `rotate(${tilt} 60 50)` : undefined}>
      <circle className="w-fill" cx="62" cy="33" r="14" />
      {!headphones && hair !== 'long' && hair !== 'curly' && <path className="w-line" d="M56 31 q-4 3 0 6" />}
      <circle className="w-dot" cx="70" cy="31" r="1.7" />
      <path className="w-line" d="M75.5 31 q4 4 0.5 6.5" />
      <path className="w-line" d="M69 41.5 q2.2 1.4 4.4 0" />
      {HAIR[hair]}
      {glasses && <path className="w-line" d="M65.4 31 A4.6 4.6 0 1 0 74.6 31 A4.6 4.6 0 1 0 65.4 31 M65.4 31 H55" />}
      {headphones && (
        <>
          <path className="w-band" d="M53 33 C52 14 74 11 77 25" />
          <rect className="w-solid" x="49.5" y="29" width="8" height="12" rx="3.5" />
        </>
      )}
    </g>
  </g>
);

const Skirt = () => <path className="w-fill" d="M45 110 L75 110 L84 148 Q60 153 36 148 Z" />;

// ------------------------------------------------------------------ figures
function Reader() {
  return (
    <>
      <Legs />
      <g className="w-body">
        <Tube d="M58 66 L60 98 L78 104" />
        <Torso />
        <Skirt />
        <Head hair="bun" tilt={9} />
        <path className="w-fill" d="M94 74 L76 79 L76 106 L94 101 Z" />
        <path className="w-fill" d="M94 74 L112 79 L112 106 L94 101 Z" />
        <path className="w-line" d="M80 85 L90 82 M80 91 L90 88 M80 97 L90 94 M98 82 L108 85 M98 88 L108 91 M98 94 L108 97" />
        <path className="w-fill w-page" style={{ transformOrigin: '94px 90px' }} d="M94 74 L112 79 L112 106 L94 101 Z" />
        <Tube d="M62 66 L66 101 L108 106" />
        <Hand x="78" y="105" />
        <Hand x="110" y="106" />
      </g>
    </>
  );
}

function LaptopCarrier() {
  return (
    <>
      <Legs solid />
      <g className="w-body">
        <SwingArm phase="a" />
        <Torso />
        <Head hair="short" glasses />
        <path className="w-fill" d="M66 70 L95 79 L88 110 L59 101 Z" />
        <path className="w-line" d="M69 75 L92 82" />
        <circle className="w-dot" cx="78" cy="91" r="2" />
        <Tube d="M62 66 L62 97 L86 104" />
        <Hand x="88" y="104" />
      </g>
    </>
  );
}

function CoffeeBackpack() {
  return (
    <>
      <Legs />
      <g className="w-body">
        <SwingArm phase="a" />
        <path className="w-fill" d="M36 66 C36 62 40 60 46 61 L48 112 L38 113 C35 113 33 110 33 106 Z" />
        <path className="w-line" d="M35 92 H47" />
        <Torso />
        <path className="w-line" d="M46 80 H76 M45 94 H77 M44 108 H77" />
        <path className="w-line" d="M47 62 C54 64 58 72 58 86" />
        <Head hair="cap" />
        <path className="w-line w-steam" d="M82 69 c-3 -4 3 -6 0 -10" />
        <path className="w-line w-steam late" d="M87 69 c-3 -4 3 -6 0 -10" />
        <path className="w-fill" d="M78 76 H90 L88 93 H80 Z" />
        <path className="w-solid" d="M77 72.5 H91 V76.5 H77 Z" />
        <path className="w-line" d="M79.5 83 H88.5" />
        <Tube d="M62 66 L64 96 L79 92" />
        <Hand x="81" y="90" />
      </g>
    </>
  );
}

function MusicLover() {
  return (
    <>
      <Legs />
      <g className="w-body">
        <SwingArm phase="a" />
        <path className="w-solid" d="M50 22 C44 30 44 48 46 58 C52 62 58 60 60 56 C56 48 55 40 58 30 Z" />
        <Torso solid />
        <Head hair="long" headphones nod />
        <SwingArm phase="b" />
        <g transform="translate(88 26)">
          <g className="w-note">
            <path className="w-line" d="M0 0 V-11 L7 -8.5 V-3" />
            <ellipse className="w-solid" cx="-2.2" cy="0.5" rx="3" ry="2.2" />
          </g>
        </g>
        <g transform="translate(96 40)">
          <g className="w-note late">
            <path className="w-line" d="M0 0 V-10" />
            <ellipse className="w-solid" cx="-2.2" cy="0.5" rx="3" ry="2.2" />
          </g>
        </g>
      </g>
    </>
  );
}

function BookStack() {
  return (
    <>
      <Legs solid />
      <g className="w-body">
        <Tube d="M58 66 L61 98 L90 99" />
        <Torso />
        <Head hair="curly" />
        <g className="w-wobble" style={{ transformOrigin: '87px 99px' }}>
          <rect className="w-fill" x="70" y="88" width="34" height="11" rx="1.5" />
          <rect className="w-solid" x="73" y="77" width="30" height="11" rx="1.5" />
          <rect className="w-fill" x="69" y="66" width="33" height="11" rx="1.5" />
          <rect className="w-solid" x="74" y="55" width="27" height="11" rx="1.5" />
          <path className="w-line" d="M96 88 V99 M95 66 V77" />
        </g>
        <Tube d="M62 66 L66 101 L96 101" />
        <Hand x="91" y="100" />
        <Hand x="98" y="101" />
      </g>
    </>
  );
}

function Graduate() {
  return (
    <>
      <Legs />
      <g className="w-body">
        <SwingArm phase="a" solid />
        <Torso solid gown />
        <Head hair="grad" />
        <g className="w-wave" style={SHOULDER}>
          <Tube d="M62 66 L75 50 L80 31" solid />
          <path className="w-fill" d="M71 21 L92 16 L93.5 23 L72.5 28 Z" />
          <path className="w-solid" d="M81 18.5 L83 25.5 L85 25 L83 18 Z" />
          <Hand x="80" y="27" />
        </g>
      </g>
    </>
  );
}

const FIGURES = [Reader, LaptopCarrier, CoffeeBackpack, MusicLover, BookStack, Graduate];
// Slight per-figure differences so the parade doesn't look cloned.
const VARIANTS = [
  { scale: 1, step: 1.3 },
  { scale: 1.04, step: 1.36 },
  { scale: 0.98, step: 1.28 },
  { scale: 0.96, step: 1.22 },
  { scale: 1.02, step: 1.34 },
  { scale: 1, step: 1.3 },
];

const measure = () => {
  const vw = window.innerWidth;
  const height = Math.round(Math.min(280, Math.max(160, window.innerHeight * 0.3)));
  // Constant walking speed tuned to the stride, so feet don't look like they slide.
  const travel = (vw + 0.95 * height) / (0.3 * height);
  return { height, travel };
};

export default function AuthBackground() {
  const [{ height, travel }, setSize] = useState(measure);

  useEffect(() => {
    let timer;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setSize(measure()), 250);
    };
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div className="walkers pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <div className="absolute inset-x-0" style={{ bottom: 'max(7vh, 28px)', height }}>
        {FIGURES.map((Figure, i) => {
          const { scale, step } = VARIANTS[i];
          return (
            <div
              key={i}
              className="walker"
              style={{
                height: height * scale,
                '--travel': `${travel.toFixed(2)}s`,
                '--delay': `${(-(i / FIGURES.length) * travel).toFixed(2)}s`,
                '--step': `${step}s`,
                '--rest': `${6 + i * 16}vw`,
              }}
            >
              <svg viewBox="0 0 120 216">
                <Figure />
              </svg>
            </div>
          );
        })}
        <div className="walkers-ground absolute inset-x-0 bottom-0 h-[1.5px]" />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ phones
// On phones the card covers the middle of the screen, so a smaller parade walks in the
// strip between the card and the bottom of the screen instead of behind the card.
const measureStrip = () => {
  const vw = window.innerWidth;
  const height = Math.round(Math.min(78, Math.max(58, window.innerHeight * 0.085)));
  const travel = (vw + 0.95 * height) / (0.3 * height);
  return { height, travel };
};

export function AuthWalkersStrip() {
  const [{ height, travel }, setSize] = useState(measureStrip);

  useEffect(() => {
    let timer;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setSize(measureStrip()), 250);
    };
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div
      className="walkers-strip pointer-events-none relative shrink-0 overflow-hidden"
      style={{ height: Math.round(height * 1.06), marginBottom: 'max(12px, env(safe-area-inset-bottom))' }}
      aria-hidden
    >
      {FIGURES.map((Figure, i) => {
        const { scale, step } = VARIANTS[i];
        return (
          <div
            key={i}
            className="walker"
            style={{
              height: height * scale,
              '--travel': `${travel.toFixed(2)}s`,
              '--delay': `${(-(i / FIGURES.length) * travel).toFixed(2)}s`,
              '--step': `${step}s`,
              '--rest': `${6 + i * 16}vw`,
            }}
          >
            <svg viewBox="0 0 120 216">
              <Figure />
            </svg>
          </div>
        );
      })}
      <div className="walkers-ground absolute inset-x-0 bottom-0 h-[1.5px]" />
    </div>
  );
}
