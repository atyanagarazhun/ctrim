# ctrim

Trim a conversation JSON file down to a token ceiling before you send it to a model. Oldest turns are dropped first; system messages and anything marked `pinned` stay put.

```console
$ ctrim chat.json --max-tokens 3000
{
  "model": "small-chat",
  "messages": [
    { "role": "system", "content": "You are terse." },
    { "role": "user", "content": "what changed in the log archive job?" }
  ]
}
```

The trimmed file keeps the fields it started with; only the messages array shrinks.

Edge cases the CLI handles:

- a single oversized turn exits 1 instead of looping
- `pinned: true` on any message keeps it regardless of age
- a missing `messages` array fails with exit code 2 before anything is written

## How it works

Token counts are estimates: four characters per token plus four tokens of per-message overhead. That is accurate enough for budgeting and cheap enough to run on every request.

1. Parse the file and total the estimated tokens.
2. While the total exceeds the ceiling, remove the oldest message that is not protected.
3. Stop when the budget fits or only protected messages remain.

`role: "system"` messages are protected by default. Any message with `"pinned": true` is protected too.

## Options

| flag | default | meaning |
| --- | --- | --- |
| `--max-tokens <n>` | required | token ceiling for the result |
| `--reserve <n>` | `0` | tokens held back for the model reply |
| `--drop-system` | off | let system messages be trimmed |
| `--dry-run` | off | print counts instead of JSON |
| `--compact` | off | emit single-line JSON |

## Output and exit codes

Trimmed JSON goes to stdout. With `--dry-run` you get message and token counts instead.

- `0` the conversation fits the ceiling
- `1` protected messages alone exceed the ceiling
- `2` bad arguments or unreadable input

## Project layout

- `src/trim.ts` parsing, token estimates, trimming
- `src/cli.ts` flag handling and output
- `tests/trim.test.ts` node:test coverage

## Development and tests

```console
node --experimental-strip-types --test tests/
```

Node 22 built-ins only, no dependencies.

## Limitations

The estimator is a heuristic, not a tokenizer, so dense code or non-Latin text can land above the real count. Leave `--reserve` headroom for that.
