# MCFT Employee Skills & Competency Management

Static web app (HTML/CSS/JS) on Firebase: Authentication, Firestore, Storage, Hosting.

- `public/` – the app (this is what Firebase Hosting serves)
- `firestore.rules`, `storage.rules`, `firebase.json` – Firebase config
- `FIREBASE_SETUP.md` – one-time setup, first administrator, data model

Local preview: `cd public && python3 -m http.server 8000`, then open http://localhost:8000/login.html
(add `localhost` under Authentication > Settings > Authorized domains if needed).
