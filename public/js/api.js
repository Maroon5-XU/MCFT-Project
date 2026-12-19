// =========================
// FIREBASE SETUP
// =========================
const firebaseConfig = {
    apiKey: "AIzaSyBRfFhcdxwQ3O8h0mO5RUs7Ve-lw46OY74",
    authDomain: "mcft-system.firebaseapp.com",
    projectId: "mcft-system",
    storageBucket: "mcft-system.firebasestorage.app",
    messagingSenderId: "81003529405",
    appId: "1:81003529405:web:2b2c606bc7d0351cf063d4",
    measurementId: "G-4P7695BF79"
};

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const fs = firebase.firestore();

fs.settings({ ignoreUndefinedProperties: true });

// =========================
// FIRESTORE HELPERS
// Collections:
// employees
// certifications
// user_access
// =========================

function nowIso() {
    return new Date().toISOString();
}

function withId(snapshot) {
    return { id: snapshot.id, ...snapshot.data() };
}

async function listAll(collection) {
    const snapshot = await fs.collection(collection).get();
    return snapshot.docs.map(withId);
}

async function listWhere(collection, field, value) {
    const snapshot = await fs.collection(collection)
        .where(field, '==', value)
        .get();

    return snapshot.docs.map(withId);
}

async function getOne(collection, id) {
    const snapshot = await fs.collection(collection).doc(id).get();

    if (!snapshot.exists) {
        throw new Error('Record not found.');
    }

    return withId(snapshot);
}

async function insertOne(collection, values) {
    const data = {
        ...values,
        created_at: nowIso()
    };

    const ref = await fs.collection(collection).add(data);

    return { id: ref.id, ...data };
}

async function insertOneWithId(collection, id, values) {
    const data = {
        ...values,
        created_at: nowIso()
    };
    const ref = fs.collection(collection).doc(id);

    await fs.runTransaction(async transaction => {
        const snapshot = await transaction.get(ref);
        if (snapshot.exists) {
            throw new Error('A record with the same generated ID already exists. Choose a different name.');
        }
        transaction.set(ref, data);
    });

    return { id, ...data };
}

async function updateOne(collection, id, values) {
    await fs.collection(collection).doc(id).update({
        ...values,
        updated_at: nowIso()
    });

    return getOne(collection, id);
}

function deleteOne(collection, id) {
    return fs.collection(collection).doc(id).delete();
}

// =========================
// EMPLOYEE DATA NORMALIZATION
// Firestore uses first_name and last_name.
// Pages use full_name for display.
// =========================

function normalizeEmployee(employee) {
    if (!employee) return null;

    const firstName = employee.first_name || '';
    const lastName = employee.last_name || '';

    // department / position are looked up from their own collections.
    // Older employees that still hold plain text are matched by name.
    const departmentId =
        employee.department_id ||
        orgNames.departmentIdByName.get(employee.department) || null;

    const positionId =
        employee.position_id ||
        orgNames.positionIdByName.get(employee.position) || null;

    return {
        ...employee,
        department_id: departmentId,
        position_id: positionId,
        department: orgNames.departmentNameById.get(departmentId) ?? employee.department ?? null,
        position: orgNames.positionNameById.get(positionId) ?? employee.position ?? null,
        first_name: firstName,
        last_name: lastName,
        full_name: [firstName, lastName]
            .filter(Boolean)
            .join(' ')
            .trim()
    };
}

// Convert employee form data into Firestore fields.
function employeeWriteData(values) {
    const data = { ...values };

    if (data.full_name && (!data.first_name || !data.last_name)) {
        const parts = data.full_name.trim().split(/\s+/);

        if (!data.first_name) {
            data.first_name = parts.shift() || '';
        }

        if (!data.last_name) {
            data.last_name = parts.join(' ');
        }
    }

    delete data.full_name;

    // Department and position are saved as department_id / position_id only.
    delete data.department;
    delete data.position;

    return data;
}


// =========================
// SORTING AND DATA HELPERS
// =========================

function sortBy(rows, field, descending = false) {
    return rows.sort((a, b) => {
        const x = a[field];
        const y = b[field];

        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;

        const result = String(x).localeCompare(
            String(y),
            undefined,
            {
                sensitivity: 'base',
                numeric: true
            }
        );

        return descending ? -result : result;
    });
}

function indexById(rows) {
    return new Map(
        rows.map(row => [row.id, normalizeEmployee(row)])
    );
}

function pick(row, fields) {
    if (!row) return null;

    const out = {};

    for (const field of fields) {
        out[field] = row[field];
    }

    return out;
}

const EMPLOYEE_SUMMARY = [
    'id',
    'employee_no',
    'full_name',
    'department',
    'position'
];

function activeEmployees(employees) {
    return sortBy(
        employees
            .filter(e => e.status === 'Active')
            .map(normalizeEmployee),
        'full_name'
    ).map(e =>
        pick(e, [
            'id',
            'employee_no',
            'full_name',
            'department',
            'status'
        ])
    );
}


// =========================
// DATE AND GENERAL HELPERS
// =========================

function localDateString(offsetDays = 0) {
    const d = new Date();

    d.setDate(d.getDate() + offsetDays);

    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');

    return `${d.getFullYear()}-${mm}-${dd}`;
}

function percent(part, total) {
    return total ? Math.round(part / total * 100) : 0;
}

function passwordPageUrl() {
    return new URL('login.html', location.href).href;
}

