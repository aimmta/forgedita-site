export const schemaVersion = 1;
export const privacyVersion = '2026-12-05';
export const choices = {
  role: ['writer', 'architect', 'engineer', 'lead', 'consultant', 'other'],
  ditaExperience: ['new', 'under-one', 'one-three', 'four-seven', 'eight-plus'],
  interests: ['oxygen', 'reuse', 'publishing', 'portability', 'toolchains', 'api'],
  teamSize: ['one', 'two-five', 'six-fifteen', 'sixteen-plus'],
  start: ['soon', 'this-month', 'one-three-months', 'exploring'],
  evaluationContent: ['sample', 'own-sample', 'both', 'discuss'],
  operatingSystem: ['windows', 'macos', 'linux', 'multiple', 'unsure'],
  browser: ['edge', 'chrome', 'firefox', 'safari', 'brave', 'other', 'unsure'],
  oxygenAccess: ['installed', 'need-trial', 'not-planned', 'unsure'],
  addonInstall: ['yes', 'approval-needed', 'no', 'unsure'],
  orientation: ['self-guided', 'orientation', 'either'],
  ditaVersions: ['1.2', '1.3', '2.0', 'unsure'],
  outputs: ['pdf', 'html', 'other'],
  corpusSize: ['new', 'under-thousand', 'thousand-ten-thousand', 'over-ten-thousand', 'unsure']
};

const textLimits = {
  name: [2, 120], email: [3, 254], company: [1, 160], jobTitle: [0, 120], goals: [15, 2000],
  timezone: [1, 80], browserVersion: [0, 80], oxygenVersion: [0, 80], currentTools: [0, 300],
  specializations: [0, 1000], setupNotes: [0, 1500], comments: [0, 2000]
};
const requiredEnums = ['role', 'ditaExperience', 'teamSize', 'start', 'evaluationContent', 'operatingSystem', 'browser', 'orientation'];
const optionalEnums = ['oxygenAccess', 'addonInstall', 'corpusSize'];
const arrays = ['interests', 'ditaVersions', 'outputs'];
const allowedKeys = new Set([...Object.keys(textLimits), ...requiredEnums, ...optionalEnums, ...arrays, 'contactConsent', 'contentAcknowledgement', 'privacyVersion', 'website', 'submissionId']);

export function validateApplication(input) {
  const errors = {};
  const value = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { value, errors: { form: 'The application could not be read. Please try again.' } };
  if (Object.keys(input).some(key => !allowedKeys.has(key))) errors.form = 'The application contains unrecognized fields. Reload the page after preserving your notes.';
  for (const [key, [min, max]] of Object.entries(textLimits)) {
    const raw = input[key] ?? '';
    if (typeof raw !== 'string') { errors[key] = 'Enter text for this field.'; continue; }
    const text = raw.trim().normalize('NFC');
    value[key] = text;
    if (text.length < min) errors[key] = key === 'goals' ? 'Tell us a little more about what you want to evaluate (at least 15 characters).' : 'Complete this field.';
    if (text.length > max) errors[key] = `Use ${max} characters or fewer.`;
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text)) errors[key] = 'Remove control characters from this field.';
  }
  if (value.email && (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value.email) || /[\r\n]/.test(value.email))) errors.email = 'Enter a valid email address.';
  for (const key of [...requiredEnums, ...optionalEnums]) {
    const raw = input[key] ?? '';
    if (raw === '' && optionalEnums.includes(key)) { value[key] = ''; continue; }
    if (typeof raw !== 'string' || !choices[key].includes(raw)) errors[key] = 'Choose an option.';
    else value[key] = raw;
  }
  for (const key of arrays) {
    const raw = input[key] ?? [];
    if (!Array.isArray(raw) || raw.length > choices[key].length || raw.some(v => typeof v !== 'string' || !choices[key].includes(v)) || new Set(raw).size !== raw.length) errors[key] = 'Choose from the listed options.';
    else value[key] = choices[key].filter(v => raw.includes(v));
  }
  if (!value.interests?.length) errors.interests = 'Choose at least one area to evaluate.';
  if (value.interests?.includes('oxygen')) {
    if (!value.oxygenAccess) errors.oxygenAccess = 'Tell us whether you have access to Oxygen.';
    if (value.oxygenAccess !== 'not-planned' && !value.addonInstall) errors.addonInstall = 'Tell us whether you can install an add-on.';
  }
  if (value.timezone) {
    try { new Intl.DateTimeFormat('en', { timeZone: value.timezone }); }
    catch { errors.timezone = 'Enter a time zone such as America/New_York, Europe/London or UTC.'; }
  }
  for (const key of ['contactConsent', 'contentAcknowledgement']) {
    value[key] = input[key] === true;
    if (!value[key]) errors[key] = 'Please confirm before submitting.';
  }
  if (input.privacyVersion !== privacyVersion) errors.form = 'The form has changed. Preserve your notes, then reload and review the contact notice.';
  if (typeof input.submissionId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.submissionId)) errors.form = 'The request reference is missing. Preserve your notes, then reload the page.';
  value.privacyVersion = privacyVersion;
  value.submissionId = input.submissionId;
  return { value, errors };
}
