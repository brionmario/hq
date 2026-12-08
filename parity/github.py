"""Collects the live side of the dashboard: open pull requests, DX issues and good first
issues.

Parity is derived from source and is true of a commit. These two are true of a moment, so
they are fetched when the report is generated and stamped with that time. Everything goes
through the `gh` CLI, which already holds the credentials locally and on a runner, so this
module never handles a token itself.

A failure here degrades rather than fails: the section says it could not be fetched, and a
warning goes to the top of the page. An empty list is a real answer and must not be
confused with a broken one, because "no open pull requests" and "could not ask" look
identical once rendered.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from datetime import datetime, timezone


class GitHubUnavailable(RuntimeError):
    pass


def _gh(args, timeout=60):
    if not shutil.which("gh"):
        raise GitHubUnavailable("the gh CLI is not installed")
    proc = subprocess.run(["gh", *args], capture_output=True, text=True, timeout=timeout)
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout).strip().splitlines()
        raise GitHubUnavailable(detail[-1] if detail else "gh exited non-zero")
    return json.loads(proc.stdout or "[]")


def _labels(row) -> list:
    """Name and colour, so the page can draw a label the way GitHub does."""
    return [{"name": l["name"], "color": l.get("color") or ""} for l in row.get("labels") or []]


def _age_days(iso: str) -> int:
    when = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return (datetime.now(timezone.utc) - when).days


PR_FIELDS = ("number,title,author,createdAt,updatedAt,isDraft,labels,"
             "reviewDecision,additions,deletions,url")


def pull_requests(repos, stale_after=14) -> list:
    """Open pull requests across the tracked repositories, newest activity first."""
    out = []
    for repo in repos:
        rows = _gh(["pr", "list", "--repo", repo, "--state", "open",
                    "--limit", "200", "--json", PR_FIELDS])
        for pr in rows:
            out.append({
                "repo": repo.split("/")[-1],
                "number": pr["number"],
                "title": pr["title"],
                "url": pr["url"],
                "author": (pr.get("author") or {}).get("login", "unknown"),
                "draft": pr.get("isDraft", False),
                "review": pr.get("reviewDecision") or "",
                "labels": _labels(pr),
                "opened_days": _age_days(pr["createdAt"]),
                "idle_days": _age_days(pr["updatedAt"]),
                "additions": pr.get("additions", 0),
                "deletions": pr.get("deletions", 0),
            })
            out[-1]["stale"] = out[-1]["idle_days"] >= stale_after and not out[-1]["draft"]
    out.sort(key=lambda p: (-p["idle_days"], p["repo"], p["number"]))
    return out


ISSUE_FIELDS = ("number,title,labels,milestone,assignees,author,createdAt,updatedAt,"
                "url,comments,closedByPullRequestsReferences")


def open_pulls(repo) -> dict:
    """Open pull requests in one repository by number, for telling who is working on what.

    An issue only names the pull requests that would close it, not who wrote them or
    whether they are still open, and a contributor who opens one without being assigned
    is working on the issue all the same.
    """
    rows = _gh(["pr", "list", "--repo", repo, "--state", "open", "--limit", "1000",
                "--json", "number,author,isDraft,url"], timeout=120)
    return {pr["number"]: {"number": pr["number"], "url": pr["url"],
                           "author": (pr.get("author") or {}).get("login", "unknown"),
                           "draft": pr.get("isDraft", False)} for pr in rows}


# How GitHub describes a commenter who can act on the repository. Anyone else is outside.
MAINTAINER = {"OWNER", "MEMBER", "COLLABORATOR"}


def _waiting(issue, me, maintainers=()) -> dict:
    """Whose move it is, read from who spoke last.

    Waiting on `me`: an issue I opened or commented on, where someone else has commented
    since. Waiting on maintainers: the last word is an outside contributor's and nobody
    who can act on the repository has answered it. The first wins when both hold, since I
    am one of the maintainers and the thread is already mine.

    Bots are skipped: a stale-bot nudge is not a reply, and must not clear the wait.

    GitHub only reports MEMBER for people whose membership the token can see, so a token
    from outside the organisation undercounts maintainers. `maintainers` names them
    explicitly for that case.
    """
    comments = [c for c in issue.get("comments") or []
                if not (c.get("author") or {}).get("is_bot")
                and not ((c.get("author") or {}).get("login") or "").endswith("[bot]")]
    if not comments:
        return {}
    login = lambda c: (c.get("author") or {}).get("login", "")
    last = comments[-1]
    by = login(last)
    found = {"waiting_from": by, "waiting_days": _age_days(last["createdAt"])}
    involved = (issue.get("author") or {}).get("login") == me or any(login(c) == me for c in comments)
    if me and involved:
        return {"waiting_on": "me", **found} if by != me else {}
    if by != me and by not in maintainers and last.get("authorAssociation") not in MAINTAINER:
        return {"waiting_on": "maintainers", **found}
    return {}


# How a newcomer asks for an issue. Deliberately narrow: counting every comment as a claim
# would accuse people who were only discussing the problem.
INTEREST = re.compile(
    r"\b(assign|work(ing)? on|take (this|it)|pick (this|it)|interested|"
    r"can i|could i|may i|i'?d like|i would like|i'?ll (take|fix|do)|contribut)", re.I)


def _interested(issue, me, maintainers=()) -> list:
    """Outside contributors who asked for this issue and were not given it."""
    assigned = {a["login"] for a in issue.get("assignees") or []}
    out = []
    for c in issue.get("comments") or []:
        author = c.get("author") or {}
        login = author.get("login", "")
        if (not login or author.get("is_bot") or login.endswith("[bot]") or login == me
                or login in maintainers or login in assigned or login in out
                or c.get("authorAssociation") in MAINTAINER):
            continue
        if INTEREST.search(c.get("body") or ""):
            out.append(login)
    return out


def flag_bulk(rows, limit=2) -> None:
    """Mark the people on more issues than one person may have.

    Good first issues are for spreading the work across newcomers, so one person is meant
    to be on at most `limit`. Being on one is being assigned, having an open pull request
    against it, or having asked for it: a pull request opened without an assignment takes
    the issue just as surely, and asking for five is collecting them whether or not anyone
    said yes. Each issue counts once per person however many of those are true.

    Everyone over is named on every issue they touch, with the counts, so the reply can be
    specific.
    """
    held, pulled, asked = {}, {}, {}
    for row in rows:
        for login in row["assignees"]:
            held.setdefault(login, set()).add(row["number"])
        for pr in row.get("pulls") or []:
            pulled.setdefault(pr["author"], set()).add(row["number"])
        for login in row.get("interested", []):
            asked.setdefault(login, set()).add(row["number"])
    empty = set()
    on = {login: held.get(login, empty) | pulled.get(login, empty) | asked.get(login, empty)
          for login in {*held, *pulled, *asked}}
    for row in rows:
        row["bulk"] = [
            {"login": login,
             "assigned": len(held.get(login, empty)),
             "pulls": len(pulled.get(login, empty)),
             # Asked for and not otherwise theirs, so the three never count an issue twice
             # between "has" and "wants".
             "asked": len(asked.get(login, empty) - held.get(login, empty) - pulled.get(login, empty)),
             "total": len(on[login])}
            for login, numbers in on.items()
            if row["number"] in numbers and len(numbers) > limit]


def issues(repo, labels, stale_after=60, me="", maintainers=(), pulls=None) -> list:
    """Open issues in one repository carrying every one of `labels`."""
    args = ["issue", "list", "--repo", repo, "--state", "open",
            "--limit", "300", "--json", ISSUE_FIELDS]
    for label in labels:
        args += ["--label", label]
    out = []
    for issue in _gh(args):
        names = [l["name"] for l in issue.get("labels") or []]
        out.append({
            "repo": repo.split("/")[-1],
            "number": issue["number"],
            "title": issue["title"],
            "url": issue["url"],
            "labels": _labels(issue),
            "kind": next((n for n in names if n.startswith("Type/")), ""),
            "theme": next((n for n in names if n.startswith("Theme/")), ""),
            "priority": next((n for n in names if n.startswith("Priority/")), ""),
            "milestone": (issue.get("milestone") or {}).get("title", ""),
            "assignees": [a["login"] for a in issue.get("assignees") or []],
            "author": (issue.get("author") or {}).get("login", "unknown"),
            # gh returns the comment objects here, not a count.
            "comments": len(issue.get("comments") or []),
            "opened_days": _age_days(issue["createdAt"]),
            "idle_days": _age_days(issue["updatedAt"]),
            **_waiting(issue, me, maintainers),
            "interested": _interested(issue, me, maintainers),
            # Only the linked pull requests that are still open; `pulls` is None when the
            # caller did not ask, and the field is then left out rather than left empty.
            **({"pulls": [pulls[ref["number"]]
                          for ref in issue.get("closedByPullRequestsReferences") or []
                          if ref["number"] in pulls]} if pulls is not None else {}),
        })
        out[-1]["stale"] = out[-1]["idle_days"] >= stale_after
    out.sort(key=lambda i: (i["kind"], -i["opened_days"]))
    return out


def collect(cfg) -> dict:
    """Everything the live sections need, with per-section failure kept separate.

    One section failing must not blank the other: they are different calls and a token that
    can read one repository may not read another.
    """
    gh_cfg = (cfg or {}).get("github") or {}
    result = {"pull_requests": None, "issues": None, "good_first_issues": None,
              "errors": []}
    me = gh_cfg.get("me", "")
    maintainers = set(gh_cfg.get("maintainers") or [])

    prs = gh_cfg.get("pull_requests") or {}
    if prs.get("repos"):
        try:
            result["pull_requests"] = pull_requests(
                prs["repos"], prs.get("stale_after_days", 14))
        except Exception as exc:
            result["errors"].append(f"Open pull requests could not be fetched: {exc}")

    iss = gh_cfg.get("issues") or {}
    if iss.get("repo"):
        try:
            result["issues"] = issues(
                iss["repo"], iss.get("labels") or [], iss.get("stale_after_days", 60),
                me, maintainers)
        except Exception as exc:
            result["errors"].append(f"Issues could not be fetched: {exc}")

    gfi = gh_cfg.get("good_first_issues") or {}
    if gfi.get("repo"):
        try:
            result["good_first_issues"] = issues(
                gfi["repo"], gfi.get("labels") or [], gfi.get("stale_after_days", 60),
                me, maintainers, open_pulls(gfi["repo"]))
            # A maintainer holding several is ownership, not collecting.
            flag_bulk(result["good_first_issues"], gfi.get("max_per_person", 2))
            for row in result["good_first_issues"]:
                row["bulk"] = [b for b in row["bulk"] if b["login"] != me and b["login"] not in maintainers]
        except Exception as exc:
            result["errors"].append(f"Good first issues could not be fetched: {exc}")

    return result