function authMessage(error) {
    const messages = {
        'auth/invalid-credential': 'Incorrect email or password.',
        'auth/invalid-email': 'Enter a valid email address.',
        'auth/user-disabled': 'This account has been disabled.',
        'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
        'auth/email-already-in-use': 'An account with this email already exists.',
        'auth/weak-password': 'Password must be at least 6 characters.',
        'auth/expired-action-code': 'This link has expired. Request a new one.',
        'auth/invalid-action-code': 'This link is invalid or was already used.',
        'auth/network-request-failed': 'Network error. Check your connection.'
    };

    return messages[error?.code] || error?.message || 'Something went wrong.';
}


// =========================
// ACCESS AND ACCOUNTS
// Collection: user_access
// =========================

const access = {

    async mine() {
        const user = auth.currentUser;

        if (!user) return null;

        const ref = fs.collection('user_access').doc(user.uid);
        const snapshot = await ref.get();

        if (snapshot.exists) {
            return snapshot.data();
        }

        const record = {
            email: user.email,
            role: 'disabled',
            created_at: nowIso()
        };

        await ref.set(record);

        return record;
    },

    async accounts(page = 1, pageSize = 20) {
        const all = sortBy(
            await listAll('user_access'),
            'email'
        );

        const start = (page - 1) * pageSize;

        return {
            accounts: all.slice(start, start + pageSize).map(a => ({
                id: a.id,
                email: a.email,
                role: a.role || 'disabled',
                administrator: a.role === 'administrator',
                employeeNo: a.employee_no || ''
            })),

            hasNext: start + pageSize < all.length
        };
    },

    async scopes() {
        const all = await listAll('user_access');

        return all.map(a => ({
            user_id: a.id,
            departments: a.departments || [],
            workforce_wide: Boolean(a.workforce_wide)
        }));
    },

    async setScope(accountId, departments, workforceWide) {
        await fs.collection('user_access').doc(accountId).update({
            departments,
            workforce_wide: workforceWide,
            updated_at: nowIso()
        });
    },

    async assertEmployeeNumber(employeeNo) {
        if (!employeeNo) {
            throw new Error('Employee number is required for employee access.');
        }

        const matches = await listWhere(
            'employees',
            'employee_no',
            employeeNo
        );

        if (!matches.length) {
            throw new Error('No employee has number ' + employeeNo + '.');
        }

        return matches[0];
    },

    async assign(accountId, role, employeeNo) {
        if (!['employee', 'manager', 'disabled'].includes(role)) {
            throw new Error('Unknown access level.');
        }

        const values = {
            role,
            employee_no: null,
            employee_id: null,
            updated_at: nowIso()
        };

        if (role === 'employee') {
            const employee = await this.assertEmployeeNumber(
                employeeNo.trim()
            );

            values.employee_no = employee.employee_no;
            values.employee_id = employee.id;
        }

        await fs.collection('user_access')
            .doc(accountId)
            .update(values);
    },

    async invite(email, password, role, employeeNo) {
        if (!['employee', 'manager'].includes(role)) {
            throw new Error('Unknown access level.');
        }

        const normalizedEmail = String(email || '').trim();
        if (!normalizedEmail) {
            throw new Error('Email is required.');
        }
        if (typeof password !== 'string' || password.length < 6) {
            throw new Error('Password must be at least 6 characters.');
        }

        const employee = role === 'employee'
            ? await this.assertEmployeeNumber(
                String(employeeNo || '').trim()
            )
            : null;

        const secondary =
            firebase.apps.find(app => app.name === 'invite') ||
            firebase.initializeApp(firebaseConfig, 'invite');

        const secondaryAuth = secondary.auth();
        let credential;

        try {
            credential = await secondaryAuth
                .createUserWithEmailAndPassword(normalizedEmail, password);
            await fs.collection('user_access').doc(credential.user.uid).set({
                email: normalizedEmail,
                role,
                employee_no: employee ? employee.employee_no : null,
                employee_id: employee ? employee.id : null,
                created_at: nowIso()
            });
        } catch (error) {
            if (credential?.user) {
                try {
                    await credential.user.delete();
                } catch (cleanupError) {
                    throw new Error(
                        `Could not save access for ${normalizedEmail}: ${authMessage(error)} ` +
                        `The new authentication account could not be removed: ${authMessage(cleanupError)}. ` +
                        'Check Firebase Console to complete or remove that account.'
                    );
                }
            }
            throw new Error(authMessage(error));
        } finally {
            await secondaryAuth.signOut().catch(error => {
                console.error('Could not sign out the secondary Firebase account:', error.message);
            });
        }

        return {
            message: `Account for ${normalizedEmail} created with ${role} access.`
        };
    }
};


// =========================
// SKILLS AND TRAINING PROGRAMS
// Collection: skills             { name }
// Collection: training_programs  { skill_id -> skills, name }
// A certification stores training_program_id. These helpers add the
// program's name and skill name to a certification for display.
// (Older certifications that stored skill/training_program as text are matched by name.)
// =========================

// Adds each program's skill name (looked up from the skills collection).
// Programs not yet migrated (still holding a text "skill") keep that text.
function withSkillNames(programs, skills) {
    const nameById = new Map(skills.map(skill => [skill.id, skill.name]));

    return programs.map(program => ({
        ...program,
        skill: nameById.get(program.skill_id) ?? program.skill ?? null
    }));
}

