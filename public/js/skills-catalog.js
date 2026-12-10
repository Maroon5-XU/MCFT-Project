// =====================================================
// skills-catalog.js
// Skills -> Training Programs for the certification forms.
//
// Firestore collections:
//   skills             { name }
//   training_programs  { skill_id, name }      skill_id points to skills
//   certifications     { ..., training_program_id }   points to training_programs
//
// DEFAULT_TRAINING_PROGRAMS is only a starting list. The first time any page
// loads and the training_programs collection is empty, it is copied into
// Firestore. After that, Firestore is the source of truth.
//
// Load this file after api.js and before certifications.js / employees.js / app.js.
// =====================================================

const DEFAULT_TRAINING_PROGRAMS = {
    'Commercial Oven Repair': [
        'Gas Convection Oven Servicing',
        'Combi Oven Troubleshooting and Descaling',
        'Oven Thermostat and Heating Element Replacement'
    ],
    'Freezer Repair': [
        'Refrigeration Cycle and Compressor Servicing',
        'Walk-in Freezer Defrost System Repair',
        'Refrigerant Handling and Leak Detection'
    ],
    'Exhaust Hood Repair': [
        'Exhaust Fan Motor and Belt Repair',
        'Hood Fire Suppression System Inspection',
        'Ductwork and Grease Filter Maintenance'
    ]
};

let skillOptions = [];       // [{ id, name }]
let trainingPrograms = [];   // [{ id, skill_id, skill (name), name }]

// Loads skills and training programs from Firestore.
// Upgrades older data and seeds the defaults when needed.
async function loadTrainingPrograms() {
    await api.migrateProgramSkills();

    let programs = await api.getTrainingPrograms();
    if (programs.length === 0) {
        await api.seedSkillsAndPrograms(DEFAULT_TRAINING_PROGRAMS);
        programs = await api.getTrainingPrograms();
    }

    skillOptions = await api.getSkills();
    trainingPrograms = programs;
    return programs;
}

// Rebuilds a <select> from [{ value, label }] and selects "selected" if it exists.
function fillSelect(select, placeholder, options, selected) {
    select.replaceChildren(new Option(placeholder, ''));
    for (const option of options) select.add(new Option(option.label, option.value));
    select.value = options.some(o => o.value === selected) ? selected : '';
}

// Fills the Training Program dropdown with the programs of the chosen skill.
// (The skill dropdown's value is the skill id.)
function refreshProgramSelect(skillSelect, programSelect, selectedProgramId) {
    const skillId = skillSelect.value;
    const options = trainingPrograms
        .filter(p => p.skill_id === skillId)
        .map(p => ({ value: p.id, label: p.name }));
    fillSelect(
        programSelect,
        skillId ? 'Select training program...' : 'Select a skill first',
        options,
        selectedProgramId
    );
    programSelect.disabled = !skillId;
}

// Sets both dropdowns from a training program id ('' = nothing chosen yet).
function setSkillAndProgram(skillSelect, programSelect, programId) {
    const program = trainingPrograms.find(p => p.id === programId);
    fillSelect(
        skillSelect,
        'Select skill...',
        skillOptions.map(s => ({ value: s.id, label: s.name })),
        program ? program.skill_id : ''
    );
    refreshProgramSelect(skillSelect, programSelect, program ? program.id : '');
}

// Makes the program list follow the skill dropdown. Call once per pair.
function linkSkillAndProgram(skillSelect, programSelect) {
    skillSelect.addEventListener('change', function () {
        refreshProgramSelect(skillSelect, programSelect, '');
    });
}