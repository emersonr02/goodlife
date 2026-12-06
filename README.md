# GoodLife

Personal life manager: daily routine, weekly review, finances (budget, fixed costs, wishlist, investments), health (weight, sleep, workout plan with load progression), library (books, games, films, series).

- Web: Vite + vanilla JS modules, hosted on Firebase Hosting
- Data: Cloud Firestore (offline cache on), one subtree per user at `users/<uid>/`
- Login: Google (Firebase Auth)
- Android: Capacitor wrapper (coming next)

## Local development

```bash
npm install
cp .env.example .env   # fill with the Firebase web app config
npm run dev
```

## Deploy

Every push to `main` builds the site and deploys hosting + `firestore.rules` through `.github/workflows/deploy.yml`.

Repository secrets needed:

| Secret | Value |
|---|---|
| `VITE_FIREBASE_API_KEY` … `VITE_FIREBASE_APP_ID` | the six values of the Firebase web app config |
| `FIREBASE_SERVICE_ACCOUNT` | JSON key of a service account with the *Firebase Hosting Admin* and *Firebase Rules Admin* roles |

## Data

`Ajustes → Conta e cópias de segurança` exports and restores a full JSON backup.
