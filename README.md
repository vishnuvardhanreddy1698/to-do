# To-Do

A fast, Todoist-style task manager in plain HTML, CSS and JavaScript — no build
step, no framework, no npm install. Open `index.html` and it works.

**Live:** <https://to-do-qedz.onrender.com/> — deployed on Render as a static site
(`render.yaml` blueprint, no build command, publish directory `.`).

Fill in `js/config.js` with your Firebase web config and the app gets email +
password accounts: tasks sync to Firestore per account, on every device. Leave it
blank and everything is saved on the device instead, with no login screen.

## Features

The layout follows Microsoft To Do: a rail with your account, search and lists, a
list pane with the tasks, and a detail pane on the right for the selected task.

- **My Day** — tasks you flag with *Add to My Day*, for what you plan to do today.
- **Important** — anything you star, from the row or the detail pane.
- **Planned** — every task that has a due date, with the count on the rail.
- **Tasks** — everything still open; **lists** group tasks further, each with its
  own colour and count. Rename or delete a list from the `⋯` on its row.
- **Detail pane** — click a task: editable title, star, *Add to My Day*, due date,
  repeat, note, "Created on …" and delete. Edits save as you type.
- **Steps** — `Add step` gives a task a checklist; tick them off independently.
- **Repeat** — daily, weekly or monthly: completing a repeating task creates the
  next occurrence with the due date moved on.
- **Inline add** — the `+ Add a task` row at the bottom of the list; it stays
  focused so you can add several in a row.
- **Quick add syntax** — type `tomorrow`, `in 3 days`, `+2d`, `friday`,
  `next monday`, `31/12`, `2026-12-31`, `#label`, and `p1`/`p2` to make it
  important.
- **Search** — matches title, notes, labels and list name; done tasks are folded
  into the results.
- **Sorting** — manual, due date, important, newest, A to Z.
- **Drag to reorder** — in manual order; the order is saved.
- **Completed** — a collapsible block at the bottom of the list, with *Clear
  completed* beside it.
- **Undo delete** — the toast keeps an Undo button for five seconds.
- **Accounts** — email + password sign-in, sign-up, sign-out, and *change
  password* via the current password (no email, no OTP).
- **Dark and light themes** — dark by default; the sun/moon button in the rail
  switches and remembers your choice.
- **Keyboard** — `/` search, `n` new task, `Esc` closes the detail pane.
- **Offline and installable** — a service worker caches the app.
- **Backup** — export/import all tasks and lists as JSON; clear all tasks.
- **Build stamp** — version and date in the sidebar footer.

## Run it locally

```bash
cd to-do
python3 -m http.server 8080
# open http://localhost:8080
```

`file://` will not work, because the app uses ES modules — any static server is fine
(`npx serve`, VS Code Live Server, etc.).

## Connect Firebase (optional)

**Do you need it?** No. Without Firebase the app runs without any backend: tasks
are saved in the browser's `localStorage`, which survives refreshes and restarts
on that device, and JSON export/import covers backup. Add Firebase when you want
accounts and tasks that follow you across devices.

1. [Firebase Console](https://console.firebase.google.com) → **Add project**.
2. **Build → Firestore Database → Create database** → production mode → pick a region.
3. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable.**
   (Not "Anonymous" — this app uses real accounts.)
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

The `{uid}` is the Firebase Auth user id, so one account never sees another's tasks.
```

Every user can only read and write their own documents:

```
match /users/{uid}/{document=**} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}
```

## Deploy to Render

It is a static site: no build step, no server, no environment variables.

This repo is already deployed at <https://to-do-qedz.onrender.com/> from the
`render.yaml` blueprint. To redeploy from scratch:

1. Push this repo to GitHub (already done: `vishnuvardhanreddy1698/to-do`).
2. [dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint**
   (reads `render.yaml`) or **Static Site** (same settings by hand).
3. Connect GitHub and pick the `to-do` repo, then set:
   - **Build Command**: leave **empty**
   - **Publish Directory**: `.`
4. **Create Static Site**. The first deploy takes a few seconds; the URL looks
   like `https://to-do-xxxx.onrender.com`.
