import { useState } from 'react'
import { Empty, IssueList, ParitySummary, SectionHead, Unavailable } from '../components/common'
import { plural, shortDate, weekday, type Data, type FeedEntry } from '../lib/data'
import { needs } from '../lib/needs'
import { href, ROUTES } from '../lib/router'

function sentence(data: Data, waiting: number): string {
  const parts = [waiting ? `${plural(waiting, 'thing is', 'things are')} waiting on you.` : 'Nothing is waiting on you.']
  const { diff, snapshots } = data.history
  const latest = snapshots.at(-1)
  if (diff && latest) {
    const moved = [
      diff.added.length && `${plural(diff.added.length, 'capability', 'capabilities')} entered parity scoring`,
      diff.regressions.length && `${plural(diff.regressions.length, 'regression')}`,
      diff.improvements.length && `${plural(diff.improvements.length, 'improvement')}`,
    ].filter(Boolean)
    parts.push(moved.length ? `${moved.join(', ')} on ${weekday(latest.date)}.` : `Parity did not move on ${weekday(latest.date)}.`)
  }
  return parts.join(' ')
}

function Freshness({ data }: { data: Data }) {
  const sources: { label: string; at?: string }[] = [
    { label: 'DX track', at: data.parity.generated },
    { label: 'Issue audit', at: data.feeds['issue-audit']?.[0]?.date },
    { label: 'Personal feed', at: data.feeds.personal?.[0]?.date },
  ]
  return (
    <ul className="freshness">
      {sources.map((source) => (
        <li key={source.label} className={source.at ? 'is-live' : ''}>
          <i aria-hidden="true" />
          {source.label} {source.at ? <span className="mono">{source.at}</span> : 'not connected'}
        </li>
      ))}
    </ul>
  )
}

function Moved({ data }: { data: Data }) {
  const diff = data.history.diff
  if (!diff) return null
  const labels = Object.fromEntries(data.parity.sdks.map((sdk) => [sdk.id, sdk.label]))
  // Capabilities that arrive together and are covered by the same SDKs are one event.
  const added = new Map<string, string[]>()
  for (const cap of diff.added) {
    const has = Object.entries(cap.sdks).filter(([, status]) => status === 'supported').map(([id]) => labels[id] ?? id)
    const key = has.length ? `Only ${has.join(' and ')} ${has.length === 1 ? 'has' : 'have'} ${'{n}'}.` : 'No SDK has {n} yet.'
    added.set(key, [...(added.get(key) ?? []), cap.name])
  }
  const lines = [
    ...diff.regressions.map((m) => ({ tone: 'bad', names: [m.name], text: `went from ${m.from} to ${m.to} on ${labels[m.sdk] ?? m.sdk}.` })),
    ...[...added.entries()].map(([key, names]) => ({ tone: '', names, text: `entered scoring. ${key.replace('{n}', names.length === 1 ? 'it' : 'them')}` })),
    ...diff.improvements.map((m) => ({ tone: '', names: [m.name], text: `is now ${m.to} on ${labels[m.sdk] ?? m.sdk}.` })),
    ...diff.removed.map((m) => ({ tone: '', names: [m.name], text: 'no longer exists upstream.' })),
  ]
  if (!lines.length) return null
  return (
    <div className="moved">
      <h3>What moved on the last run</h3>
      <ul>
        {lines.map((line, i) => (
          <li key={i} className={line.tone === 'bad' ? 'is-urgent' : ''}>
            {line.names.slice(0, 3).map((name, n) => (
              <span key={name}>{n > 0 && ', '}<code>{name}</code></span>
            ))}
            {line.names.length > 3 && ` and ${line.names.length - 3} more`} {line.text}
          </li>
        ))}
      </ul>
    </div>
  )
}