// "programs" must come from withSkillNames().
function programFields(cert, programs) {
    const program =
        programs.find(p => p.id === cert.training_program_id) ||
        programs.find(p => p.skill === cert.skill && p.name === cert.training_program);

    return {
        training_program_id: program ? program.id : null,
        skill_id: program ? (program.skill_id || null) : null,
        skill: program ? program.skill : (cert.skill || null),
        training_program: program ? program.name : (cert.training_program || null)
    };
}

function slugId(text) {
    return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}


// =========================
// EVIDENCE FILES (stored in Firestore as Blobs)
// Collection: certification_files
//   { employee_id, certification_id, file_name, content_type, size, data (Blob) }
// A certification points to its file with evidence_file_id.
// A Firestore document can hold about 1 MiB, so files are limited to 900 KB.
// Photos are shrunk in the browser to fit; PDFs cannot be shrunk.
// =========================

const MAX_EVIDENCE_BYTES = 900 * 1024;
const MAX_PROFILE_PHOTO_BYTES = 200 * 1024;
const KEEP_ORIGINAL_BELOW = 400 * 1024;   // small photos are saved untouched

function loadImage(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read the image file.')); };
        img.src = url;
    });
}

// Redraws the photo smaller and saves it as JPEG until it fits under maxBytes.
async function compressImage(file, maxBytes, maxDimension = 1600) {
    const img = await loadImage(file);
    let scale = Math.min(1, maxDimension / Math.max(img.width, img.height));

    for (let attempt = 0; attempt < 6; attempt++) {
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';               // JPEG has no transparency
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const quality = Math.max(0.5, 0.85 - attempt * 0.07);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));

        if (blob && blob.size <= maxBytes) return blob;
        scale *= 0.8;
    }

    throw new Error('The photo is still too large after compression. Please use a smaller photo.');
}

async function profilePhotoFields(file) {
    const contentType = String(file.type || '').toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
        throw new Error('Profile photo must be a JPG, PNG, or WebP image.');
    }

    const blob = file.size > MAX_PROFILE_PHOTO_BYTES
        ? await compressImage(file, MAX_PROFILE_PHOTO_BYTES, 512)
        : file;
    if (blob.size > MAX_PROFILE_PHOTO_BYTES) {
        throw new Error('Profile photo must be 200 KB or smaller.');
    }

    const bytes = new Uint8Array(await blob.arrayBuffer());
    return {
        profile_photo_data: firebase.firestore.Blob.fromUint8Array(bytes),
        profile_photo_type: blob.type || contentType
    };
}


// =========================
// EMPLOYEE NUMBER GENERATOR
// Format: year + 4-digit counter, e.g. 20260001, 20260002 ...
// The counter restarts at 0001 each year and lives in
// counters/employee_no_<year>. The counter and the new employee are saved in
// one transaction, so two people adding employees at once never get the same number.
// =========================

async function addEmployeeWithNumber(employeeData) {
    const year = new Date().getFullYear();
    const counterRef = fs.collection('counters').doc('employee_no_' + year);

    // First use this year: continue after the highest number already in the data.
    let startAfter = 0;
    if (!(await counterRef.get()).exists) {
        const pattern = new RegExp('^' + year + '(\\d{4})$');

        for (const employee of await listAll('employees')) {
            const match = pattern.exec(employee.employee_no || '');
            if (match) startAfter = Math.max(startAfter, Number(match[1]));
        }
    }

    const employeeRef = fs.collection('employees').doc();
    const data = { ...employeeData, created_at: nowIso() };

    await fs.runTransaction(async tx => {
        const snapshot = await tx.get(counterRef);
        const next = (snapshot.exists ? snapshot.data().value : startAfter) + 1;

        if (next > 9999) {
            throw new Error('All 9,999 employee numbers for ' + year + ' are used.');
        }

        data.employee_no = year + String(next).padStart(4, '0');

        tx.set(counterRef, { value: next, updated_at: nowIso() });
        tx.set(employeeRef, data);
    });

    return { id: employeeRef.id, ...data };
}


// =========================
// DEPARTMENTS AND POSITIONS
// Collection: departments  { name }
// Collection: positions    { name }
// An employee stores department_id and position_id (foreign keys).
// normalizeEmployee() adds the names back for display, using the lookups
// below, so call await loadOrgLookups() before normalizing employees.
// =========================

const DEFAULT_DEPARTMENTS = [
    'Technical Services and Operations',
    'Human Resources and Training',
    'Sales and Customer Relations',
    'Finance, Administration, and Procurement',
    'Information Technology and Systems Support'
];

const DEFAULT_POSITIONS = [
    'General Manager',
    'Technical Services and Operations Manager',
    'Technical Supervisor',
    'Service Technician or Engineer',
    'Service Coordinator',
    'Training Manager',
    'Training Officer',
    'Sales and Customer Relations Manager',
    'Sales or Customer Relations Officer',
    'Finance, Administration, and Procurement Manager',
    'Finance, Administrative, and Procurement Staff',
    'IT and Systems Support Manager',
    'System Administrator'
];

const orgNames = {
    departments: [],
    positions: [],
    departmentNameById: new Map(),
    positionNameById: new Map(),
    departmentIdByName: new Map(),
    positionIdByName: new Map()
};

let orgPromise = null;

async function commitInChunks(writes) {
    for (let i = 0; i < writes.length; i += 400) {
        const batch = fs.batch();
        for (const write of writes.slice(i, i + 400)) write(batch);
        await batch.commit();
    }
}

