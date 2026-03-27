# Psyduck Chat (iOS-first Expo app)

A simple ChatGPT-style app with a Psyduck avatar.

## Quick start (secure setup)

1. Install dependencies:

```bash
npm install
```

2. Create app environment file:

```bash
cp .env.example .env
```

3. Add app config in `.env`:

```env
EXPO_PUBLIC_OPENAI_MODEL=gpt-4o-mini
EXPO_PUBLIC_API_BASE_URL=http://localhost:8787
```

4. Create server environment file:

```bash
cp .env.server.example .env.server
```

5. Add your OpenAI key in `.env.server`:

```env
OPENAI_API_KEY=your_new_openai_api_key_here
PORT=8787
```

6. Start backend API:

```bash
npm run api
```

7. In a second terminal, start Expo:

```bash
npm run ios
```

If you are on Windows, run:

```bash
npm run start
```

Then scan the QR with Expo Go on iPhone.

## Android version

Android is supported automatically by Expo.

To run it locally:

```bash
npm run android
```

## Deploy the backend (recommended: Render)

Your app must use a hosted API URL (not `localhost`) for store releases.

1. Push this `psyduck-chat` folder to GitHub as its own repo.
2. Create a new **Render Web Service** from that repo.
3. Set **Root Directory** to:

`server`

4. Set **Build Command**:

```bash
npm install
```

5. Set **Start Command**:

```bash
npm start
```

6. Add environment variables on Render:
- `OPENAI_API_KEY`: your OpenAI API key
- `DEFAULT_MODEL`: `gpt-4o-mini` (optional)
- `MAX_TOKENS`: `220` (optional)
- `CONTEXT_MESSAGES`: `12` (optional)

After deploy, you’ll get a URL like `https://psyduck-chat-api.onrender.com`.
Use that as `EXPO_PUBLIC_API_BASE_URL`.

## Build + upload to stores (EAS)

1. Install and login:

```bash
npm i -g eas-cli
eas login
```

2. Configure builds:

```bash
eas build:configure
```

3. Update `eas.json` and replace:

`https://REPLACE_ME_WITH_YOUR_RENDER_URL`

with your real Render URL.

4. Build:

```bash
eas build -p android --profile production
eas build -p ios --profile production
```

5. Submit:

```bash
eas submit -p android --profile production
eas submit -p ios --profile production
```

## Notes

- The app now calls your local backend (`server/index.js`), not OpenAI directly.
- Keep `.env.server` private and never commit it.
