# RAG Education System

Upload your course files and study with a tutor that answers from them.

The hosted demo is paused. You can [run it locally](#run-it-locally) with one command.

![Sign-in page of the RAG Education System](assets/image.png)

## What it does

- Keeps a separate knowledge base for each course
- Reads PDF, DOCX and PPTX files, up to 10 files at a time and 15 MB each
- Streams answers as they are written, with formulas rendered properly
- Falls back to general knowledge when your files do not cover the question
- Signs you in with Google or with an email and password

## How it works

1. Files are read in memory and split into 1,000-word chunks that overlap by 200 words.
2. Each chunk is embedded with Gemini and stored in ChromaDB under its course.
3. A question is embedded the same way, and the 10 closest chunks go to Gemini with the recent conversation.
4. Repeated embeddings come from an in-memory cache, and rate-limited calls are retried.

| Part | Built with |
|---|---|
| Web app | React 18, Vite, Tailwind CSS, React Query |
| API | FastAPI, SQLAlchemy |
| Data | PostgreSQL or SQLite, ChromaDB |
| AI | Google Gemini |

## Run it locally

You need Python 3.12, Node.js 18+ and a [Gemini API key](https://aistudio.google.com/app/apikey).

```bash
git clone https://github.com/nisschay/rag-Education-system.git
cd rag-Education-system
cp backend/.env.example backend/.env    # then add your GEMINI_API_KEY
./start.sh
```

The web app runs on http://localhost:5173 and the API on http://localhost:8000.

With Docker:

```bash
export GEMINI_API_KEY=your-key
export SECRET_KEY=$(openssl rand -hex 32)
docker-compose up --build
```

## Tests

```bash
cd backend
pip install -r requirements.txt pytest httpx
pytest -q
```

<details>
<summary><b>Deploy for free with Supabase, Render and Vercel</b></summary>

### Step 1: Supabase (PostgreSQL Database)

1. Create account at [supabase.com](https://supabase.com)
2. Create new project (save the password!)
3. Go to **Settings > Database > Connection string (URI)**
4. Copy the connection string

### Step 2: Render (Backend API)

1. Create account at [render.com](https://render.com)
2. **New > Web Service > Connect GitHub repo**
3. Configure:
   - **Root Directory**: `backend`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Add **Environment Variables**:

| Key | Value |
|-----|-------|
| `DATABASE_URL` | Your Supabase connection string |
| `GEMINI_API_KEY` | Your Gemini API key |
| `SECRET_KEY` | Generate: `openssl rand -hex 32` |
| `GOOGLE_CLIENT_ID` | Your Google OAuth Client ID |
| `CORS_ORIGINS_STR` | `https://your-app.vercel.app` |
| `ENVIRONMENT` | `production` |

### Step 3: Vercel (Frontend)

1. Create account at [vercel.com](https://vercel.com)
2. **Import GitHub repo**
3. Configure:
   - **Framework**: Vite
   - **Root Directory**: `frontend`
4. Add **Environment Variables**:

| Key | Value |
|-----|-------|
| `VITE_API_URL` | `https://your-backend.onrender.com` |
| `VITE_GOOGLE_CLIENT_ID` | Your Google OAuth Client ID |

### Step 4: Google OAuth Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
2. Create **OAuth 2.0 Client ID**
3. Add to **Authorized JavaScript origins**:
   - `http://localhost:5173`
   - `https://your-app.vercel.app`

</details>

<details>
<summary><b>API endpoints</b></summary>

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register new user |
| POST | `/api/auth/login` | Login with email/password |
| POST | `/api/auth/google` | Login with Google OAuth |

### Courses
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/courses/` | Get all courses |
| POST | `/api/courses/` | Create a course |
| DELETE | `/api/courses/{id}` | Delete a course |
| POST | `/api/courses/{id}/upload` | Upload PDF documents |
| GET | `/api/courses/{id}/documents` | Get course documents |

### Chat
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/chat/session` | Create a new chat session |
| POST | `/api/chat/message` | Send message, get AI response |
| GET | `/api/chat/sessions` | Get chat sessions |
| GET | `/api/chat/sessions/{id}/messages` | Get messages |

### Processing Status
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/processing/{course_id}/status` | Get document processing status for a course |

</details>

## License

[MIT](LICENSE)