// First run only (a collection is empty): creates the default departments /
// positions, and gives employees that still hold plain text a department_id /
// position_id. The old text fields are left in place, untouched.
async function seedOrgAndMigrate(departmentsEmpty, positionsEmpty) {
    const employees = await listAll('employees');

    const departmentNames = new Set(departmentsEmpty ? DEFAULT_DEPARTMENTS : []);
    const positionNames = new Set(positionsEmpty ? DEFAULT_POSITIONS : []);

    for (const e of employees) {
        if (!e.department_id && e.department) departmentNames.add(e.department);
        if (!e.position_id && e.position) positionNames.add(e.position);
    }

    const writes = [];

    for (const name of departmentNames) {
        writes.push(batch => batch.set(
            fs.collection('departments').doc(slugId(name)), { name }, { merge: true }
        ));
    }
    for (const name of positionNames) {
        writes.push(batch => batch.set(
            fs.collection('positions').doc(slugId(name)), { name }, { merge: true }
        ));
    }

    for (const e of employees) {
        const links = {};
        if (!e.department_id && e.department) links.department_id = slugId(e.department);
        if (!e.position_id && e.position) links.position_id = slugId(e.position);

        if (Object.keys(links).length) {
            writes.push(batch => batch.update(fs.collection('employees').doc(e.id), links));
        }
    }

    await commitInChunks(writes);
}

// Loads (once per page) the department and position names.
function loadOrgLookups() {
    if (!orgPromise) {
        orgPromise = (async () => {
            let [departments, positions] = await Promise.all([
                listAll('departments'),
                listAll('positions')
            ]);

            if (departments.length === 0 || positions.length === 0) {
                await seedOrgAndMigrate(departments.length === 0, positions.length === 0);

                [departments, positions] = await Promise.all([
                    listAll('departments'),
                    listAll('positions')
                ]);
            }

            orgNames.departments = sortBy(departments, 'name');
            orgNames.positions = sortBy(positions, 'name');
            orgNames.departmentNameById = new Map(departments.map(d => [d.id, d.name]));
            orgNames.positionNameById = new Map(positions.map(p => [p.id, p.name]));
            orgNames.departmentIdByName = new Map(departments.map(d => [d.name, d.id]));
            orgNames.positionIdByName = new Map(positions.map(p => [p.name, p.id]));
        })().catch(error => {
            orgPromise = null;
            throw error;
        });
    }

    return orgPromise;
}


// =========================
// MAIN DATA API
// =========================

