# `.claude/` — which file a setting belongs in

`settings.json` is committed. `settings.local.json` is git-excluded (`.gitignore:40`)
and never leaves the machine that wrote it. Claude Code merges them, local winning,
so anything that is true of *one machine* belongs in the local file and anything that
is true of *this repository* belongs in the committed one.

Neither file may carry comments: both are parsed as strict JSON and an unrecognised
top-level key is rejected outright, which is why this note is a separate file.

## The `hooks` block in `settings.json` belongs in `settings.local.json`

```json
"hooks": {
  "PreToolUse": [
    { "matcher": "Bash|Grep",  "hooks": [{ "type": "command", "command": "/Users/artem/.local/bin/graphify hook-guard search" }] },
    { "matcher": "Read|Glob",  "hooks": [{ "type": "command", "command": "/Users/artem/.local/bin/graphify hook-guard read" }] }
  ]
}
```

That command is an absolute path into one developer's home directory, on macOS. It
exists on exactly one machine. Every other checkout — the other developers, the
Windows box, the deploy runner — resolves it to nothing, so the block runs a hook
that cannot exist. That is why it keeps disappearing from working trees and showing
up as an unexplained modification to a file nobody edited.

Move it to `settings.local.json` rather than correcting the path here: a second
developer's path would *replace* the first one's, not join it, so there is no single
value this key can hold that is right for two machines.

`graphify` is also a personal tool, not a project dependency — nothing in
`package.json`, the deploy workflow or `CLAUDE.md`'s quality trio invokes it.

## What does belong in the committed `settings.json`

`permissions.allow` entries that describe *this project's* commands — `bun run:*`,
`git status:*`, the repo-relative `Edit(...)` paths. Those are the same on every
machine and are worth sharing.

Entries that name a PID, a one-off absolute path outside the repo, or a personal
account are per-machine by nature and belong in the local file.
