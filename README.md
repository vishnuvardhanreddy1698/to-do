# To-Do

A fast, Todoist-style task manager in plain HTML, CSS and JavaScript — no build
step, no framework, no npm install. Open `index.html` and it works.

Optional Firebase backend: fill in `js/config.js` and the same UI syncs to
Firestore in realtime with anonymous sign-in. Leave it blank and everything is
saved in the browser (demo mode).

## Features

- **Lists** — Inbox plus your own lists; rename or delete them (tasks move to Inbox).
- **Smart views** — Inbox, Today (includes overdue), Upcoming, Completed.
- **Due dates** — pick one in the editor, or type it: `tomorrow`, `today`,
  `in 3 days`, `+2d`, `friday`, `next monday`, `31/12`, `2026-12-31`.
- **Priorities** — P1–P4, typed inline as `p1`…`p4`.
- **Labels** — typed inline as `#work #errand`, shown as chips.
- **Notes** — a second line of detail on any task.
- **Search** — matches title, notes, labels and list name; multi-word AND search.
- **Sorting** — manual order, due date, priority, newest first.
- **Drag to reorder** — drag a task up or down in manual order; the order is saved.
- **Keyboard** — `n` focuses quick add, `/` focuses search, `Esc` closes.
- **Dark / light theme** — follows your system on first visit, then remembers.
- **Backup** — export all tasks and lists to JSON, import them back.
- **Mobile** — the sidebar becomes a drawer below 860px.
- **Build stamp** — version and date in the sidebar footer, so you can tell which
  copy you are looking at.

## Run it locally

```bash
cd to-do
python3 -m http.server 8080
# open http://localhost:8080
```

`file://` will not work, because the app uses ES modules — any static server is fine
(`npx serve`, VS Code Live Server, etc.).

## Connect Firebase (optional)

1. [Firebase Console](https://console.firebase.google.com) → **Add project**.
2. **Build → Firestore Database → Create database** → production mode → pick a region.
3. **Build → Authentication → Get started → Sign-in method → Anonymous → Enable**.
4. **Project settings (gear) → Your apps → Web `</>`** → register the app →
   copy the `firebaseConfig` values into `js/config.js`.
5. Publish the security rules from `firestore.rules`:
   ```bash
   npm i -g firebase-tools
   firebase login
   firebase use --add        # pick your project
   firebase deploy --only firestore:rules
   ```
   Or paste the same rules in **Firestore → Rules → Publish**.

Reload the page: the sidebar footer changes to “Synced to Firebase”, and tasks
follow the signed-in browser across devices/tabs.

### Data model

```
users/{uid}/lists/{listId}   { name, order }
users/{uid}/tasks/{taskId}   { title, notes, listId, due, priority, labels[], done, doneAt, order, createdAt, updatedAt }
```

Every user can only read and write their own documents:

```
match /users/{uid}/{document=**} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}
```

## Deploy to Vercel

It is a static site, so there is nothing to build.

1. Push this repo to GitHub.
2. [vercel.com/new](https://vercel.com/new) → **Import** the repo.
3. Framework preset: **Other**. Build command: empty. Output directory: `.` (default).
4. **Deploy**, then add your Vercel domain to Firebase:
   **Authentication → Settings → Authorized domains → Add domain** → `your-app.vercel.app`.

Or from the CLI:

```bash
npm i -g vercel
vercel          # preview deploy
vercel --prod   # production deploy
```

## Project structure

```
index.html          markup and dialogs
css/styles.css      design tokens, layout, dark theme, responsive rules
js/config.js        Firebase config + version stamp  ← the only file you edit
js/store.js         data layer: DemoStore (localStorage) and FirebaseStore (Firestore)
js/dates.js         date helpers + the natural-language parser
js/app.js           state, rendering, events, drag and drop
firestore.rules     security rules for Firestore
vercel.json         static hosting config
```

## Notes

- Web Firebase config values are public identifiers, not secrets; access is
  enforced by the security rules.
- Demo-mode data lives in `localStorage` under `todo-app.v1`, so it is per browser
  and per device. Export a backup before clearing site data.
- Anonymous sign-in keeps a stable user id in that browser. If you later add real
  accounts (email/Google), migrate the anonymous user with
  `linkWithCredential` so their tasks stay attached.
