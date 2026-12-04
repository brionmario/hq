import { Listbox, ListboxGroup, ListboxGroupLabel, ListboxItem } from '@ui-sdk/react/listbox'
import { useState, type ReactNode } from 'react'
import { Empty } from './common'
import { SidebarContent } from './Shell'

export interface InboxItem {
  id: string
  /** Short uppercase label above the title: a state, a type, a project. */
  kicker?: string
  tone?: 'good' | 'bad' | 'info'
  title: string
  meta: string
  age?: string
  urgent?: boolean
}

export interface Queue<T> {
  id: string
  label: string
  match: (item: T) => boolean
}

interface Props<T extends InboxItem> {
  title: string
  aside?: ReactNode
  items: T[]
  /** Named groups of queues for the rail. The first queue of the first group is the default. */
  groups: { name: string; queues: Queue<T>[] }[]
  detail: (item: T) => ReactNode
  empty?: ReactNode
}

/**
 * The working view: its queues take over the sidebar, the list is on the left and the
 * selected item on the right. Used wherever the job is to go through things one at a time.
 */
export function Inbox<T extends InboxItem>({ title, aside, items, groups, detail, empty }: Props<T>) {
  const queues = groups.flatMap((group) => group.queues)
  const [queueId, setQueueId] = useState(queues[0]?.id)
  const [selectedId, setSelectedId] = useState<string>()
  const queue = queues.find((q) => q.id === queueId) ?? queues[0]
  const shown = queue ? items.filter(queue.match) : items
  // A selection that the current queue filtered out falls back to the first row, so the
  // detail pane never shows something that is not in the list beside it.
  const selected = shown.find((item) => item.id === selectedId) ?? shown[0]

  return (
    <div className="inbox panel">
      <SidebarContent>
        <span className="side-title">{title}</span>
        {/* One list across both groups: arrow keys and typing move through every filter. */}
        <Listbox className="queue-list" aria-label={`${title} filters`} value={queue?.id ?? null} onValueChange={(next) => next && setQueueId(next as string)}>
          {groups.map((group) => (
            <ListboxGroup key={group.name} className="rail-group">
              <ListboxGroupLabel className="rail-name">{group.name}</ListboxGroupLabel>
              {group.queues.map((q) => (
                <ListboxItem key={q.id} value={q.id} label={q.label} className="queue">
                  <span>{q.label}</span>
                  <span className="mono dim">{items.filter(q.match).length}</span>
                </ListboxItem>
              ))}
            </ListboxGroup>
          ))}
        </Listbox>
      </SidebarContent>

      <section className="inbox-list" aria-label={title}>
        {/* The section name is already in the top bar, so this only carries the count. */}
        <div className="inbox-head">
          <span className="dim small">{queue && queue.id !== queues[0]?.id ? `${queue.label} · ${shown.length} of ${items.length}` : aside}</span>
        </div>
        {items.length === 0 && empty}
        {items.length > 0 && shown.length === 0 && <Empty>Nothing in this queue.</Empty>}
        {/* Selection follows focus, so arrow keys, Home, End and typing a title all move
            through the list and show each item in the detail pane as they go. */}
        <Listbox aria-label={title} value={selected?.id ?? null} onValueChange={(next) => next && setSelectedId(next as string)}>
          {shown.map((item) => (
            <ListboxItem key={item.id} value={item.id} label={item.title} className="inbox-row">
              <span className="inbox-row-top">
                <span className={`kicker${item.tone ? ` tone-${item.tone}` : ''}`}>{item.kicker}</span>
                {item.age && <span className={`mono small${item.urgent ? ' is-urgent' : ' dim'}`}>{item.age}</span>}
              </span>
              <span className="inbox-row-title">{item.title}</span>
              <span className="dim small">{item.meta}</span>
            </ListboxItem>
          ))}
        </Listbox>
      </section>

      {/* Keyed on the item so each selection fades in rather than swapping in place. */}
      <article className="inbox-detail" aria-live="polite" key={selected?.id ?? 'none'}>
        {selected ? detail(selected) : <p className="dim">Nothing selected.</p>}
      </article>
    </div>
  )
}

/** The heading block every detail pane opens with. */
export function DetailHead({ kicker, tone, title, sub }: { kicker?: string; tone?: InboxItem['tone']; title: string; sub?: ReactNode }) {
  return (
    <div className="detail-head">
      {kicker && <span className={`kicker${tone ? ` tone-${tone}` : ''}`}>{kicker}</span>}
      <h2>{title}</h2>
      {sub && <span className="dim small">{sub}</span>}
    </div>
  )
}

/** Label and value pairs, for the facts about one item. */
export function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="facts">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
