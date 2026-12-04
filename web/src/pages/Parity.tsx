import { Listbox, ListboxItem } from '@ui-sdk/react/listbox'
import { Fragment, useMemo, useState } from 'react'
import { Empty, ParitySummary, SectionHead, StatusMark } from '../components/common'
import { SidebarContent } from '../components/Shell'
import { AXES, type Capability, type Data, type Finding, type Sdk } from '../lib/data'
import { href, ROUTES } from '../lib/router'

const isGap = (cap: Capability) => Object.values(cap.sdks).some((f) => f.status === 'missing' || f.status === 'partial')
const isTotalGap = (cap: Capability) => {
  const all = Object.values(cap.sdks)
  return all.every((f) => f.status !== 'supported') && all.some((f) => f.status === 'missing')
}
const suitesCovering = (cap: Capability) => Object.values(cap.sdks).filter((f) => f.tests.length > 0).length

/** The package a path belongs to, read the same way the analyser's `units` pattern does. */
function unitOf(path: string, units: string[]): string | undefined {
  return units.find((unit) => path.includes(`/${unit}/`) || path.startsWith(`${unit}/`))
}

function Parts({ finding, sdk }: { finding: Finding; sdk: Sdk }) {
  if (!finding.parts.length) return <p className="dim small">Nothing to check against; see the reason above.</p>
  const units = sdk.units ?? []
  const head = finding.matchMode === 'any' ? 'Needs any one of' : finding.parts.length > 1 ? 'Needs all of' : 'Needs'
  return (
    <>
      <p className="eyebrow">{head}</p>
      <ul className="parts">
        {finding.parts.map((part) => {
          const carrying = new Set(part.evidence.map((e) => unitOf(e, units)).filter(Boolean))
          return (
            <li key={part.name + part.kind}>
              <StatusMark status={part.found ? 'supported' : 'missing'} label={false} />
              <div>
                <span className="mono">{part.name}</span> <span className="dim small">{part.kind}</span>
                {units.length > 1 ? (
                  // Every package is listed and the ones carrying the part are marked. The
                  // rest are drawn plainly: not every package is meant to carry every part.
                  <span className="packages">
                    {units.map((unit) => (
                      <span key={unit} className={carrying.has(unit) ? 'is-on' : ''}>{unit}</span>
                    ))}
                  </span>
                ) : (
                  <span className="evidence mono">{part.found ? part.evidence.slice(0, 2).join('\n') : 'not found'}</span>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Tests({ finding }: { finding: Finding }) {
  const seen = [...new Map(finding.tests.map((t) => [t.at, t])).values()]
  return (
    <>
      <p className="eyebrow">End-to-end{seen.length > 0 && ` · ${seen.length} reference${seen.length === 1 ? '' : 's'}`}</p>
      {seen.length === 0 ? (
        <p className="dim small">No test in this SDK's suite references it.</p>
      ) : (
        <ul className="tests mono">
          {seen.slice(0, 6).map((t) => (
            <li key={t.at}>{t.at} <span className="dim">via {t.term}</span></li>
          ))}
        </ul>
      )}
    </>
  )
}

function Detail({ cap, sdks }: { cap: Capability; sdks: Sdk[] }) {
  return (
    <div className="detail">
      <p className="small muted">
        Discovered at <code>{cap.origin}</code>. {cap.notes}
        {cap.inputs.length > 0 && <> Declared inputs: {cap.inputs.map((i) => `${i.identifier} (${i.type})`).join(', ')}.</>}
      </p>
      <div className="detail-grid">
        {sdks.map((sdk) => {
          const finding = cap.sdks[sdk.id]
          if (!finding) return null
          return (
            <div key={sdk.id}>
              <h4>{sdk.label} <StatusMark status={finding.status} /></h4>
              {finding.reason && <p className="small muted">{finding.reason}</p>}
              <Parts finding={finding} sdk={sdk} />
              <Tests finding={finding} />
            </div>
          )
        })}
      </div>
    </div>
  )
}

type Show = 'all' | 'gaps' | 'nobody' | 'untested'

const SHOWS: { id: Show; label: string; match: (cap: Capability) => boolean }[] = [
  { id: 'gaps', label: 'Gaps', match: isGap },
  { id: 'nobody', label: 'Supported by no SDK', match: isTotalGap },
  { id: 'untested', label: 'No E2E', match: (cap) => suitesCovering(cap) === 0 },
  { id: 'all', label: 'Everything', match: () => true },
]

export function Parity({ data }: { data: Data }) {
  const { parity } = data
  // Unscored rows are kept: they read as not applicable, which shows they were considered.
  const caps = useMemo(() => parity.capabilities, [parity])
  const [show, setShow] = useState<Show>('gaps')
  // One axis at a time: six tables on one page is more than can be read at once.
  const [view, setView] = useState('overview')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Set<string>>(new Set())

  const matches = (cap: Capability) => {
    if (query && !cap.name.toLowerCase().includes(query.toLowerCase())) return false
    return SHOWS.find((option) => option.id === show)?.match(cap) ?? true
  }
  const axes = Object.entries(AXES).filter(([axis]) => caps.some((c) => c.axis === axis))
  const shows = SHOWS.find((option) => option.id === show)!
  const visible = caps.filter(matches)
  const toggle = (uid: string) => {
    const next = new Set(open)
    if (next.has(uid)) next.delete(uid)
    else next.add(uid)
    setOpen(next)
  }

  return (
    <>
      <SectionHead
        level={1}
        title="SDK parity"
        aside={<>product <span className="mono">{parity.product.commit}</span> · {parity.generated} · <a href={href(ROUTES.about)}>how this is measured</a></>}
      />
      <SidebarContent>
        <span className="side-title">SDK parity</span>
        <div className="rail-group">
          <span className="rail-name" id="parity-view">View</span>
          <Listbox className="rail-group" aria-labelledby="parity-view" value={view} onValueChange={(next) => next && setView(next as string)}>
            <ListboxItem value="overview" label="Overview" className="queue"><span>Overview</span></ListboxItem>
            {axes.map(([axis, title]) => (
              <ListboxItem key={axis} value={axis} label={title} className="queue">
                <span>{title}</span>
                <span className="mono dim">{caps.filter((c) => c.axis === axis && shows.match(c)).length}</span>
              </ListboxItem>
            ))}
          </Listbox>
        </div>
        <div className="rail-group">
          <span className="rail-name" id="parity-show">Show</span>
          <Listbox className="rail-group" aria-labelledby="parity-show" value={show} onValueChange={(next) => next && setShow(next as Show)}>
            {SHOWS.map((option) => (
              <ListboxItem key={option.id} value={option.id} label={option.label} className="queue">
                <span>{option.label}</span>
                <span className="mono dim">{caps.filter(option.match).length}</span>
              </ListboxItem>
            ))}
          </Listbox>
        </div>
      </SidebarContent>

      {view === 'overview' && (
        <>
          <section className="panel">
            <ParitySummary data={data} />
          </section>
          <section className="panel">
            <SectionHead title="By axis" aside="select an axis to open its capabilities" />
            <div className="scroll-x">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Axis</th>
                    <th scope="col" className="num">Capabilities</th>
                    <th scope="col" className="num">With a gap</th>
                    <th scope="col" className="num">No SDK</th>
                    <th scope="col" className="num">No E2E</th>
                  </tr>
                </thead>
                <tbody>
                  {axes.map(([axis, title]) => {
                    const rows = caps.filter((c) => c.axis === axis)
                    return (
                      <tr key={axis}>
                        <th scope="row" className="plain"><button type="button" className="disclose" onClick={() => setView(axis)}>{title}</button></th>
                        <td className="num mono">{rows.length}</td>
                        <td className="num mono">{rows.filter(isGap).length}</td>
                        <td className="num mono">{rows.filter(isTotalGap).length}</td>
                        <td className="num mono">{rows.filter((c) => suitesCovering(c) === 0).length}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {view !== 'overview' && (
      <section className="panel">
        <div className="toolbar">
          <span className="strong">{AXES[view]} <span className="dim small">· {shows.label.toLowerCase()}</span></span>
          <label className="search">
            <span className="sr-only">Filter capabilities by name</span>
            <input type="search" placeholder="Filter by name" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>

        {visible.filter((c) => c.axis === view).length === 0 && <Empty>No capability matches.</Empty>}

        {Object.entries(AXES).filter(([axis]) => axis === view).map(([axis, title]) => {
          const rows = visible.filter((c) => c.axis === axis).sort((a, b) => Number(isGap(b)) - Number(isGap(a)) || a.name.localeCompare(b.name))
          if (!rows.length) return null
          return (
            <div key={axis} className="axis">
              <h2>{title} <span className="mono dim">{rows.length}</span></h2>
              <div className="scroll-x">
                <table className="table matrix">
                  <thead>
                    <tr>
                      <th scope="col">Capability</th>
                      {parity.sdks.map((sdk) => <th key={sdk.id} scope="col">{sdk.label}</th>)}
                      <th scope="col" className="num">E2E</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((cap) => {
                      const uid = `${cap.axis}:${cap.key}`
                      const expanded = open.has(uid)
                      return (
                        <Fragment key={uid}>
                          <tr className={expanded ? 'is-open' : ''}>
                            <th scope="row" className="plain">
                              <button type="button" className="disclose mono" aria-expanded={expanded} onClick={() => toggle(uid)}>
                                <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 2 6.5 5l-3 3" /></svg>
                                {cap.name}
                              </button>
                            </th>
                            {parity.sdks.map((sdk) => (
                              <td key={sdk.id}>{cap.sdks[sdk.id] && <StatusMark status={cap.sdks[sdk.id].status} />}</td>
                            ))}
                            <td className="num mono dim">{suitesCovering(cap)}/{parity.sdks.length}</td>
                          </tr>
                          {expanded && (
                            <tr className="detail-row">
                              <td colSpan={parity.sdks.length + 2}><Detail cap={cap} sdks={parity.sdks} /></td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )
        })}
      </section>
      )}

      {view === 'overview' && parity.staleOverrides.length > 0 && (
        <section className="panel">
          <SectionHead title="Stale overrides" aside={<span className="mono">{parity.staleOverrides.length}</span>} />
          <p className="lede">These are named in <code>catalogue/overrides.yaml</code> and no longer exist upstream. Usually a rename.</p>
          <p className="mono small muted">{parity.staleOverrides.join(' · ')}</p>
        </section>
      )}
    </>
  )
}
