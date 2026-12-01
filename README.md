# PEELRO

PEELRO is a React storefront for handcrafted vinyl stickers, backed by an Express API and MongoDB. The catalog includes 47 stickers and uses the ARCHIVE_01 Red Atmosphere palette throughout the client.

## Architecture

- `client/`: React 19 and Vite storefront, Firebase Authentication, local cart and saved stickers.
- `server/`: Express API, MongoDB models, order validation, Firebase ID-token verification, and seed script.
- `client/public/stickers/`: the 47 optimized sticker images. Product `imageUrl` paths remain `/stickers/<filename>`.

The client uses the API for the live catalog and orders, while `client/src/data/products.js` is the fallback catalog. Favorites use stable sticker slugs derived from image filenames so they survive MongoDB re-seeding.

## Local setup

Requirements: Node.js 20 or newer and a MongoDB database.

1. Install client and server dependencies:

   ```sh
   npm --prefix client install
   npm --prefix server install
   ```

2. Copy `client/.env.example` to `client/.env.local` and set `VITE_API_URL` if the API is not running on its deployed default.
3. Copy `server/.env.example` to `server/.env` and set `MONGO_URI` and a random `ADMIN_SECRET_KEY` of at least 32 characters. For Firebase Admin token verification, provide the Firebase project ID and service-account JSON in server environment variables. Keep service-account credentials private.
4. Configure Email/Password and Google sign-in providers in Firebase Authentication. The client Firebase project configuration is in `client/src/lib/firebase.js`.
5. Start the API and storefront in separate terminals:

   ```sh
   npm --prefix server start
   npm --prefix client run dev
   ```

The API listens on port `5000` by default. Seed all 47 products with `npm --prefix server run seed`.

## Validation

```sh
npm --prefix client run lint
npm --prefix client run build
node --check server/server.js
npm --prefix server audit
```

## Deployment

- Deploy `client/` as a Netlify site, set `VITE_API_URL` to the deployed API URL, and use the Vite build command with `dist` as the publish directory.
- Deploy `server/` as a Node service (for example, on Render) with `npm start`. Configure `MONGO_URI`, `ADMIN_SECRET_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_JSON`, and `CLIENT_ORIGIN` as appropriate in the hosting provider's secret/environment settings.
- The API's CORS allowlist includes the production Netlify storefront and local Vite development/preview origins. `CLIENT_ORIGIN` can add a separately deployed storefront origin.
- `GET /api/health` reports API availability and MongoDB readiness as `{ ok, dbReady }`.
