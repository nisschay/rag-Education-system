# RAG Education System

Upload your course files and study with a tutor that answers from them and shows its sources.

**[Try the demo](https://rag-education-system.vercel.app/demo)** (sample files, no account needed)

[![A chat about cell biology, with a table and numbered sources](docs/chat.png)](https://rag-education-system.vercel.app/demo)

The demo runs in your browser. Its suggested questions have prepared answers, and anything else you ask searches the sample files. The AI tutor needs the API, which is not hosted at the moment. You can [run it yourself](#run-it-locally).

## What it does

- Reads PDF, DOCX and PPTX files, and says why when it cannot
- Cites the page or slide behind each fact, and opens the passage when you select it
- Says so when your files do not cover the question
- Streams answers with tables and formulas, and understands follow-up questions
- Keeps each course separate

## How it works

1. The text of each page or slide is split into chunks of 350 words that overlap by 60.
2. Gemini turns every chunk into a vector, which is stored next to its text.
3. A question is turned into a vector too, together with the question before it, so "explain that more simply" finds the right passages.
4. The six closest chunks go to Gemini as numbered passages. The numbers it cites are matched back to files and pages.

| Part | Built with |
|---|---|
| Web app | React, Vite, Tailwind CSS |
| API | FastAPI, SQLAlchemy |
| Data | PostgreSQL or SQLite |
| AI | Google Gemini |

Some choices worth knowing:

- **There is no vector database.** A course has at most a few thousand chunks, so comparing against all of them takes milliseconds, is exact, and leaves one thing to host and back up.
- **Every course route goes through one ownership check,** so nobody can reach another person's files.
- **Uploaded files are not kept,** only their text.
- **Each account has a daily question limit,** because every question uses API quota.

## Run it locally

You need a [Gemini API key](https://aistudio.google.com/app/apikey). With Docker:

```bash
git clone https://github.com/nisschay/rag-Education-system.git
cd rag-Education-system
GEMINI_API_KEY=your-key docker compose up --build
```

Then open http://localhost:8080.

Without Docker, you need Python 3.12+ and Node.js 22+:

```bash
# API, on http://localhost:8000
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env            # then add your GEMINI_API_KEY
uvicorn app.main:app --reload

# Web app, on http://localhost:5173 (in a second terminal)
cd frontend
npm install
npm run dev
```

## Tests

```bash
cd backend && pip install -r requirements-dev.txt && pytest -q
cd frontend && npm run build && npm test    # needs Chrome
```

The API tests use a stand-in for Gemini. Set `TEST_DATABASE_URL` to run them on an empty PostgreSQL database instead of SQLite, because they drop and recreate the tables.

## Deploy

1. **Database:** create a PostgreSQL database, for example on [Neon](https://neon.com).
2. **API:** run `backend/` anywhere that takes a Dockerfile. It is ready to be a [Hugging Face Space](https://huggingface.co/docs/hub/spaces-sdks-docker). Set the values from [`backend/.env.example`](backend/.env.example) as secrets.
3. **Web app:** import the repository in Vercel with `frontend` as the root directory, and set `VITE_API_URL` to the address of the API.

## Known limits

- Scanned pages have no text to read. Run text recognition (OCR) on them first.
- There is no password reset, and email addresses are not verified.

## License

[MIT](LICENSE)
