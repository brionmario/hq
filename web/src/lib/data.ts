import { useEffect, useState } from 'react'

export type Status = 'supported' | 'partial' | 'missing' | 'unknown' | 'na'

export const STATUS_LABEL: Record<Status, string> = {
  supported: 'Supported',
  partial: 'Partial',
  missing: 'Missing',
  unknown: 'Undetermined',
  na: 'Not applicable',
}

export const AXES: Record<string, string> = {
  executor: 'Flow executors',
  input: 'Flow input types',
  element: 'Flow element types',
  surface: 'Client surface',
  config: 'Configuration keys',
  extra: 'Operations beyond the specification',
}

export interface Part {
  name: string
  kind: string
  found: boolean
  evidence: string[]
}

export interface Finding {
  status: Status
  evidence: string[]
  reason: string
  matchMode: 'all' | 'any'
  parts: Part[]
  tests: { term: string; at: string }[]
}

export interface Capability {
  axis: string
  key: string
  name: string
  group: string
  origin: string
  notes: string
  scored?: boolean
  inputs: { identifier: string; type: string }[]
  sdks: Record<string, Finding>
}

export interface Sdk {
  id: string
  label: string
  commit: string
  remote: string
  units?: string[]
}

export interface Label {
  name: string
  /** Six hex digits without the hash, as GitHub stores it. Empty when unknown. */
  color: string
}

/** Data written before labels carried a colour has bare names. */
export function labelsOf(raw: (Label | string)[] | undefined): Label[] {
  return (raw ?? []).map((l) => (typeof l === 'string' ? { name: l, color: '' } : l))
}

export interface PullRequest {
  repo: string
  number: number
  title: string
  url: string
  author: string
  draft: boolean
  review: string
  labels?: (Label | string)[]
  opened_days: number
  idle_days: number
  additions: number
  deletions: number
  stale: boolean
}

export interface Issue {
  repo: string
  number: number
  title: string
  url: string
  kind: string
  theme: string
  labels?: (Label | string)[]
  milestone?: string
  assignees: string[]
  author?: string
  comments: number
  opened_days: number
  idle_days: number
  stale: boolean
  /** Whose move it is, from who commented last. Absent when nobody is being waited on. */
  waiting_on?: 'me' | 'maintainers'
  /** Who left the comment that is waiting, and how long ago. */
  waiting_from?: string
  waiting_days?: number
  /** Outside contributors who asked for the issue and do not hold it. */
  interested?: string[]
  /** People on this issue who are on more issues than one person may be: assigned, with an
   *  open pull request, or asked for. `total` counts each issue once. */
  bulk?: { login: string; assigned: number; pulls?: number; asked: number; total?: number }[]
  /** Open pull requests that would close the issue. Absent when they were not read. */
  pulls?: { number: number; url: string; author: string; draft: boolean }[]
}

export interface Parity {
  generated: string
  product: { commit: string; remote: string }
  sdks: Sdk[]
  me?: string
  repoUrl?: string
  warnings?: string[]
  staleOverrides: string[]
  // null means the read failed, which is not the same as an empty list.
  pullRequests: PullRequest[] | null
  issues: Issue[] | null
  goodFirstIssues?: Issue[] | null
  capabilities: Capability[]
}

export type Counts = Record<Status, number>

export interface Move {
  uid: string
  axis: string
  name: string
  sdk: string
  from: Status
  to: Status
}

export interface History {
  snapshots: {
    date: string
    generated: string
    capabilities: number
    sdks: Record<string, Counts>
  }[]
  diff: {
    baseline: string
    added: { uid: string; axis: string; name: string; sdks: Record<string, Status> }[]
    improvements: Move[]
    regressions: Move[]
    removed: { uid: string; axis: string; name: string }[]
  } | null
}

export interface FeedItem {
  title: string
  url?: string
  detail?: string
  kind?: string
  project?: string
  needsAction?: boolean
}

export interface FeedEntry {
  date: string
  summary: string
  items: FeedItem[]
}

export type Feeds = Record<string, FeedEntry[]>

export interface Data {
  parity: Parity
  history: History
  feeds: Feeds
}

async function get<T>(name: string): Promise<T> {
  const response = await fetch(`data/${name}.json`, { cache: 'no-cache' })
  if (!response.ok) throw new Error(`data/${name}.json returned ${response.status}`)
  return response.json() as Promise<T>
}

export function useData(): { data?: Data; error?: string } {
  const [state, setState] = useState<{ data?: Data; error?: string }>({})
  useEffect(() => {
    Promise.all([get<Parity>('parity'), get<History>('history'), get<Feeds>('feeds')])
      .then(([parity, history, feeds]) => setState({ data: { parity, history, feeds } }))
      .catch((error: Error) => setState({ error: error.message }))
  }, [])
  return state
}

/** Supported as a share of what applies to the SDK. `na` is left out of both sides. */
export function share(counts: Counts): number {
  const applicable = counts.supported + counts.partial + counts.missing + counts.unknown
  return applicable ? counts.supported / applicable : 0
}

export function scored(parity: Parity): Capability[] {
  return parity.capabilities.filter((c) => c.scored !== false)
}

export function days(n: number): string {
  if (n <= 0) return 'today'
  return `${n} d`
}

export function ago(n: number): string {
  return n <= 0 ? 'today' : `${n} d ago`
}

export function shortDate(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

export function weekday(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`)
  return date.toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}
