# Feeds

Anything that is not derived from the ThunderID sources arrives here as a file. Each source
has its own folder and writes one JSON file per day, named for the date:

```
feeds/
  issue-audit/2026-12-04.json   written by the ThunderID daily issue audit job
  personal/2026-12-04.json      written from a personal Claude account
```

Pushing a file rebuilds the site. A new folder is a new source: it is read without any
change to the app, though it only gets a page of its own once one is added in `web/`.

## Entry format

```json
{
  "date": "2026-12-04",
  "summary": "One sentence for the morning page.",
  "items": [
    {
      "title": "What happened",
      "url": "https://example.com/optional-link",
      "detail": "Anything worth a second line",
      "kind": "Bug",
      "project": "which project, for personal entries",
      "needsAction": true
    }
  ]
}
```

Only `title` is required on an item. `date` falls back to the file name. An item marked
`needsAction` is also listed under **Needs you** on the Today page, for as long as it is in
the most recent entry of its source.

A file that is not valid JSON is skipped with a warning in the build log, so one bad entry
does not blank the feed.

This repository and its site are public. Do not write anything here that should not be.
