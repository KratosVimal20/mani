# MANI — Frontend

A personal money manager that runs entirely in the browser, built with Angular. Track wallets, transactions, budgets and saving goals, with recurring schedules that run on their own. There are no bank connections.

> **Status:** frontend only. All data is saved in the browser's local storage. A Spring Boot backend, a database and an AI assistant (WhatsApp/Telegram/voice) are planned but not built yet.

## Features

- **Wallets** in multiple currencies, with user-set exchange rates and a hide-balance toggle
- **Transactions**: income, expense and transfer, with categories, labels, search and a collapsible filter panel
- **Budgets** with over-budget alerts
- **Analytics**: spending and income charts, drawn as hand-built SVG
- **Saving goals** with progress, deadlines, optional wallet linking, and contribution history
- **Schedules** for recurring transactions and goal auto-saving, with:
  - **Pause / Resume**: nothing is added while paused; on resume, missed dates are skipped
  - **Skip next** and **Undo skip**
  - **Snooze** (1 day, 3 days, 1 week) that keeps the normal rhythm for later occurrences
  - **Coming up** alerts for schedules due in the next 3 days (the bell icon)
- **Export and backup**: CSV export and a JSON backup from Settings
- **Icons**: Phosphor Light, bundled locally so the app works offline, with a searchable icon picker
- **Design**: pastel glass UI, light and dark themes, responsive for mobile, tablet and desktop
- **Startup animation** where "Managing Assets Needs Intelligence" folds into the MANI logo (plays once per session; tap to skip; skipped when the device prefers reduced motion)

## Run it

Requires [Node.js](https://nodejs.org) (LTS).

```powershell
cd mani-angular
npm install
npm start        # http://localhost:4200/
npm run build    # production build in mani-angular/dist/
```

### Backend

The backend is a separate repository, **mani-api** (Spring Boot + Neon Postgres); see its README for setup and the endpoints. The app shows a login screen first: create an account or log in, and each account keeps its own data. Data is saved to the API on every change (Settings → Server sync shows the status) and cached in browser storage so it still opens offline.

- The app looks for the API at `http://localhost:8080/api`. To use another address, run `localStorage.setItem('mani.api', 'https://your-api/api')` in the browser console.
- Log out from Settings → Account. This also clears the local copy of the data.

### Sample data

Open **Settings → Load demo data** to fill the app with sample wallets, transactions and goals.

## Project structure

```
mani-angular/
  public/assets/       MANI logo and the Phosphor Light icon font (MIT, bundled)
  src/
    index.html         Page shell
    styles.css         Glass theme, light/dark, responsive layout
    app/
      app.ts           Shell: header, side/bottom dock, toast, splash
      app.routes.ts    Hash routes (#/overview, #/goals, ...)
      pages.ts         The screens: Home, Transactions, Budgets, Goals, Wallets, Categories, Recurring, Analytics, Settings
      dialogs.ts       Forms and sheets (transaction, wallet, goal, snooze, alerts, menu)
      shared.ts        Dialog frames, colour and icon pickers
      core/
        store.ts       State, money logic, schedules, import/export
        charts.ts      SVG chart builders
        icons.ts       Icon names and search
        util.ts        Dates, CSV, colours, currencies
```

## How it works

- **State** lives in one object saved to `localStorage` under the key `pocketwise.v1`. Data is per browser and per address (host and port).
- **Rendering**: components read a `rev` signal from the `Store` service, which ticks after every change, so screens update automatically.
- **Routing** uses the URL hash, for example `#/goals`.
- **Schedules** run when the app opens: `runRecurring()` and `runGoalAuto()` add anything that has come due.
- **Icons** are stored by name (for example `shopping-cart`) and drawn from the bundled font.

## Data and privacy

Everything stays on your device. Clearing the browser's site data deletes it, so use **Settings → Export CSV** or **Backup (JSON)** to keep a copy. There is no sync between devices yet.

## Roadmap

- Spring Boot API and Postgres database, with login
- AI assistant that records expenses from chat messages and voice notes (Telegram first, WhatsApp later)
- Sync between devices

## Licences

- Icons: [Phosphor Icons](https://phosphoricons.com), MIT (see `mani-angular/public/assets/phosphor/LICENSE`)
