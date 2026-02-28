# mBozor Telegram Bot

Telegram marketplace bot: users submit listings, bot auto-checks them, and publishes to channel.
If needed, listings are routed to manual moderation.

## What is implemented
- Smart intake flow with 9 clear steps and preview before submit.
- Automatic moderation pipeline:
  - `AUTO_APPROVE_MODE=auto` -> publish everything automatically.
  - `AUTO_APPROVE_MODE=manual` -> always send to moderation chat.
  - `AUTO_APPROVE_MODE=smart` -> rule-based auto approve/reject/manual routing.
- Manual moderation buttons for pending listings.
- Bigger category set (20 categories) close to marketplace structure.
- Better UX:
  - clear progress in each step (`1/9 ... 9/9`)
  - skip-photo button in UI
  - quick main menu buttons
- Localization in Russian and Uzbek:
  - `/lang` command
  - localized UI labels, prompts, validation, statuses

## Setup
1. Create bot in BotFather and get token.
2. Add bot as admin to your channel (post permission required).
3. Add bot to moderation chat if you want manual review path.
4. Copy `.env.example` to `.env` and set values.

## Environment variables
- `BOT_TOKEN` - Telegram bot token
- `CHANNEL_ID` - channel username or numeric id
- `MODERATOR_CHAT_ID` - chat id/username for moderation (optional when auto-only)
- `AUTO_APPROVE_MODE` - `smart` | `auto` | `manual`

## Run
```bash
npm install
npm start
```

## Mini App on Vercel
Current repo runs Telegram bot + Mini App API in `index.ts` (long-running process).  
Vercel is used here for Mini App hosting, and `/api/*` is proxied to your running backend.

1. Keep bot backend running on VPS/Render/Railway with HTTPS (example: `https://bot-api.example.com`).
2. Deploy this repo to Vercel.
3. In Vercel Project Settings -> Environment Variables, add:
   - `BACKEND_BASE_URL=https://bot-api.example.com`
4. After deploy, copy Vercel URL (example: `https://mbozor.vercel.app`) and set:
   - `WEBAPP_URL=https://mbozor.vercel.app` in backend `.env`
5. Restart backend so bot keyboard uses new Mini App URL.

Notes:
- `ngrok/cloudflared` are not required with this setup.
- Backend must stay outside Vercel because bot polling + local JSON storage are not suited for serverless runtime.

## Commands
- `/start`
- `/new`
- `/my`
- `/help`
- `/lang`
- `/cancel`
- `/skipphoto`
