# Train audio assets

Pre-recorded audio served by `src/routes/ai/train-assets.ts` (`GET /ai/opener`, `GET /ai/filler`). The
engine folder is selected server-side from `AI_TTS_PROVIDER`, so both packs can coexist and the frontend
stays engine-agnostic. Until the clips are generated the routes return `404` and the app degrades gracefully
(opener falls back to the live LLM+TTS path; fillers are skipped).

## Layout

```
openers/<engine>/<lang>/<gender>.mp3
fillers/<engine>/<lang>/<gender>/<bucket>-<variant>.mp3
```

- `engine` — `openai` | `cartesia`
- `lang` — `en` | `de` | `ru` | `uk`
- `gender` — `female` | `male`
- `bucket` — `cold` | `neutral` | `warm` (warmth level)
- `variant` — `1` | `2` | `3`

## Generating (live step — needs a TTS key + spend)

Run each generator against a gateway configured with the target engine (or direct-OpenAI mode):

```bash
# From gateway/ with .env pointing at the desired engine
bun --env-file=.env scripts/generate-openers.ts
bun --env-file=.env scripts/generate-fillers.ts
```

The engine folder is taken from `AI_TTS_PROVIDER` (gateway mode) or is `openai` (direct-OpenAI mode). Run
once per engine to fill both `cartesia/` and `openai/`.
