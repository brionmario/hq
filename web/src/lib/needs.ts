import type { Data, Issue, PullRequest } from './data'

export type NeedKind = 'merge' | 'reply' | 'bulk' | 'stalled' | 'no-review' | 'review' | 'feed'

export interface Need {
  kind: NeedKind
  label: string
  title: string
  /** GitHub login of whoever opened it, when it came from a pull request. */
  author?: string
  links: { text: string; url: string }[]
  note: string
  age: string
  urgent?: boolean
}

// The same change usually lands as one pull request per SDK repository, with the title
// reworded for each. Grouping on the author and the start of the title keeps those on one
// row, which is how they are reviewed and merged.
function grouped(prs: PullRequest[]): PullRequest[][] {
  const groups = new Map<string, PullRequest[]>()
  for (const pr of prs) {
    const key = `${pr.author}:${pr.title.slice(0, 32).toLowerCase()}`
    groups.set(key, [...(groups.get(key) ?? []), pr])
  }
  return [...groups.values()]
}

// What a row from a feed is called on the Today page. A source with no entry here is
// labelled with its folder name, which is wrong-looking enough to notice and add.
const FEED_LABEL: Record<string, string> = {
  'issue-audit': 'Audit',
  medmark: 'Medmark',
  opencv: 'OpenCV',
}

const link = (pr: PullRequest) => ({ text: `${pr.repo}#${pr.number}`, url: pr.url })

function span(values: number[]): string {
  const low = Math.min(...values)
  const high = Math.max(...values)
  return low === high ? `${low} d` : `${low}–${high} d`
}

const plural = (n: number) => `${n} ${n === 1 ? 'issue' : 'issues'}`

/** What is waiting on a decision, most actionable first. Derived, never hand-listed. */
export function needs({ parity, feeds }: Data): Need[] {
  const me = parity.me ?? ''
  const prs = (parity.pullRequests ?? []).filter((pr) => !pr.draft)
  const out: Need[] = []

  // Approved and still open: the only thing left is to merge it.
  for (const group of grouped(prs.filter((pr) => pr.review === 'APPROVED'))) {
    const mine = group[0].author === me
    out.push({
      kind: 'merge',
      label: 'Merge',
      title: group[0].title,
      author: group[0].author,
      links: group.map(link),
      note: `${mine ? 'yours' : group[0].author} · approved${group.length > 1 ? ` in all ${group.length}` : ''}`,
      age: `idle ${span(group.map((pr) => pr.idle_days))}`,
    })
  }

  // A comment on an issue I opened or joined that I have not answered. The same issue can
  // carry both labels, so it is taken once.
  const threads = new Map<string, Issue>()
  for (const issue of [...(parity.goodFirstIssues ?? []), ...(parity.issues ?? [])]) threads.set(issue.url, issue)
  const unanswered = [...threads.values()].filter((issue) => issue.waiting_on === 'me')
  for (const issue of unanswered.sort((a, b) => (b.waiting_days ?? 0) - (a.waiting_days ?? 0))) {
    out.push({
      kind: 'reply',
      label: 'Reply',
      title: issue.title,
      author: issue.waiting_from,
      links: [{ text: `${issue.repo}#${issue.number}`, url: issue.url }],
      note: `${issue.waiting_from} commented`,
      age: `waiting ${issue.waiting_days ?? 0} d`,
      urgent: (issue.waiting_days ?? 0) >= 14,
    })
  }

  // One card per person over the good-first-issue limit, with every issue they hold or
  // asked for, since the reply to them has to name all of it.
  const claims = new Map<string, { assigned: number; asked: number; issues: Issue[] }>()
  for (const issue of parity.goodFirstIssues ?? []) {
    for (const b of issue.bulk ?? []) {
      const claim = claims.get(b.login) ?? { assigned: b.assigned, asked: b.asked, issues: [] }
      claim.issues.push(issue)
      claims.set(b.login, claim)
    }
  }
  for (const [login, claim] of claims) {
    out.push({
      kind: 'bulk',
      label: 'Bulk claim',
      title: `${login} holds ${claim.assigned} good first ${claim.assigned === 1 ? 'issue' : 'issues'}${claim.asked ? ` and has asked for ${claim.asked} more` : ''}`,
      author: login,
      links: claim.issues.map((issue) => ({ text: `#${issue.number}`, url: issue.url })),
      note: 'one person may hold two',
      age: plural(claim.issues.length),
      urgent: claim.assigned > 2,
    })
  }

  // Someone else's finished work that has gone quiet without a review.
  const stalled = prs.filter((pr) => pr.stale && pr.review !== 'APPROVED' && pr.author !== me)
  for (const group of grouped(stalled)) {
    out.push({
      kind: 'stalled',
      label: 'Stalled',
      title: group[0].title,
      author: group[0].author,
      links: group.map(link),
      note: `${group[0].author} · no review yet`,
      age: `open ${span(group.map((pr) => pr.opened_days))}`,
      urgent: true,
    })
  }

  const unreviewed = prs.filter((pr) => pr.stale && pr.review !== 'APPROVED' && pr.author === me)
  if (unreviewed.length) {
    out.push({
      kind: 'no-review',
      label: 'No review',
      title:
        unreviewed.length === 1
          ? unreviewed[0].title
          : `${unreviewed.length} of your pull requests have gone quiet without a review`,
      author: me,
      links: unreviewed.map(link),
      note: 'yours · waiting on a reviewer',
      age: `idle ${span(unreviewed.map((pr) => pr.idle_days))}`,
    })
  }

  // Opened in the last couple of days by someone else, so a first look is still timely.
  const fresh = prs.filter((pr) => pr.opened_days <= 2 && pr.author !== me && pr.review !== 'APPROVED')
  for (const group of grouped(fresh)) {
    out.push({
      kind: 'review',
      label: 'Review',
      title: group[0].title,
      author: group[0].author,
      links: group.map(link),
      note: `${group[0].author} · new`,
      age: `open ${span(group.map((pr) => pr.opened_days))}`,
    })
  }

  // Anything a feed marked as needing action, from the most recent entry of each source.
  for (const [source, entries] of Object.entries(feeds)) {
    for (const item of entries[0]?.items ?? []) {
      if (!item.needsAction) continue
      out.push({
        kind: 'feed',
        label: FEED_LABEL[source] ?? source,
        title: item.title,
        links: item.url ? [{ text: 'open', url: item.url }] : [],
        note: [item.project ?? item.kind, item.detail].filter(Boolean).join(' · '),
        age: entries[0].date,
      })
    }
  }

  return out
}
