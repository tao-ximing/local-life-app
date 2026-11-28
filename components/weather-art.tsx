import type { WeatherKind } from "@/lib/server/weather";
import { cn } from "@/lib/utils";

// Small animated weather illustrations for the Today view. Pure SVG + CSS
// (keyframes in globals.css, all stopped under prefers-reduced-motion), drawn
// in the app's own tokens so they follow light and dark mode.

function Sun({ cx = 32, cy = 30, r = 11, small = false }: { cx?: number; cy?: number; r?: number; small?: boolean }) {
  const rays = Array.from({ length: 8 }, (_, index) => index * 45);
  const inner = r + (small ? 4 : 6);
  const outer = r + (small ? 9 : 13);

  return (
    <g>
      <g className="wx-spin" style={{ transformOrigin: `${cx}px ${cy}px` }}>
        {rays.map((angle) => {
          const rad = (angle * Math.PI) / 180;
          return (
            <line
              key={angle}
              x1={cx + Math.cos(rad) * inner}
              y1={cy + Math.sin(rad) * inner}
              x2={cx + Math.cos(rad) * outer}
              y2={cy + Math.sin(rad) * outer}
              stroke="var(--ovulation)"
              strokeWidth={small ? 2.5 : 3}
              strokeLinecap="round"
            />
          );
        })}
      </g>
      <circle cx={cx} cy={cy} r={r} fill="var(--ovulation)" className="wx-glow" style={{ transformOrigin: `${cx}px ${cy}px` }} />
    </g>
  );
}

function Cloud({ x = 0, y = 0, scale = 1, tone = "var(--surface)", className }: { x?: number; y?: number; scale?: number; tone?: string; className?: string }) {
  return (
    <g className={className}>
      <g transform={`translate(${x} ${y}) scale(${scale})`}>
        <path
          d="M14 38h34a10 10 0 0 0 0-20 13 13 0 0 0-25-3 9 9 0 0 0-9 23z"
          fill={tone}
          stroke="var(--ink-2)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </g>
    </g>
  );
}

function Drops({ snow = false }: { snow?: boolean }) {
  const columns = [20, 31, 42];

  return (
    <g>
      {columns.map((x, index) =>
        snow ? (
          <circle
            key={x}
            cx={x}
            cy={46}
            r={2.4}
            fill="var(--follicular)"
            className="wx-snow"
            style={{ animationDelay: `${index * 0.6}s` }}
          />
        ) : (
          <line
            key={x}
            x1={x}
            y1={44}
            x2={x - 2}
            y2={51}
            stroke="var(--follicular)"
            strokeWidth="2.5"
            strokeLinecap="round"
            className="wx-fall"
            style={{ animationDelay: `${index * 0.33}s` }}
          />
        ),
      )}
    </g>
  );
}

export function WeatherArt({ kind, className }: { kind: WeatherKind; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-16 w-16 overflow-visible", className)} aria-hidden>
      {kind === "clear" ? <Sun /> : null}

      {kind === "partly" ? (
        <>
          <Sun cx={22} cy={20} r={9} small />
          <Cloud x={14} y={16} scale={0.8} className="wx-drift" />
        </>
      ) : null}

      {kind === "cloudy" ? (
        <>
          <Cloud x={18} y={-2} scale={0.7} tone="var(--surface-2)" className="wx-drift-slow" />
          <Cloud x={-2} y={8} scale={0.9} className="wx-drift" />
        </>
      ) : null}

      {kind === "fog" ? (
        <>
          <Cloud x={2} y={-4} tone="var(--surface-2)" />
          {[42, 49, 56].map((y, index) => (
            <line
              key={y}
              x1={10 + index * 3}
              y1={y}
              x2={50 - index * 2}
              y2={y}
              stroke="var(--ink-3)"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="wx-fog"
              style={{ animationDelay: `${index * 0.8}s` }}
            />
          ))}
        </>
      ) : null}

      {kind === "rain" || kind === "snow" ? (
        <>
          <Drops snow={kind === "snow"} />
          <Cloud x={2} y={-4} />
        </>
      ) : null}

      {kind === "storm" ? (
        <>
          <Drops />
          <path
            d="M36 33l-9 13h8l-5 13 14-17h-8l5-9z"
            fill="var(--ovulation)"
            stroke="var(--ink-2)"
            strokeWidth="1"
            strokeLinejoin="round"
            className="wx-flash"
          />
          <Cloud x={2} y={-6} tone="var(--surface-2)" />
        </>
      ) : null}
    </svg>
  );
}
