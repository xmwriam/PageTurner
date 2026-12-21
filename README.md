# PageTurner

A minimal web ereader with a personal cloud library (EPUB & text-based PDF) and a phone remote for hands-free page turning.

## Features

- **Personal Library (`index.html`)**: Sign in with Supabase Auth, upload EPUB or text-based PDF files (drag-and-drop or file picker), search shelves, customize covers, and resume where you left off.
- **Distraction-Free Reader (`reader.html`)**: Paginated reading view with adjustable font size, line width, themes (Auto, Paper, Sepia, Night), screen dimming, auto-turn timer, fullscreen mode, chapter navigation, and synced progress.
- **Phone Remote (`remote.html`)**: Pair your phone via QR code or a one-time 6-character code over Supabase Realtime to turn pages, jump chapters, adjust text size, toggle auto-turn, or dim the screen from afar.

## Requirements

- Node.js `>= 20`
- A [Supabase](https://supabase.com) project (optional if you only want to try the sample book or open local `.json` files in the reader)

## Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env.local
   ```
   Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from **Supabase → Project Settings → API**.

   *(Optional, for pairing a phone during local development)* Set `VITE_REMOTE_BASE_URL` in `.env.local` to your computer's LAN address (e.g. `http://192.168.1.42:5173`) so QR codes point to a URL your phone can reach instead of `localhost`.

3. **Run the Supabase migrations**
   In the Supabase SQL Editor, run the files in [`supabase/migrations/`](supabase/migrations/) in order:
   1. `001_library.sql` — `books` and `progress` tables, RLS policies, and the private `books` storage bucket
   2. `002_pairing.sql` — `pairings` table and `create_pairing` / `claim_pairing` RPC functions
   3. `003_covers.sql` — `cover_path` column on `books`

4. **Start the dev server**
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — start Vite dev server (`--host` enabled for LAN phone pairing)
- `npm run build` — build production bundles for library, reader, and remote
- `npm run preview` — preview the production build locally
- `npm test` — run the Vitest unit test suite
- `npm run test:watch` — run tests in watch mode
