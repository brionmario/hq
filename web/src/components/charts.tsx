import { useState } from 'react'

export interface Series {
  id: string
  label: string
  /** One value per point on the shared x axis, 0 to 1. `null` where the series has no reading. */
  values: (number | null)[]
}

const W = 560
const H = 230
const PAD = { top: 12, right: 112, bottom: 26, left: 36 }
const pct = (v: number) => `${Math.round(v * 100)}%`

/**
 * Share over time, one line per series. Colour follows the series' position in `series`,
 * which the caller keeps fixed, so a line never changes colour between runs. Every line is
 * labelled at its end as well as in the legend: two of the four colours are too light to
 * identify by hue alone on a white panel.
 */
export function TrendChart({ series, dates, label }: { series: Series[]; dates: string[]; label: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null)
  if (dates.length < 2 || all.length === 0) return <p className="dim small">Not enough runs to draw a trend yet.</p>

  // The axis is padded to the nearest tenth so the lines use the height without a
  // truncated baseline pretending to be zero: the tick labels say where it starts.
  const low = Math.max(0, Math.floor(Math.min(...all) * 10) / 10 - 0.1)
  const high = Math.min(1, Math.ceil(Math.max(...all) * 10) / 10)
  const x = (i: number) => PAD.left + (i / (dates.length - 1)) * (W - PAD.left - PAD.right)
  const y = (v: number) => PAD.top + (1 - (v - low) / (high - low)) * (H - PAD.top - PAD.bottom)
  const ticks = [low, (low + high) / 2, high]

  // End labels are nudged apart so two series finishing close together stay readable.
  const ends = series
    .map((s, n) => ({ s, n, value: [...s.values].reverse().find((v): v is number => v !== null) ?? 0 }))
    .sort((a, b) => y(a.value) - y(b.value))
  let last = -Infinity
  const labelY = new Map<string, number>()
  for (const end of ends) {
    const at = Math.max(y(end.value), last + 14)
    labelY.set(end.s.id, at)
    last = at
  }

  const onMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const px = ((event.clientX - box.left) / box.width) * W
    const i = Math.round(((px - PAD.left) / (W - PAD.left - PAD.right)) * (dates.length - 1))
    setHover(Math.max(0, Math.min(dates.length - 1, i)))
  }

  return (
    <div className="chart">
      <ul className="legend">
        {series.map((s, n) => (
          <li key={s.id}><i style={{ background: `var(--series-${n + 1})` }} aria-hidden="true" />{s.label}</li>
        ))}
      </ul>
      <div className="chart-plot">
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(tick)} y2={y(tick)} stroke="var(--grid)" strokeWidth="1" />
              <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="chart-tick">{pct(tick)}</text>
            </g>
          ))}
          <text x={PAD.left} y={H - 6} className="chart-tick">{dates[0]}</text>
          <text x={W - PAD.right} y={H - 6} textAnchor="end" className="chart-tick">{dates.at(-1)}</text>
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--text-dim)" strokeWidth="1" />}
          {series.map((s, n) => {
            const points = s.values.map((v, i) => (v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean)
            const end = ends.find((e) => e.s.id === s.id)!
            return (
              <g key={s.id}>
                <polyline points={points.join(' ')} fill="none" stroke={`var(--series-${n + 1})`} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                <circle cx={x(dates.length - 1)} cy={y(end.value)} r="4" fill={`var(--series-${n + 1})`} stroke="var(--page)" strokeWidth="2" />
                {hover !== null && s.values[hover] !== null && (
                  <circle cx={x(hover)} cy={y(s.values[hover] as number)} r="4" fill={`var(--series-${n + 1})`} stroke="var(--page)" strokeWidth="2" />
                )}
                <text x={W - PAD.right + 12} y={(labelY.get(s.id) ?? 0) + 4} className="chart-label">{s.label} {pct(end.value)}</text>
              </g>
            )
          })}
        </svg>
        {hover !== null && (
          <div className="chart-tip" style={{ left: `${(x(hover) / W) * 100}%` }} data-side={hover > dates.length / 2 ? 'left' : 'right'}>
            <span className="mono dim">{dates[hover]}</span>
            {[...series]
              .map((s, n) => ({ s, n, v: s.values[hover] }))
              .sort((a, b) => (b.v ?? -1) - (a.v ?? -1))
              .map(({ s, n, v }) => (
                <span key={s.id} className="chart-tip-row">
                  <span><i style={{ background: `var(--series-${n + 1})` }} aria-hidden="true" />{s.label}</span>
                  <span className="mono">{v === null ? '—' : pct(v)}</span>
                </span>
              ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** One measure across a few named things, longest first. A single series, so one colour. */
export function BarList({ rows, unit }: { rows: { label: string; value: number; note?: string }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <ul className="bar-list">
      {rows.map((row) => (
        <li key={row.label} title={`${row.label}: ${row.value} ${unit}${row.note ? ` (${row.note})` : ''}`}>
          <span className="bar-list-top">
            <span>{row.label}</span>
            <span><span className="dim small">{row.note}</span> <span className="mono">{row.value}</span></span>
          </span>
          <div className="bar"><div style={{ width: `${(row.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  )
}
