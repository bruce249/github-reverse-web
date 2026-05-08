# GitHub Reverse

AI-powered GitHub repository analyzer. Paste any repo and get a summary, a rebuild prompt, or improvement suggestions.

Two delivery formats — same core logic:

| | Web App | Chrome Extension |
|---|---|---|
| **Location** | `/` (this folder) | `/extension/` |
| **Deploy** | Vercel | Chrome Extensions |
| **API Keys** | Server-side env vars | User-configured in settings |
| **Local LLMs** | — | Ollama / LM Studio |

---

## Web App (Vercel)

### Local dev

```bash
cp .env.example .env.local
# fill in at least one LLM key
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Deploy to Vercel

1. Push this repo to GitHub
2. Import at [vercel.com/new](https://vercel.com/new)
3. Add env vars in Vercel project settings (see `.env.example`)
4. Deploy

### Environment variables

```
ANTHROPIC_API_KEY=   # priority 1
OPENAI_API_KEY=      # priority 2
GOOGLE_API_KEY=      # priority 3
GROK_API_KEY=        # priority 4
OPENROUTER_API_KEY=  # priority 5

GITHUB_TOKEN=        # optional — raises rate limit to 5000/hr
```

Each provider has an optional `*_MODEL` override (e.g. `OPENAI_MODEL=gpt-4o-mini-2024-07-18`).

---

## Chrome Extension

### Build

```bash
cd extension
npm install
npm run build
```

### Install in Chrome

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** → select `extension/dist`

### Features

- Multi-provider cloud LLMs (Anthropic, OpenAI, Google, Grok, OpenRouter)
- Local LLMs via Ollama or LM Studio
- Full-page dashboard UI
- Auto-detects GitHub repos from active tab

---

## Tech stack

- **Web**: Next.js 16, React 19, Tailwind CSS v4, Vercel
- **Extension**: React 19, Vite, @crxjs/vite-plugin, Tailwind CSS v4, Chrome MV3
