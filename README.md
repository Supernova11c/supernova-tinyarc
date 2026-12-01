# Supernova TinyArc Spark

A full-stack story-writing workspace for Supernova TinyArc Spark, the instruction-tuned children's storytelling language model from Supernova AI and Software Foundations. It uses the original Hugging Face model weights and official tokenizer/architecture; it is not a general-purpose chatbot and does not call an external LLM.

## Project layout

- `frontend/` — React, TypeScript, Vite, Tailwind CSS 4, Framer Motion, Lucide, and Clerk.
- `backend/` — FastAPI, PyTorch, Hugging Face Hub, PyJWT, asyncpg, and Resend API delivery.
- Neon stores each signed-in user's own story history and opted-in newsletter subscription. The SQL tables `public.tinyarc_stories` and `public.tinyarc_subscribers` are created in the connected Neon database.

## Run locally

1. Install frontend dependencies from the repository root: `pnpm install --filter supernova-tinyarc-spark-frontend`.
2. Create a backend virtual environment and install `backend/requirements.txt` with Python 3.11+ and a compatible PyTorch build. For CUDA, install the PyTorch wheel appropriate to the host's CUDA runtime; CPU is supported.
3. Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL`, `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `RESEND_API_KEY`, and the public frontend origin. The frontend reads the existing `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` or `VITE_CLERK_PUBLISHABLE_KEY`; set `VITE_API_URL` only when the API is hosted on a different origin. Do not commit secrets.
4. Start the API from `backend/`: `uvicorn main:app --host 0.0.0.0 --port 8000`. On startup it downloads only `config.json`, `model.pt`, `modeling_tinyarc.py`, `generate.py`, `tokenizer.json`, `training_config.json`, and the upstream requirements file from `Supernovallc/Supernova-TinyArc-Spark` into `backend/models/tinyarc-spark`. The health route remains available while weights load.
5. Start the UI from `frontend/`: `pnpm dev`. Vite serves at `http://localhost:5173` and proxies `/api` to the local FastAPI server.

The verified upstream architecture is 9,506,048 parameters; vocabulary 16,000; 6 layers; 8 attention heads; hidden size 256; intermediate size 832; context 512; RoPE, RMSNorm, SwiGLU, tied embeddings; BOS 2 and EOS 3. Requests use the official `Instruction:\n{prompt}\nResponse:\n` format, top-K and temperature sampling, stop on EOS, and cap generation at 1,024 tokens.

## API

- `GET /api/health` — backend/model/device/database status.
- `GET /api/model-info` — model identity and architecture.
- `POST /api/generate` — authenticated story generation (`prompt`, `temperature`, `top_k`).
- `GET /api/history` — the current Clerk user's 20 most recent generated stories.
- `GET|POST /api/newsletter` — inspect or change the signed-in user's opt-in.
- `POST /api/admin/updates` — send a branded update only when the authenticated Clerk account's primary email is `Supernova11c.np@gmail.com`.
- `GET /api/unsubscribe?token=…` — signed unsubscribe link in email footers.

## Email sending

Configure a Resend API key as the server-only `RESEND_API_KEY`. The application sends individual messages to people who opted in, from `Supernova TinyArc <updates@supernova11c.int.yt>`, and includes the Supernova image, an unsubscribe link, and plain escaped user-authored content. Resend must have `supernova11c.int.yt` verified and authorized for sending. The key is never included in frontend code or responses.

## Deployment

Deploy `frontend/` to Vercel or Netlify as a Vite static site (`pnpm install && pnpm build`, output `dist`). Set `VITE_CLERK_PUBLISHABLE_KEY` and `VITE_API_URL` to the deployment's publishable Clerk key and HTTPS API origin. Configure the exact frontend origin in the backend's `FRONTEND_ORIGIN`.

Deploy `backend/` to a Python host with outbound Hugging Face access, persistent writable model cache or enough disk for model downloads, RAM for PyTorch/model runtime, and optional CUDA GPU. Set the environment values from `.env.example` in that host. The service downloads weights once at startup and serves them from `MODEL_DIR`; do not deploy the PyTorch inference server as a Netlify function. Use HTTPS, and provision enough memory for CPU inference if no GPU is available.

## Safety and limitations

Generation is serialized behind one process-wide lock to avoid concurrent memory spikes. User prompts are validated, user data is scoped by Clerk subject in parameterized SQL, and admin privileges are checked against Clerk's server API instead of trusting client claims. Output quality is limited by the compact model; review stories before sharing with children.
