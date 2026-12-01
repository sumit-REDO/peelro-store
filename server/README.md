# PEELRO API

## Required environment variables

Set these variables in Render under **Environment**:

- `MONGO_URI`: MongoDB connection string for the product database.
- `ADMIN_SECRET_KEY`: random secret with at least 32 characters. This protects `POST /api/products`.
- `FIREBASE_PROJECT_ID`: Firebase project ID used to verify signed-in users; defaults to `peelro-store`.
- `FIREBASE_SERVICE_ACCOUNT_JSON` (optional): service account JSON for environments that need explicit Firebase Admin credentials. Store it as a secret in Render; never commit service-account credentials.

The API can start without `ADMIN_SECRET_KEY` so the public product catalog remains available, but admin product routes will return `401` until a valid key is configured.
Firebase ID tokens are verified before favorites are read or updated. Configure Firebase Authentication providers in the Firebase console, and provide service-account credentials only through Render secrets if the deployment environment requires them.

## Render start command

```text
npm start
```
