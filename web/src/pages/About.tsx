import { SectionHead, StatusMark } from '../components/common'
import type { Status } from '../lib/data'
import { href, ROUTES } from '../lib/router'

const AXIS_SOURCES: [string, string][] = [
  ['Flow executors', 'backend/internal/flow/executor: which ones can reach a client, and the inputs each declares'],
  ['Flow input types', 'backend/pkg/thunderidengine/providers/constants.go'],
  ['Flow element types', "the console's element palette, frontend/apps/console/.../models/elements.ts"],
  ['Client surface', 'the Client surface tables in the SDK specification'],
  ['Configuration keys', 'the Configuration tables in the SDK specification'],
  ['Operations beyond the specification', "the union of every SDK's own client surface, minus the specified operations"],
]

const VERDICTS: [Status, string][] = [
  ['supported', "Evidence found in the SDK's own source, cited as file and line."],
  ['partial', 'The SDK handles some of what the capability needs and would stall on the rest.'],
  ['missing', 'The product can emit this and nothing in the SDK handles it.'],
  ['unknown', 'No detector can decide it. It needs a human, and says so rather than guessing.'],
  ['na', 'Cannot apply on the platform, with a stated reason, or is not an SDK obligation.'],
]

export function About() {
  return (
    <article className="prose">
      <p><a href={href(ROUTES.parity)}>Back to SDK parity</a></p>
      <SectionHead level={1} title="How parity is measured" />
      <p>
        A flow is assembled from executors and rendered from elements the server sends to the client. Where an SDK cannot handle one of them, an
        application built on that SDK breaks at the step the user reaches it, and nothing before then says so. The parity page exists to find those
        before a user does.
      </p>

      <h2>What is measured</h2>
      <p>Nothing is hand-listed. Six axes are rediscovered from source on every run, so a capability added upstream appears on the next run rather than when someone remembers it.</p>
      <table className="table">
        <thead><tr><th scope="col">Axis</th><th scope="col">Source of truth</th></tr></thead>
        <tbody>{AXIS_SOURCES.map(([axis, source]) => <tr key={axis}><th scope="row">{axis}</th><td className="muted">{source}</td></tr>)}</tbody>
      </table>
      <p>
        The last axis is the one that catches a method the JavaScript SDK grew and nobody else did. The specification names that position as the usual
        origin of a parity gap, so it is scored like everything else rather than left to memory.
      </p>

      <h2>Which executors count</h2>
      <p>
        An executor is scored only when it can actually reach a client, which is decided by whether it emits <code>USER_INPUT_REQUIRED</code> or{' '}
        <code>EXTERNAL_REDIRECTION</code>. Go struct embedding is followed, so <code>GithubOAuthExecutor</code> inherits the verdict from the OAuth
        executor it wraps. The rest are shown as not applicable, so you can see they were considered rather than missed.
      </p>

      <h2>Verdicts</h2>
      <table className="table">
        <tbody>{VERDICTS.map(([status, meaning]) => <tr key={status}><th scope="row" className="plain"><StatusMark status={status} /></th><td className="muted">{meaning}</td></tr>)}</tbody>
      </table>
      <p>Nothing is scored as supported without evidence. An unproven pass is worse than an open question, because it closes a gap nobody then looks at.</p>

      <h2>Columns are repositories</h2>
      <p>
        Each column covers every package in its repository. A cell reads missing only when nothing in any of them has it. Expanding a row breaks every
        part down package by package, so divergence inside one repository is visible: a capability in react and not in vue is as real a gap as one in
        JavaScript and not in Swift.
      </p>
      <p>
        Every package is listed, with the ones carrying the part marked. The rest are drawn plainly rather than as faults, because not every package is
        meant to carry every part and the page cannot tell which absences are deliberate.
      </p>

      <h2>End-to-end coverage</h2>
      <p>
        The E2E column counts how many SDK suites reference a capability at all. Implementation and test coverage are separate claims: an SDK can render
        an input that nothing ever exercises. Mobile suites are Maestro flows keyed on <code>thunderid-field-&lt;identifier&gt;</code>, which is the same
        identifier the executor declares, so a test is tied to the capability it covers rather than guessed at from a filename. The JavaScript suite is
        Playwright, matched the same way.
      </p>

      <h2>When something needs a human</h2>
      <p>
        <strong>Supported by no SDK</strong> means the product can emit it and nothing handles it, which is either the SDKs not catching up or a
        capability that was never meant to reach a client. <strong>Undetermined</strong> means it was discovered but nothing can prove an SDK handles
        it, usually because the executor builds its prompt at runtime. <strong>Stale overrides</strong> name a capability that no longer exists
        upstream.
      </p>
      <p>
        Judgement that derivation cannot make lives in <code>catalogue/overrides.yaml</code>, and only three kinds: an operation an SDK implements under
        a different name, a capability that genuinely cannot apply on a platform with its reason, and an extra detector for a capability with no wire
        literal to search for.
      </p>
    </article>
  )
}