5. If you turned Firebase on, add that host under
   **Authentication → Settings → Authorized domains** (for example
   `to-do-xxxx.onrender.com`). Without it, anonymous sign-in fails on the live
   domain even though it worked on `localhost`.

After that, every push to `main` redeploys automatically — check that
**Auto-Deploy** is set to *Yes* in the service's Settings → Build & Deploy.

No `render.yaml` is needed; the dashboard settings above are enough. If you would
rather have the settings in the repo, `render.yaml` holds the same thing and
**New + → Blueprint** reads it — a blueprint is just a service description file,
while a Static Site is one service you configure by hand in the dashboard.

### Alternative: Vercel

Same idea — import the repo, Framework preset **Other**, build command empty,
output directory `.`, then **Deploy**. Add the resulting domain to Firebase's
authorized domains too.

## Cloud Functions (optional, needs the Blaze plan)

**Skip this if you are on the free Spark plan.** Everything the app does — accounts,
tasks, lists, steps, repeat, sync — runs on Spark: Authentication and Firestore are
free. Only Cloud Functions need Blaze. Without them you lose two conveniences:
My Day is not reset at midnight by the server, and deleting an account leaves its
Firestore documents behind (clear them from the console if that ever matters).

`firebase.json` therefore deploys **rules only**. To add functions later, upgrade to
Blaze and put this block back in `firebase.json`:

```json
"functions": [{ "source": "functions", "codebase": "default" }]
```

`functions/index.js` holds three functions (Node 20 runtime, `firebase-admin` 12):

| Function | Trigger | What it does |
|---|---|---|
| `resetMyDay` | scheduled, daily 00:05 Asia/Kolkata | clears the My Day flag on every task, so the list starts fresh each morning |
| `cleanupOnUserDelete` | auth trigger, account deleted | deletes `users/{uid}` and everything under it, so no orphaned data is left |
| `api` | HTTPS request | health check — returns `{ ok: true, service: "to-do" }` |

Deploy them once, from your machine (Blaze plan required):

```bash
npm i -g firebase-tools
firebase login
cd to-do
firebase use --add              # pick your project, alias "default"
cd functions && npm install && cd ..
firebase deploy --only functions
```

On Spark, deploy just the security rules instead:

```bash
firebase deploy --only firestore:rules
```

Health check URL after deploy:
`https://asia-south1-<your-project-id>.cloudfunctions.net/api`

## Project structure

```
index.html          markup and dialogs
css/styles.css      design tokens, layout, dark theme, responsive rules
js/config.js        Firebase config + version stamp  ← the only file you edit
js/firebase.js      one shared Firebase app (auth + Firestore), loaded from the local bundle
vendor/firebase.bundle.js  the Firebase SDK, bundled with esbuild and served from this repo
                     (no request to gstatic.com, so a school/office filter or an
                     ad-blocker cannot stop the app from starting)
js/auth.js          email/password sign-in, sign-up, change password, error messages
js/store.js         data layer: LocalStore (localStorage) and FirebaseStore (Firestore)
js/dates.js         date helpers + the natural-language parser
js/app.js           state, rendering, events, drag and drop, undo, offline registration
sw.js               service worker: network-first with cache fallback
manifest.webmanifest  installable app metadata
icon-192.png, icon-512.png, icon-180.png  app icons
firestore.rules     security rules for Firestore
render.yaml         optional Render blueprint (same settings as the dashboard)
vercel.json         static hosting config
```

## Notes

- Web Firebase config values are public identifiers, not secrets; access is
  enforced by the security rules.
- Without a Firebase config, data lives in `localStorage` under `todo-app.v1`, so it
  is per browser and per device. Export a backup before clearing site data.
- Anonymous sign-in keeps a stable user id in that browser. If you later add real
  accounts (email/Google), migrate the anonymous user with
  `linkWithCredential` so their tasks stay attached.
