#!/usr/bin/env python3
"""Pack an args JSON file and a page-context script into ONE agent-browser eval payload.

Usage: python3 scripts/pack-eval.py <args.json> <script.js> <out.js>

Then run: agent-browser --session <S> eval --stdin < <out.js>

Produces a single JS expression `(window.__trainEvalArgs = <args>, <script>)` so args
injection and script execution happen in one eval. This replaces the old two-step
`{ printf ...; cat ...; } | agent-browser eval --stdin` pattern, which is a compound
shell command that agent harnesses (Claude Code auto mode) cannot auto-approve —
a background agent stalls forever on the resulting permission prompt.
"""
import json
import sys


def main() -> None:
    if len(sys.argv) != 4:
        sys.exit('usage: pack-eval.py <args.json> <script.js> <out.js>')
    args_path, script_path, out_path = sys.argv[1], sys.argv[2], sys.argv[3]
    with open(args_path) as f:
        args = json.load(f)  # validates the JSON before it reaches the browser
    with open(script_path) as f:
        script = f.read().strip()
    if script.endswith(';'):
        script = script[:-1]
    payload = '(window.__trainEvalArgs = ' + json.dumps(args) + ',\n' + script + ')'
    with open(out_path, 'w') as f:
        f.write(payload)
    print(out_path)


main()
