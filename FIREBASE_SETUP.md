# Firebase setup

1. Create a project at https://console.firebase.google.com and add a **Web app**.
   Copy its config into `firebaseConfig` at the top of `public/js/api.js`.
2. **Authentication > Sign-in method**: enable **Email/Password**.
   Under **Settings > Authorized domains**, add the domain you serve the app from
   (localhost is there by default).
3. **Firestore Database**: create a database (production mode).
4. Signed-in and employee profile pictures are stored as Firestore Blobs; this feature does not require a Storage bucket.
5. Deploy the Firestore rules: `npm i -g firebase-tools`, `firebase login`, `firebase use --add`,
   then `firebase deploy --only firestore:rules` (or paste `firestore.rules` into the console's Rules tab).
   Deploy `storage.rules` only if your project still uses Firebase Storage for other features.
6. **First administrator**: create your login in Authentication > Users, sign in to the app once
   (this creates `user_access/{your uid}` with role `disabled`), then in Firestore change that
   document's `role` field to `administrator`. Administrators can create manager and employee
   accounts from the Developer tools section at the bottom of Settings. Employee accounts must be
   linked to an existing employee number. To create another administrator, assign the role directly
   in Firestore.

## Collections

| Collection        | Fields |
|-------------------|--------|
| employees         | employee_no, full_name, email, department, position, status, profile_photo_data (Blob, max 200 KB), profile_photo_type, created_at |
| certifications    | employee_id, name, issuer, issued_on, expires_on, verified, needs_action, action_note (max 500 characters), evidence_url, created_at |
| user_access       | email, role, employee_no, employee_id, departments, workforce_wide, firstName, lastName, profile_photo_data (Blob, max 200 KB), profile_photo_type, photo_url (legacy, doc id = auth uid) |

Dates stay as `YYYY-MM-DD` strings and timestamps as ISO strings, so the page scripts work unchanged.
Employee accounts must be linked to an employee record through `user_access.employee_id`. Employee sign-ins are routed to `My Certifications`; Firestore rules restrict their reads to that employee's record, certifications, and evidence.
Relations are stored as ids and joined in the browser (api.js), so no composite indexes are needed.
