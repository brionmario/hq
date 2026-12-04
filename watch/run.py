"""Reads the open issues on each watched repository and turns them into a feed entry.

The repositories here are personal projects, not ThunderID ones, so they are not measured
against anything: there is no parity question to ask of a resume builder. What matters is
whether something is sitting in one of them unanswered, which is a weekly question rather
than a daily one - a personal repository does not change between Tuesday and Wednesday,
and a daily entry saying so would only teach the eye to skip the feed.

One feed folder per project rather than one shared folder, because each project has its own
section in the sidebar and a feed folder is what a section reads. Splitting them also keeps
a failed read on one project from touching the other's page.

Issues are read through `parity.github`, which already wraps the `gh` CLI and holds no
token of its own. Passing no labels there lists every open issue, which is what is wanted:
these repositories have no label taxonomy to filter on.
"""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

import yaml

from parity.github import GitHubUnavailable, issues as open_issues


def config(path: Path) -> dict:
    """The `watch` section of the one configuration file, with its defaults applied."""
    cfg = (yaml.safe_load(Path(path).read_text()) or {})
    watch = cfg.get("watch") or {}
    projects = []
    for entry in watch.get("repos") or []:
        name = entry["repo"].split("/")[-1]
        projects.append({
            "repo": entry["repo"],
            "label": entry.get("label") or name,
            "feed": entry.get("feed") or name,
            "stale_after_days": entry.get("stale_after_days",
                                          watch.get("stale_after_days", 30)),
        })
    return {"projects": projects, "me": (cfg.get("github") or {}).get("me", "")}


def _detail(issue: dict, me: str) -> str:
    """The second line: how long it has been there, and who, if anyone, has it."""
    bits = [f"opened {issue['opened_days']} d ago"]
    if issue["idle_days"] >= 1 and issue["idle_days"] != issue["opened_days"]:
        bits.append(f"idle {issue['idle_days']} d")
    if issue["comments"] == 0:
        bits.append("no reply yet")
    else:
        bits.append(f"{issue['comments']} comment{'' if issue['comments'] == 1 else 's'}")
    who = list(issue["assignees"])
    bits.append("assigned to you" if me in who else
                f"assigned to {', '.join(who)}" if who else "unassigned")
    if issue["author"] and issue["author"] != me:
        bits.append(f"from {issue['author']}")
    return " · ".join(bits)


def _summary(label: str, items: list[dict], waiting: int) -> str:
    if not items:
        return f"Nothing open on {label}."
    sentence = f"{len(items)} open issue{'' if len(items) == 1 else 's'} on {label}."
    if waiting:
        sentence += (f" {waiting} waiting on a first reply."
                     if waiting > 1 else " One is waiting on a first reply.")
    return sentence


def entry(project: dict, me: str, date: str | None = None) -> dict:
    """One project's week, in the format feeds/README.md documents.

    A repository that cannot be read raises rather than producing an entry. The feed format
    has no way to say "could not ask", so an entry written after a failed read would be
    indistinguishable from one written over a genuinely quiet week - and the quiet reading
    is the one that gets believed. Failing loudly leaves last week's entry standing as the
    newest instead.

    `project` is set even though the page an item lands on is already the project, because
    the Today page draws every feed into one column: there, "Medmark" is the first thing
    worth knowing about a row. On the project's own page the issue's label is shown
    instead, which is the one thing the surroundings do not already say.

    `needsAction` is reserved for an issue somebody else opened that nobody has answered,
    because that is the only state on these repositories where the week passing actually
    costs something. An idle issue of your own is a backlog, and a backlog listed on the
    Today page under "Needs you" would be a standing false alarm.
    """
    try:
        found = open_issues(project["repo"], [], project["stale_after_days"])
    except GitHubUnavailable as exc:
        raise GitHubUnavailable(f"{project['repo']}: {exc}") from exc

    # Anything waiting on a first reply comes first, then the longest idle.
    found.sort(key=lambda i: (i["comments"] > 0, -i["idle_days"]))
    items = [
        {
            "title": issue["title"],
            "url": issue["url"],
            "detail": _detail(issue, me),
            "kind": next(iter(issue["labels"]), "") or "No label",
            "project": project["label"],
            **({"needsAction": True}
               if issue["author"] != me and issue["comments"] == 0 else {}),
        }
        for issue in found
    ]
    waiting = sum(1 for item in items if item.get("needsAction"))
    return {
        "date": date or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "summary": _summary(project["label"], items, waiting),
        "items": items,
    }


def collect(cfg: dict, date: str | None = None) -> dict:
    """Every watched project's entry, keyed by the feed folder it belongs in."""
    return {p["feed"]: entry(p, cfg["me"], date) for p in cfg["projects"]}
