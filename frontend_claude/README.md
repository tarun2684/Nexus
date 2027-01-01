# Nexus frontend (low-poly RPG redesign)

An alternative to `frontend/`, built on the same API.

Design canvas: https://claude.ai/artifact/9QppzgM8gS2sUQ5jq5zoJk

```powershell
npm install
npm run dev
```

Runs on http://localhost:3100 and proxies `/api` to the backend on port 8000.

`src/api.ts` and `src/offlineQueue.ts` are copies of the ones in `frontend/`; keep them in step when the API changes.
