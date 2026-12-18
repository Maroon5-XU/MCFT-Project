# MCFT Employee Skills & Competency Management

Firebase-backed web application for employee records, certification compliance, skills, training programs, and manager reporting.

## Pages
- `index.html` — workforce and certification dashboard
- `employees.html` — employee directory, profile, and employee certification records
- `certifications.html` — certification registry, evidence, verification, and expiry filters
- `my-certifications.html` — employee self-service certification status and action notes
- `skills.html` — add and browse skills and associated training programs in a two-column catalog
- `reports.html` — manager KPIs, department certification coverage, employees without valid certificates, and certification exceptions
- `settings.html` — account and access settings

## Run
Serve the `public` directory with Firebase Hosting or a local static web server. Configure the Firebase project in `public/js/api.js` and deploy the Firestore rules from this repository. Deploy the Storage rules only if your project still uses Firebase Storage for other features.

## Data collections
`employees`, `certifications`, `user_access`, `skills`, `training_programs`, `departments`, `positions`, and `certification_files`. Manager reports also read `training_records` if that collection is used by the deployment.

## Notes
- Skills and training programs are managed on the combined skills catalog. Their document IDs use lowercase, hyphen-separated slugs; training program IDs include the related skill name.
- Profile editing updates the signed-in user's first and last name and stores the profile picture as a compressed Firestore Blob in `user_access`. Email and role are read-only in the profile dialog.
- Employee profile photos are stored as compressed Firestore Blobs on each employee document.
- Managers can mark a certification as needing action and add a note. Employee accounts are routed to a read-only My Certifications page that displays the note for their linked employee record.
- Reports are computed from current Firestore employee and certification records. An employee is counted as certification-covered when they have at least one verified certificate that is not expired.
- Review `firestore.rules` before deployment. The rules allow managers and administrators to manage workforce, skill, and training catalog records, and allow a signed-in user to update only their own profile name fields.
