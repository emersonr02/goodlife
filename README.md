# GoodLife

Personal life manager in one app:

- **Hoje** – what to do now (routine), tasks and payments due, calories left, water, money this month, first-days-of-the-month checklist
- **Finanças** – budget with fixed and shared costs, one-tap fixed costs with pay days, debts with instalments left, wishlist savings, investments, CSV export
- **Nutrição** – food diary by meal, Open Food Facts search and barcode scanner, own foods, calorie and macro targets from the profile, daily balance with workouts, water
- **Treino e saúde** – workout plan with double-progression load suggestions, exercise charts, weight and sleep
- **Tarefas** – due dates, recurrence (daily, weekdays, weekly, monthly, yearly), projects
- **Semana / Consistência / Metas / Ano** – weekly review with a focus, monthly consistency from records, yearly goals with automatic progress, year in review
- **Biblioteca, Rotina (periods with start/end dates), Ajustes, backups**

## Stack

- Web: React 18 + Vite, hosted on Firebase Hosting
- Data: Cloud Firestore (offline cache on), one subtree per user at `users/<uid>/`
- Login: Google (Firebase Auth)
- Android: Capacitor wrapper (coming next)

## Code map

| Folder | What lives there |
|---|---|
| `src/lib/` | pure logic (dates, finance, training, nutrition, tasks, routine, backup) – covered by `tests/` |
| `src/data/` | Firestore subscriptions (`DataContext.jsx`) and derived hooks |
| `src/ui/` | small UI kit, charts, toast |
| `src/views/` | one file per screen, plus shared forms and the quick-add sheet |

## Local development

```bash
npm install
cp .env.example .env   # fill with the Firebase web app config
npm run dev
npm test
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
