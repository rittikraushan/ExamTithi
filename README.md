# ExamTithi

ExamTithi watches official public pages of Indian exam bodies (school boards, central/state recruitment, entrance exams, universities, and scholarships) for new official notices, extracts key facts, displays them on a fast public website, and notifies subscribers at zero recurring cost.

> **Disclaimer:** Unofficial. Always verify all dates, eligibility rules, and notices on the official exam authority website.

*(Note: Built from the ExamRadar zero-cost specification; the project name is **ExamTithi**.)*

## Repository Layout

- `pipeline/` — Python package `examtithi` (CLI, scrapers, extraction, tests)
- `web/` — Next.js + TypeScript web application (deployed on Vercel Hobby)
- `docs/` — Service verification, source inventory, metrics, and runbooks
- `.github/workflows/` — Continuous integration and scheduled pipeline workflows

## Local Setup

### 1. Python Pipeline (`pipeline/`)

```powershell
python -m venv pipeline\.venv
pipeline\.venv\Scripts\Activate.ps1
pip install -r pipeline\requirements-dev.txt
pip install --no-deps -e pipeline
python -m examtithi --version
ruff check pipeline
pytest pipeline
```

### 2. Web App (`web/`)

```powershell
cd web
npm ci
npm run lint
npx tsc --noEmit
npm run build
npm run dev
```

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