function FeedPreview({ entry, empty }: { entry?: FeedEntry; empty: string }) {
  if (!entry) return <Empty>{empty}</Empty>
  return (
    <>
      {entry.summary && <p className="lede">{entry.summary}</p>}
      <ul className="rows">
        {entry.items.slice(0, 5).map((item, i) => (
          <li key={i} className="row">
            <div className="row-body">
              {item.url ? <a href={item.url}>{item.title}</a> : <span>{item.title}</span>}
              <span className="dim small">{[item.project ?? item.kind, item.detail].filter(Boolean).join(' · ')}</span>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

export function Today({ data }: { data: Data }) {
  const waiting = needs(data)
  const { parity, history, feeds } = data
  const me = parity.me ?? ''
  const [now] = useState(() => new Date())
  const prs = parity.pullRequests
  const latest = history.snapshots.at(-1)
  const recentDx = [...(parity.issues ?? [])].sort((a, b) => a.idle_days - b.idle_days)

  return (
    <>
      <section className="intro">
        <h1>{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
        <p className="standfirst">{sentence(data, waiting.length)}</p>
        <Freshness data={data} />
        {(parity.warnings ?? []).map((warning) => (
          <p key={warning} className="empty is-error">{warning}</p>
        ))}
      </section>

      <div className="columns">
        <div className="main-col">
          <section aria-labelledby="h-needs">
            <SectionHead id="h-needs" title="Needs you" aside={<span className="mono">{waiting.length}</span>} />
            {prs === null && <Unavailable what="Open pull requests" />}
            {waiting.length === 0 && prs !== null && <Empty>Nothing is waiting on you.</Empty>}
            <ul className="rows">
              {waiting.map((need, i) => (
                <li key={i} className="row need">
                  <span className={`kind kind-${need.kind}`}>{need.label}</span>
                  <div className="row-body">
                    <span className="need-title">{need.title}</span>
                    <span className="dim small">
                      {need.links.map((l, n) => (
                        <span key={l.url}>{n > 0 && ' · '}<a className="mono" href={l.url}>{l.text}</a></span>
                      ))}
                      {need.links.length > 0 && need.note && ' · '}
                      {need.note}
                    </span>
                  </div>
                  <span className={`mono small row-age${need.urgent ? ' is-urgent' : ' dim'}`}>{need.age}</span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="h-parity">
            <SectionHead
              id="h-parity"
              title="SDK parity"
              aside={latest && <>{latest.capabilities} capabilities scored · <a href={href(ROUTES.parity)}>open the matrix</a></>}
            />
            <ParitySummary data={data} />
            <Moved data={data} />
          </section>

          <section aria-labelledby="h-prs">
            <SectionHead
              id="h-prs"
              title="Pull requests in flight"
              aside={prs && <>{prs.length} open · {prs.filter((p) => p.review === 'APPROVED').length} approved · {prs.filter((p) => p.author === me).length} yours · <a href={href(ROUTES.pulls)}>all</a></>}
            />
            {prs === null ? <Unavailable what="Open pull requests" /> : (
              <div className="scroll-x">
                <table className="table">
                  <thead>
                    <tr>
                      <th scope="col">Repository</th>
                      <th scope="col" className="num">Open</th>
                      <th scope="col" className="num">Approved</th>
                      <th scope="col" className="num">Stale</th>
                      <th scope="col">Oldest</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...new Set(prs.map((p) => p.repo))].sort().map((repo) => {
                      const mine = prs.filter((p) => p.repo === repo)
                      const oldest = mine.reduce((a, b) => (b.opened_days > a.opened_days ? b : a))
                      return (
                        <tr key={repo}>
                          <th scope="row" className="mono plain">{repo}</th>
                          <td className="num mono">{mine.length}</td>
                          <td className="num mono">{mine.filter((p) => p.review === 'APPROVED').length}</td>
                          <td className="num mono">{mine.filter((p) => p.stale).length}</td>
                          <td className="mono small"><a href={oldest.url}>#{oldest.number}</a> · {oldest.opened_days} d</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <aside className="side-col">
          <section aria-labelledby="h-audit">
            <SectionHead id="h-audit" title="Issue audit" aside={feeds['issue-audit']?.[0] ? <>{shortDate(feeds['issue-audit'][0].date)} · <a href={href(ROUTES.audit)}>all</a></> : 'not connected'} />
            <FeedPreview entry={feeds['issue-audit']?.[0]} empty="No audit has been recorded yet. The daily audit job writes one file per run to feeds/issue-audit/." />
          </section>

          <section aria-labelledby="h-dx">
            <SectionHead id="h-dx" title="DX issues" aside={parity.issues && <>{parity.issues.length} open · <a href={href(ROUTES.dx)}>all</a></>} />
            {parity.issues === null ? <Unavailable what="DX issues" /> : <IssueList issues={recentDx} me={me} limit={5} />}
          </section>

          <section aria-labelledby="h-personal">
            <SectionHead id="h-personal" title="Personal" aside={feeds.personal?.[0] ? <>{shortDate(feeds.personal[0].date)} · <a href={href(ROUTES.personal)}>all</a></> : 'not connected'} />
            <FeedPreview entry={feeds.personal?.[0]} empty="Nothing logged yet. Entries land here when a digest is pushed to feeds/personal/." />
          </section>
        </aside>
      </div>
    </>
  )
}
