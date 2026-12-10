# Firebase setup

1. Create a project at https://console.firebase.google.com and add a **Web app**.
   Copy its config into `firebaseConfig` at the top of `public/js/api.js`.
2. **Authentication > Sign-in method**: enable **Email/Password**.
   Under **Settings > Authorized domains**, add the domain you serve the app from
   (localhost is there by default).
3. **Firestore Database**: create a database (production mode).
4. **Storage** (only needed for certification evidence uploads): create the default bucket.
   New projects need the Blaze (pay-as-you-go) plan for Storage; everything else works on the free Spark plan.
5. Deploy the rules: `npm i -g firebase-tools`, `firebase login`, `firebase use --add`,
   then `firebase deploy --only firestore:rules,storage`
   (or paste `firestore.rules` / `storage.rules` into the console's Rules tabs).
6. **First administrator**: create your login in Authentication > Users, sign in to the app once
   (this creates `user_access/{your uid}` with role `disabled`), then in Firestore change that
   document's `role` field to `administrator`. After that, invite and manage everyone from Settings.

## Collections

| Collection        | Fields |
|-------------------|--------|
| employees         | employee_no, full_name, email, department, position, status, created_at |
| certifications    | employee_id, name, issuer, issued_on, expires_on, verified, evidence_url, created_at |
| user_access       | email, role, employee_no, employee_id, departments, workforce_wide (doc id = auth uid) |

Dates stay as `YYYY-MM-DD` strings and timestamps as ISO strings, so the page scripts work unchanged.
Relations are stored as ids and joined in the browser (api.js), so no composite indexes are needed.