const api = {

    // =========================
    // DASHBOARD SUMMARY
    // =========================

    async getSummary() {
        const [employees, certs] = await Promise.all([
            listAll('employees'),
            listAll('certifications')
        ]);

        const today = localDateString();
        const in30 = localDateString(30);

        const totalEmployees = employees.length;

        const activeCount = employees.filter(
            e => e.status === 'Active'
        ).length;

        let active = 0;
        let expiring = 0;
        let expired = 0;
        let pending = 0;
        let verified = 0;

        const employeesWithActiveCert = new Set();

        for (const c of certs) {
            const expires = c.expires_on || null;

            if (expires !== null && expires < today) {
                expired++;
            } else {
                active++;

                employeesWithActiveCert.add(c.employee_id);

                if (expires !== null && expires <= in30) {
                    expiring++;
                }
            }

            if (c.verified === true) {
                verified++;
            } else {
                pending++;
            }
        }

        return {
            totalEmployees,
            activeEmployees: activeCount,
            inactiveEmployees: totalEmployees - activeCount,

            activeCerts: active,
            healthyCerts: active - expiring,
            expiringCerts: expiring,
            expiredCerts: expired,

            pendingCerts: pending,
            verifiedCerts: verified,

            verificationRate: percent(verified, certs.length),

            percentWithActiveCert: percent(
                employeesWithActiveCert.size,
                totalEmployees
            )
        };
    },


    async getEmployees(search = '', limit = 10) {
        return (await this.getAllEmployees({ search }))
            .slice(0, limit);
    },


    // =========================
    // EMPLOYEES
    // index.html and employees.html
    // =========================

    async getAllEmployees(filters = {}) {
        await loadOrgLookups();

        let rows = (
            await listAll('employees')
        ).map(normalizeEmployee);

        if (filters.search) {
            const term = filters.search.trim().toLowerCase();

            rows = rows.filter(e =>
                [
                    'full_name',
                    'first_name',
                    'last_name',
                    'employee_no',
                    'position'
                ].some(field =>
                    String(e[field] ?? '')
                        .toLowerCase()
                        .includes(term)
                )
            );
        }

        if (filters.department_id) {
            rows = rows.filter(
                e => e.department_id === filters.department_id
            );
        }

        if (filters.position_id) {
            rows = rows.filter(
                e => e.position_id === filters.position_id
            );
        }

        if (filters.status) {
            rows = rows.filter(
                e => e.status === filters.status
            );
        }

        if (filters.certification) {
            const certs = await listAll('certifications');
            const today = localDateString();
            const covered = new Set(certs.filter(c => c.verified === true && (!c.expires_on || c.expires_on >= today)).map(c => c.employee_id));
            rows = rows.filter(e => filters.certification === 'covered' ? covered.has(e.id) : !covered.has(e.id));
        }

        return sortBy(rows, 'full_name').map(e =>
            pick(e, [
                'id',
                'employee_no',
                'first_name',
                'last_name',
                'full_name',
                'email',
                'department_id',
                'position_id',
                'department',
                'position',
                'status',
                'created_at'
            ])
        );
    },


    async addEmployee(values, photoFile) {
        const employeeData = employeeWriteData(values);

        if (employeeData.employee_no) {
            const taken = await listWhere(
                'employees',
                'employee_no',
                employeeData.employee_no
            );

            if (taken.length) {
                throw new Error(
                    'Employee number ' +
                    employeeData.employee_no +
                    ' is already used.'
                );
            }
        }

        if (employeeData.email) {
            const emailTaken = await listWhere(
                'employees',
                'email',
                employeeData.email
            );

            if (emailTaken.length) {
                throw new Error(
                    'Email ' + employeeData.email + ' is already used.'
                );
            }
        }

        if (photoFile) {
            Object.assign(employeeData, await profilePhotoFields(photoFile));
        }

        // No number typed: generate the next one (e.g. 20260001).
        if (!employeeData.employee_no) {
            return addEmployeeWithNumber(employeeData);
        }

        return insertOne('employees', employeeData);
    },


    async updateEmployee(id, values, photoFile) {
        const employeeData = employeeWriteData(values);

        if (employeeData.employee_no) {
            const taken = await listWhere(
                'employees',
                'employee_no',
                employeeData.employee_no
            );

            if (taken.some(e => e.id !== id)) {
                throw new Error(
                    'Employee number ' +
                    employeeData.employee_no +
                    ' is already used.'
                );
            }
        }

        if (employeeData.email) {
            const emailTaken = await listWhere(
                'employees',
                'email',
                employeeData.email
            );

            if (emailTaken.some(e => e.id !== id)) {
                throw new Error(
                    'Email ' + employeeData.email + ' is already used.'
                );
            }
        }

        if (photoFile) {
            Object.assign(employeeData, await profilePhotoFields(photoFile));
        }

        return updateOne('employees', id, employeeData);
    },


// DELETE EMPLOYEE
async deleteEmployee(id) {
    if (!id) {
        throw new Error('Employee ID is required.');
    }

    // Check whether the employee exists.
    await getOne('employees', id);

    // Delete the employee document.
    await deleteOne('employees', id);

    return {
        success: true,
        message: 'Employee deleted successfully.'
    };
},



    async getEmployeeProfile(employeeId) {
        await loadOrgLookups();

        const [employee, certifications, programRows, skillRows] = await Promise.all([
            getOne('employees', employeeId).then(normalizeEmployee),

            listWhere(
                'certifications',
                'employee_id',
                employeeId
            ),

            listAll('training_programs'),
            listAll('skills')
        ]);

        const programs = withSkillNames(programRows, skillRows);

        return {
            employee,
            certifications: sortBy(
                certifications.map(c => ({ ...c, ...programFields(c, programs) })),
                'expires_on'
            )
        };
    },


    // =========================
    // CERTIFICATIONS
    // =========================

    // "file" is optional: the evidence photo/PDF chosen in the form.
    async addCertification(values, file) {
        const fileId = file
            ? await this.saveEvidenceFile(values.employee_id, file)
            : null;

        try {
            const cert = await insertOne('certifications', {
                ...values,
                evidence_file_id: fileId
            });

            if (fileId) {
                await fs.collection('certification_files').doc(fileId)
                    .update({ certification_id: cert.id });
            }

            return cert;

        } catch (error) {
            // Do not leave a file behind that no certification uses.
            if (fileId) await deleteOne('certification_files', fileId).catch(() => {});
            throw error;
        }
    },


    async getAllCertifications() {
        await loadOrgLookups();

        const [certifications, employeeRows, programRows, skillRows] = await Promise.all([
            listAll('certifications'),
            listAll('employees'),
            listAll('training_programs'),
            listAll('skills')
        ]);

        const programs = withSkillNames(programRows, skillRows);

        const employees = employeeRows.map(normalizeEmployee);

        const employeeById = indexById(employees);

        return {
            certifications: sortBy(
                certifications,
                'expires_on'
            ).map(c => ({
                ...pick(c, [
                    'id',
                    'employee_id',
                    'skill',
                    'training_program',
                    'name',
                    'issuer',
                    'issued_on',
                    'expires_on',
                    'verified',
                    'evidence_url',
                    'evidence_file_id',
                    'needs_action',
                    'action_note'
                ]),

                ...programFields(c, programs),

                employees: pick(
                    employeeById.get(c.employee_id),
                    EMPLOYEE_SUMMARY
                )
            })),

            employees: activeEmployees(employees)
        };
    },

    async getMyCertifications() {
        const user = auth.currentUser;
        if (!user) throw new Error('You must be signed in.');

        const access = await getOne('user_access', user.uid);
        if (access.role !== 'employee' || !access.employee_id) {
            throw new Error('This account is not linked to an employee record.');
        }

        await loadOrgLookups();
        const [employeeRow, certifications, programRows, skillRows] = await Promise.all([
            getOne('employees', access.employee_id),
            listWhere('certifications', 'employee_id', access.employee_id),
            listAll('training_programs'),
            listAll('skills')
        ]);
        const employee = normalizeEmployee(employeeRow);
        const programs = withSkillNames(programRows, skillRows);

        return {
            employee: {
                ...employee,
                full_name: employee.full_name
                    || [employee.first_name, employee.last_name].filter(Boolean).join(' ')
                    || access.employee_no
                    || 'Employee'
            },
            certifications: sortBy(
                certifications.map(cert => ({ ...cert, ...programFields(cert, programs) })),
                'expires_on'
            )
        };
    },

    async addMyCertification(values, file) {
        const user = auth.currentUser;
        if (!user) throw new Error('You must be signed in.');

        const access = await getOne('user_access', user.uid);
        if (access.role !== 'employee' || !access.employee_id) {
            throw new Error('This account is not linked to an employee record.');
        }

        const name = String(values.name || '').trim();
        const programId = String(values.training_program_id || '').trim();
        if (!name) throw new Error('Certificate name is required.');
        if (!programId) throw new Error('Training program is required.');

        const [employee, program] = await Promise.all([
            getOne('employees', access.employee_id),
            getOne('training_programs', programId)
        ]);
        if (!employee || !program) throw new Error('The selected employee or program is invalid.');

        if (values.issued_on && values.expires_on && values.expires_on < values.issued_on) {
            throw new Error('Expiration date cannot be earlier than the issue date.');
        }

        const fileId = file
            ? await this.saveEvidenceFile(access.employee_id, file)
            : null;

        try {
            const certification = await insertOne('certifications', {
                employee_id: access.employee_id,
                training_program_id: programId,
                name,
                issuer: String(values.issuer || '').trim(),
                issued_on: values.issued_on || '',
                expires_on: values.expires_on || '',
                verified: false,
                needs_action: false,
                action_note: '',
                evidence_file_id: fileId
            });

            if (fileId) {
                await fs.collection('certification_files').doc(fileId)
                    .update({ certification_id: certification.id });
            }
            return certification;
        } catch (error) {
            if (fileId) await deleteOne('certification_files', fileId).catch(() => {});
            throw error;
        }
    },

    async updateMyCertification(id, values, file) {
        const user = auth.currentUser;
        if (!user) throw new Error('You must be signed in.');

        const access = await getOne('user_access', user.uid);
        if (access.role !== 'employee' || !access.employee_id) {
            throw new Error('This account is not linked to an employee record.');
        }

        const name = String(values.name || '').trim();
        const programId = String(values.training_program_id || '').trim();
        if (!name) throw new Error('Certificate name is required.');
        if (!programId) throw new Error('Training program is required.');

        const certification = await getOne('certifications', id);
        if (!certification || certification.employee_id !== access.employee_id) {
            throw new Error('You can only edit your own certifications.');
        }

        const program = await getOne('training_programs', programId);
        if (!program) throw new Error('The selected training program is invalid.');
        if (values.issued_on && values.expires_on && values.expires_on < values.issued_on) {
            throw new Error('Expiration date cannot be earlier than the issue date.');
        }

        return this.updateCertification(id, {
            training_program_id: programId,
            name,
            issuer: String(values.issuer || '').trim(),
            issued_on: values.issued_on || '',
            expires_on: values.expires_on || ''
        }, file);
    },

    async setCertificationNeedsAction(id, note) {
        const actionNote = String(note || '').trim();
        if (!actionNote) throw new Error('Add a note for the employee.');
        if (actionNote.length > 500) throw new Error('The action note must be 500 characters or fewer.');

        return updateOne('certifications', id, {
            needs_action: true,
            action_note: actionNote,
            employee_action_done: false,
            employee_action_done_at: '',
            employee_action_notification_id: ''
        });
    },

    async clearCertificationNeedsAction(id) {
        return updateOne('certifications', id, {
            needs_action: false,
            action_note: '',
            employee_action_done: false,
            employee_action_done_at: '',
            employee_action_notification_id: ''
        });
    },

    async completeMyCertificationAction(id) {
        const user = auth.currentUser;
        if (!user) throw new Error('You must be signed in.');

        const access = await getOne('user_access', user.uid);
        if (access.role !== 'employee' || !access.employee_id) {
            throw new Error('This account is not linked to an employee record.');
        }

        const certification = await getOne('certifications', id);
        if (certification.employee_id !== access.employee_id) {
            throw new Error('You can only complete actions on your own certifications.');
        }
        if (!certification.needs_action) {
            throw new Error('There is no pending action for this certification.');
        }

        const createdAt = nowIso();
        const notificationRef = fs.collection('notifications').doc();
        const notification = {
            type: 'employee_action_done',
            certification_id: id,
            certification_name: certification.name || 'Certification',
            employee_id: access.employee_id,
            action_note: certification.action_note || '',
            read: false,
            created_at: createdAt
        };
        const batch = fs.batch();
        batch.update(fs.collection('certifications').doc(id), {
            needs_action: false,
            action_note: '',
            employee_action_done: true,
            employee_action_done_at: createdAt,
            employee_action_notification_id: notificationRef.id,
            updated_at: createdAt
        });
        batch.set(notificationRef, notification);
        await batch.commit();

        return { id: notificationRef.id, ...notification };
    },

    async subscribeManagerActionNotifications(onChange, onError) {
        const user = auth.currentUser;
        if (!user) throw new Error('You must be signed in.');

        const access = await getOne('user_access', user.uid);
        if (!['administrator', 'manager'].includes(access.role)) {
            throw new Error('Only managers can view employee action notifications.');
        }

        return fs.collection('notifications')
            .where('read', '==', false)
            .onSnapshot(snapshot => onChange(snapshot.docs.map(withId)), onError);
    },

    async markManagerActionNotificationRead(id) {
        const user = auth.currentUser;
        if (!user) throw new Error('You must be signed in.');

        const access = await getOne('user_access', user.uid);
        if (!['administrator', 'manager'].includes(access.role)) {
            throw new Error('Only managers can dismiss employee action notifications.');
        }

        return updateOne('notifications', id, {
            read: true,
            read_at: nowIso()
        });
    },

    // "file" is optional. When given, it replaces the current evidence file.
    async updateCertification(id, values, file) {
        if (!file) {
            return updateOne('certifications', id, values);
        }

        const cert = await getOne('certifications', id);
        const newFileId = await this.saveEvidenceFile(cert.employee_id, file);

        let updated;
        try {
            updated = await updateOne('certifications', id, {
                ...values,
                evidence_file_id: newFileId,
                evidence_url: null
            });
        } catch (error) {
            await deleteOne('certification_files', newFileId).catch(() => {});
            throw error;
        }

        await fs.collection('certification_files').doc(newFileId)
            .update({ certification_id: id });

        if (cert.evidence_file_id) {
            await deleteOne('certification_files', cert.evidence_file_id).catch(() => {});
        }

        return updated;
    },


    async deleteCertification(id) {
        const cert = await getOne('certifications', id);

        if (cert.evidence_file_id) {
            await deleteOne('certification_files', cert.evidence_file_id).catch(() => {});
        }

        return deleteOne('certifications', id);
    },


    // =========================
    // TRAINING PROGRAMS
    // =========================

    // =========================
    // DEPARTMENTS AND POSITIONS
    // =========================

    async getDepartments() {
        await loadOrgLookups();
        return [...orgNames.departments];
    },

    async getPositions() {
        await loadOrgLookups();
        return [...orgNames.positions];
    },

    async addDepartment(name) {
        await loadOrgLookups();

        if (orgNames.departments.some(d => d.name.toLowerCase() === name.toLowerCase())) {
            throw new Error('That department already exists.');
        }

        const created = await insertOne('departments', { name });
        orgPromise = null;
        return created;
    },

    async addPosition(name) {
        await loadOrgLookups();

        if (orgNames.positions.some(p => p.name.toLowerCase() === name.toLowerCase())) {
            throw new Error('That position already exists.');
        }

        const created = await insertOne('positions', { name });
        orgPromise = null;
        return created;
    },

    async updateMyProfile(values, photoFile) {
        const user = auth.currentUser;
        if (!user) throw new Error('You must be signed in.');
        const allowed = {
            firstName: String(values.firstName || '').trim(),
            lastName: String(values.lastName || '').trim()
        };
        if (!allowed.firstName || !allowed.lastName) throw new Error('First and last name are required.');

        if (photoFile) {
            Object.assign(allowed, await profilePhotoFields(photoFile));
        }

        await fs.collection('user_access').doc(user.uid).set({
            ...allowed,
            ...(photoFile ? { photo_url: firebase.firestore.FieldValue.delete() } : {}),
            updated_at: nowIso()
        }, { merge: true });
        return { ...allowed, ...(photoFile ? { photo_url: null } : {}) };
    },

    async removeMyProfilePhoto(values) {
        const user = auth.currentUser;
        if (!user) throw new Error('You must be signed in.');
        const allowed = {
            firstName: String(values.firstName || '').trim(),
            lastName: String(values.lastName || '').trim()
        };
        if (!allowed.firstName || !allowed.lastName) throw new Error('First and last names are required.');

        await fs.collection('user_access').doc(user.uid).set({
            ...allowed,
            profile_photo_data: firebase.firestore.FieldValue.delete(),
            profile_photo_type: firebase.firestore.FieldValue.delete(),
            photo_url: firebase.firestore.FieldValue.delete(),
            updated_at: nowIso()
        }, { merge: true });
        return {
            ...allowed,
            profile_photo_data: null,
            profile_photo_type: null,
            photo_url: null
        };
    },

    async getManagerReportData() {
        await loadOrgLookups();
        const [employeeRows, certs, skills, programs, training] = await Promise.all([
            listAll('employees'), listAll('certifications'), listAll('skills'),
            listAll('training_programs'), listAll('training_records')
        ]);
        const employees = employeeRows.map(normalizeEmployee);
        const today = localDateString();
        const in30 = localDateString(30);
        const active = employees.filter(e => e.status === 'Active');
        const certsByEmployee = new Map();
        certs.forEach(c => {
            if (!certsByEmployee.has(c.employee_id)) certsByEmployee.set(c.employee_id, []);
            certsByEmployee.get(c.employee_id).push(c);
        });
        const withoutCerts = active.filter(e => !(certsByEmployee.get(e.id) || []).some(c => c.verified === true && (!c.expires_on || c.expires_on >= today)));
        const expiring = certs.filter(c => c.expires_on && c.expires_on >= today && c.expires_on <= in30);
        const expired = certs.filter(c => c.expires_on && c.expires_on < today);
        const pending = certs.filter(c => c.verified !== true);
        const departmentRows = [...new Set(active.map(e => e.department || 'Unassigned'))].map(name => {
            const members = active.filter(e => (e.department || 'Unassigned') === name);
            const covered = members.filter(e => !(withoutCerts.some(x => x.id === e.id))).length;
            return { name, employees: members.length, certified: covered, coverage: percent(covered, members.length) };
        });
        return { employees, active, certs, skills, programs, training, withoutCerts, expiring, expired, pending, departmentRows };
    },

    async getSkills() {
        return sortBy(await listAll('skills'), 'name');
    },

    // Every program, each with its skill name added.
    async getTrainingPrograms() {
        const [programs, skills] = await Promise.all([
            listAll('training_programs'),
            listAll('skills')
        ]);

        return sortBy(sortBy(withSkillNames(programs, skills), 'name'), 'skill');
    },

    // Copies { skill name: [program names] } into the skills and training_programs
    // collections. Fixed document ids make running this twice harmless.
    async seedSkillsAndPrograms(catalog) {
        const batch = fs.batch();

        for (const [skillName, programNames] of Object.entries(catalog)) {
            const skillId = slugId(skillName);

            batch.set(
                fs.collection('skills').doc(skillId),
                { name: skillName, created_at: nowIso() }
            );

            for (const name of programNames) {
                batch.set(
                    fs.collection('training_programs').doc(slugId(skillName + ' ' + name)),
                    { skill_id: skillId, name, created_at: nowIso() }
                );
            }
        }

        await batch.commit();
    },

    // One-time upgrade: programs saved earlier with a text "skill" get a
    // skill_id that points to a document in the skills collection.
    async migrateProgramSkills() {
        const rows = await listAll('training_programs');
        const old = rows.filter(p => !p.skill_id && p.skill);

        if (old.length === 0) return;

        const batch = fs.batch();

        for (const name of new Set(old.map(p => p.skill))) {
            batch.set(
                fs.collection('skills').doc(slugId(name)),
                { name, created_at: nowIso() },
                { merge: true }
            );
        }

        for (const p of old) {
            batch.update(fs.collection('training_programs').doc(p.id), {
                skill_id: slugId(p.skill),
                skill: firebase.firestore.FieldValue.delete(),
                updated_at: nowIso()
            });
        }

        await batch.commit();
    },

    async addSkill(name) {
        const normalizedName = String(name || '').trim();
        if (!normalizedName) throw new Error('Skill name is required.');
        const id = slugId(normalizedName);
        if (!id) throw new Error('Skill name must contain letters or numbers.');

        const existing = await listAll('skills');
        if (existing.some(skill => String(skill.name || '').trim().toLowerCase() === normalizedName.toLowerCase())) {
            throw new Error('That skill already exists.');
        }

        return insertOneWithId('skills', id, { name: normalizedName });
    },

    async addTrainingProgram(skillId, name) {
        const normalizedName = String(name || '').trim();
        if (!normalizedName) throw new Error('Training program name is required.');
        const skill = await getOne('skills', skillId);
        const id = slugId(`${skill.name} ${normalizedName}`);
        if (!id) throw new Error('Training program name must contain letters or numbers.');

        const existing = await listWhere('training_programs', 'skill_id', skillId);

        if (existing.some(p => String(p.name || '').trim().toLowerCase() === normalizedName.toLowerCase())) {
            throw new Error('That training program already exists for this skill.');
        }

        return insertOneWithId('training_programs', id, { skill_id: skillId, name: normalizedName });
    },


    // =========================
    // CERTIFICATION EVIDENCE
    // Firestore Blob (collection: certification_files)
    // =========================

    async getEvidenceFile(fileId) {
        const snapshot = await fs.collection('certification_files').doc(fileId).get();
        if (!snapshot.exists) throw new Error('The evidence file was not found.');

        const file = snapshot.data();
        if (!file.data || typeof file.data.toUint8Array !== 'function') {
            throw new Error('The evidence file has invalid data.');
        }

        return {
            fileName: file.file_name || 'evidence',
            contentType: file.content_type || 'application/octet-stream',
            bytes: file.data.toUint8Array()
        };
    },

    // Saves the file into Firestore (certification_files) and returns its id.
    async saveEvidenceFile(employeeId, file) {
        const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
        const isImage = file.type.startsWith('image/');

        if (!isPdf && !isImage) {
            throw new Error('Evidence must be a PDF or an image (JPG, PNG, WEBP).');
        }

        let blob = file;
        let fileName = file.name;

        if (isImage && file.size > KEEP_ORIGINAL_BELOW) {
            blob = await compressImage(file, MAX_EVIDENCE_BYTES);
            fileName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
        }

        if (blob.size > MAX_EVIDENCE_BYTES) {
            throw new Error(
                'The file is too large (' + Math.round(blob.size / 1024) +
                ' KB). The limit is 900 KB. Compress the PDF or scan at a lower resolution.'
            );
        }

        const bytes = new Uint8Array(await blob.arrayBuffer());

        const ref = await fs.collection('certification_files').add({
            employee_id: employeeId,
            file_name: fileName,
            content_type: blob.type || file.type || 'application/octet-stream',
            size: blob.size,
            data: firebase.firestore.Blob.fromUint8Array(bytes),
            created_at: nowIso()
        });

        return ref.id;
    }

};


// =========================
// VIEW AN EVIDENCE FILE
// Used by the "View File" links on the Certifications and Employees pages.
// =========================

async function viewEvidence(fileId) {
    // Open the tab right away (inside the click) so the browser does not block it.
    const tab = window.open('', '_blank');

    try {
        const file = await api.getEvidenceFile(fileId);
        const blob = new Blob([file.bytes], { type: file.contentType });
        const url = URL.createObjectURL(blob);

        if (tab) {
            tab.location.href = url;
        } else {
            // Pop-up blocked: download the file instead.
            const link = document.createElement('a');
            link.href = url;
            link.download = file.fileName;
            link.click();
        }

        setTimeout(() => URL.revokeObjectURL(url), 60000);

    } catch (error) {
        if (tab) tab.close();
        alert('Could not open the file: ' + error.message);
    }
}