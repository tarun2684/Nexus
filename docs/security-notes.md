# Security notes: AI Sidekick and reward authority

## Trust boundaries

- Quest XP and coins come from the server's quest catalog. AI output schemas for generated quests, log matches, and weekly reviews do not contain reward fields.
- AI-generated quests remain inactive until the account owner accepts them. Accepting a quest only adds it to the board; the standard completion endpoint grants rewards later.
- Natural-language logging returns suggestions only. The player selects matches and explicitly confirms them through the normal completion endpoint.
- The activity text and history are serialized as JSON user data and sent in a separate provider user message. System instructions are fixed server-side. Provider output is parsed with strict Pydantic schemas; invalid output gets one retry.
- Unknown, duplicate, and confidence-below-0.6 quest matches are removed on the server.
- Each request is capped at 500 output tokens. A per-user daily call limit and monthly estimated spend ceiling are checked before calls. Provider errors return a friendly 503 and do not block normal gameplay.
- `disabled` is the default provider. Live model calls require explicit configuration and credentials.

## Automated checks

- `tests/test_ai_sidekick.py` checks that generated quest schemas reject XP, server-side difficulty maps set rewards, generated quests require acceptance, and injected text requesting XP does not create events. It also checks unknown, duplicate, and low-confidence match filtering.
- `tests/test_sprint3_api.py` checks that client-supplied XP/coins are rejected, completion retries are idempotent, and a tampered bearer token is rejected.
- These tests use fake AI responses; they do not validate provider-specific behavior or real account billing.

## Remaining external validation

Configure a provider and credentials before testing live prompts. Then run the two-account abuse checks against the deployed database, including repeated completions and malicious notes/captions/display names. The scheduled ARQ worker and production Redis deployment are not implemented yet.
