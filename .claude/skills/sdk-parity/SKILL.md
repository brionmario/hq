---
name: sdk-parity
description: Generate and triage the ThunderID DX dashboard - cross-SDK feature parity, open pull requests across the SDK repos, and open Developer Experience issues. Use when asked what is missing from an SDK, whether a flow capability is supported everywhere, what is in flight or stalled, what DX issues are outstanding, or to regenerate the dashboard. Also use after a new executor, input type, flow element, or specification row lands.
---

# ThunderID SDK parity

Answers one question: can every SDK handle everything the product can send it? A flow is
assembled from executors and rendered from elements the server emits. Where an SDK cannot
handle one, an application built on it breaks at that step and nothing earlier says so.

## Generate

```sh
python3 -m parity --json web/public/data/parity.json
```

Add `--axis executor|input|element|surface|config|extra` for one axis as a text table, and
`--quiet` to suppress the text summary. Read `web/public/data/parity.json` when you need
the data; the dashboard in `web/` renders from that file and nothing else is generated.

To see it, run `npm run dev` in `web/`. How a verdict is reached is explained on the
dashboard's own "How parity is measured" page (`web/src/pages/About.tsx`), so an answer
about that belongs there, not in a comment on the matrix.

If a checkout is missing, the run stops and names the path. Fix `parity.config.yaml`; do
not comment an SDK out, because a dropped column reads as "no gaps here".

The counts above the tables filter them: *short in at least one SDK*, *supported by no
SDK*, *with no detector yet*. In `web/public/data/parity.json` the same subsets are a capability whose
`sdks` values are all `missing`, and one whose values are all `unknown`.

## The live pages

Pull requests, DX issues and good first issues are read from GitHub at generation time
through the `gh` CLI, and are in `web/public/data/parity.json` under `pullRequests`,
`issues` and `goodFirstIssues`. An idle pull
request and an unassigned issue are findings in their own right; a change open in one SDK
repository and nowhere else is the parity page's problem arriving early.

### Good first issues

The list exists for four things. Report against each of them, in this order, every time
good first issues are analysed:

1. **Nobody interested is missed.** `interested` names the outside contributors who asked
   for an issue and do not hold it. An unassigned issue with a non-empty `interested` is
   someone waiting to be told yes.
2. **Bulk claims are flagged.** One person may hold at most two (`max_per_person` in
   `parity.config.yaml`). `bulk` on an issue lists anyone on it who is on more than that,
   counting an issue once if it is assigned to them, has their open pull request, or
   they asked for it, with each count and the `total`. Name the person and every
   issue involved, not just the count.
3. **No reply is missed.** `waiting_on` says whose move it is, from who commented last
   (bots do not count). `"me"` is an issue I opened or commented on where someone else
   has commented since. `"maintainers"` is an outside contributor's comment no maintainer
   has answered. `waiting_from` and `waiting_days` name the commenter and the age.
4. **Stale issues are flagged.** `stale` is true past `stale_after_days` without activity.
   An assigned issue gone stale is worse than an unassigned one: it is blocked by someone
   who has left.

`pulls` lists the open pull requests that would close an issue, with their authors. Who is
working on an issue is the pull request author first, then the assignee, then whoever
asked: the contributor board page draws exactly that, one column per stage.

`interested` is matched on the wording of a comment, so read the thread before telling
anyone they are over the limit.

If a live section says it could not be read, that is a failed call, not an empty result.
Never report it as "nothing open".

## What changed since the last run

`snapshots/` holds one file of verdicts per run. Compare against any of them:

```sh
python3 -m parity --baseline snapshots/2026-08-04.json --quiet
```

A **regression** is a capability an SDK handled before and does not now, and is the first
thing to chase: something broke. A **new capability already short** is the product moving
ahead, which is expected. Do not report them as the same finding, and do not read a falling
percentage as a regression: the denominator grows whenever the product does.

## Triage, in this order

1. **Supported by no SDK.** The product can emit it and nothing handles it. Decide which:
   the SDKs have not caught up, or the capability was never meant to reach a client. If the
   second, the bug is in the backend emitting a client-facing status, not in the SDKs.
2. **Partial.** More urgent than it looks. The SDK starts the step and stalls partway, so
   it fails in front of a user rather than at build time. The cell's tooltip and the JSON
   `reason` name exactly what is unhandled.
3. **Unverified.** No detector could decide it. Resolve it by reading the executor and
   adding a `detect` entry to `catalogue/overrides.yaml` - never by assuming.
4. **Stale overrides.** An override names a capability that no longer exists upstream.
   Find what replaced it before deleting the entry.

## Reading the detail

Each row in the HTML expands. In `web/public/data/parity.json` the same thing is `sdks.<id>.parts` (each
artifact the capability needs, with `found` and `evidence`), `sdks.<id>.tests` (that SDK's
own suite) and the row's product-suite references.

Quote the part, never the verdict. "Partial" is not a finding; "renders no `CONSENT_INPUT`,
though it does submit `consent_decisions`" is.

Coverage of an implementation and coverage by a test are separate claims. Do not report an
untested capability as a gap in implementation, and do not report a tested one as safe if the
implementation parts are crossed.

## Columns are repositories

A column covers every package in its repository. *Missing* means absent from all of them,
and the detail lists every package, marking the ones that carry the part.

Not every package is meant to carry every part, so check what a package is for before calling
an absence a gap: `node` without `OTP_INPUT` is correct, `vue` without it is not. Name the
packages: "in react and nuxt, not vue" beats "in the JavaScript SDK".

If every E2E cell reads zero, suspect the configuration before the tests: a declared suite
that indexes no files is reported as a warning at the top of the page and on stderr, and the
workflow fails on it.

## Reading a verdict

Every `Supported` cites `file:line` in the SDK. Before reporting a gap to someone, open the
evidence for the SDKs that do have it and check the missing one really lacks it rather than
spelling it differently - a different spelling is an `aliases` entry, not a gap.

`Missing` on the *Operations beyond the specification* axis is not automatically a defect.
An operation no SDK was asked for is either something that belongs in the specification and
in all four, or something that should not be public. Say which you think it is.

## Do not

- Do not edit anything under `parity/` to make a specific row come out differently. The
  extractors are general; a wrong row means a wrong detector or a missing override.
- Do not hand-list capabilities anywhere. Everything is discovered from source, which is
  what makes a new executor show up without anyone remembering to add it.
- Do not report a percentage as progress without saying what moved. The denominator changes
  whenever the product grows a capability, so coverage can fall while nothing regressed.

## Filing the gaps

`brion-skills:thunderid-create-dx-task` files these as GitHub issues. One issue per
capability per SDK, naming the flow that breaks and the evidence line, beats one issue
listing forty rows.
