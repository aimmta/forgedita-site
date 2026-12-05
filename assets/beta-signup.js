import { validateApplication, privacyVersion } from '../services/beta-intake/schema.mjs';

const form = document.querySelector('#beta-form');
const submit = document.querySelector('#submit-application');
const summary = document.querySelector('#error-summary');
const status = document.querySelector('#submission-status');
const notice = document.querySelector('#form-notice');
const config = window.ForgeDITABetaConfig;
const requestId = crypto.randomUUID();
const arrayFields = ['interests', 'ditaVersions', 'outputs'];
let sending = false;

form.noValidate = true;
form.querySelectorAll('input, select, textarea').forEach(input => {
  if (!input.id) input.id = input.name + '-' + input.value;
});
if (!document.querySelector('#timezone').value) {
  document.querySelector('#timezone').value = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}

function updateOxygen() {
  const selected = Boolean(form.querySelector('[name=interests][value=oxygen]:checked'));
  const section = document.querySelector('#oxygen-setup');
  section.hidden = !selected;
  section.querySelectorAll('input, select').forEach(input => { input.disabled = !selected; });
}
form.querySelector('[name=interests][value=oxygen]').addEventListener('change', updateOxygen);
updateOxygen();

function fieldFor(key) {
  return document.getElementById(key) || form.querySelector(`[name="${key}"]`);
}

function showErrors(errors) {
  form.querySelectorAll('.field-error').forEach(node => node.remove());
  form.querySelectorAll('[aria-invalid]').forEach(input => {
    input.removeAttribute('aria-invalid');
    const ids = (input.getAttribute('aria-describedby') || '').split(' ').filter(id => id && !id.endsWith('-error'));
    if (ids.length) input.setAttribute('aria-describedby', ids.join(' '));
    else input.removeAttribute('aria-describedby');
  });
  const list = summary.querySelector('ul');
  list.replaceChildren();
  for (const [key, message] of Object.entries(errors)) {
    const item = document.createElement('li');
    const input = fieldFor(key);
    if (input) {
      if (input.closest('details')) input.closest('details').open = true;
      const label = ({ interests: 'Evaluation interests', contactConsent: 'Contact agreement', contentAcknowledgement: 'Content acknowledgement' })[key] || input.labels?.[0]?.textContent.trim() || key;
      const link = document.createElement('a');
      link.href = '#' + input.id;
      link.textContent = `${label}: ${message}`;
      link.addEventListener('click', event => { event.preventDefault(); input.focus(); input.scrollIntoView({ block: 'center' }); });
      item.append(link);
      const error = document.createElement('p');
      error.id = key + '-error';
      error.className = 'field-error';
      error.textContent = message;
      if (arrayFields.includes(key)) input.closest('fieldset').append(error);
      else if (input.closest('.beta-field')) input.closest('.beta-field').append(error);
      else input.closest('.check-label').after(error);
      const controls = arrayFields.includes(key) ? [...form.querySelectorAll(`[name="${key}"]`)] : [input];
      controls.forEach(control => {
        control.setAttribute('aria-invalid', 'true');
        control.setAttribute('aria-describedby', [control.getAttribute('aria-describedby'), error.id].filter(Boolean).join(' '));
      });
    } else item.textContent = message;
    list.append(item);
  }
  summary.hidden = Object.keys(errors).length === 0;
  if (!summary.hidden) summary.focus();
}

function collect() {
  const data = new FormData(form);
  const result = Object.fromEntries(data.entries());
  arrayFields.forEach(key => { result[key] = data.getAll(key); });
  result.contactConsent = data.has('contactConsent');
  result.contentAcknowledgement = data.has('contentAcknowledgement');
  result.privacyVersion = privacyVersion;
  result.submissionId = requestId;
  return result;
}

if (!config?.enabled || !/^https:\/\//.test(config.endpoint)) {
  notice.hidden = false;
  notice.textContent = 'Online submission is being prepared. Please contact aimmta@forgedita.com to request an evaluation. No information has been sent.';
} else submit.disabled = false;

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (sending || !config?.enabled) return;
  const payload = collect();
  const { errors } = validateApplication(payload);
  showErrors(errors);
  if (Object.keys(errors).length) { status.textContent = ''; return; }

  sending = true;
  const controls = [...form.querySelectorAll('input, textarea, select, button')];
  const disabled = controls.map(input => input.disabled);
  controls.forEach(input => { input.disabled = true; });
  form.setAttribute('aria-busy', 'true');
  submit.textContent = 'Sending application…';
  status.textContent = 'Sending your application securely. Please keep this page open.';
  try {
    const response = await fetch(config.endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), credentials: 'omit', signal: AbortSignal.timeout(25000), redirect: 'error'
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok && body.saved === true && body.reference === requestId) {
      form.hidden = true;
      summary.hidden = true;
      document.querySelector('.beta-form-heading').hidden = true;
      document.querySelector('#application-reference').textContent = body.reference;
      const success = document.querySelector('#application-success');
      success.hidden = false;
      success.focus();
      status.textContent = '';
    } else if (response.status === 422 && body.errors && typeof body.errors === 'object' && !Array.isArray(body.errors)) {
      const safeErrors = Object.fromEntries(Object.entries(body.errors).filter(([key, value]) => (key === 'form' || fieldFor(key)) && typeof value === 'string'));
      showErrors(Object.keys(safeErrors).length ? safeErrors : { form: 'Review your entries and try again.' });
      status.textContent = 'Your entries are still here. Nothing has been confirmed as saved.';
    } else if (response.status === 429) {
      status.textContent = 'There have been several requests recently. Your entries are still here; wait a minute, then try again.';
    } else if (response.status === 409) {
      status.textContent = 'An earlier request may already have been saved with this reference. Your entries are still here. Contact aimmta@forgedita.com and quote ' + requestId + ' before submitting another application.';
    } else throw new Error('Submission not confirmed');
  } catch {
    status.textContent = 'We could not confirm receipt. Your entries are still here. Try again to check the same request, or contact aimmta@forgedita.com and quote ' + requestId + '.';
  } finally {
    controls.forEach((input, i) => { input.disabled = disabled[i]; });
    form.removeAttribute('aria-busy');
    submit.textContent = 'Request beta access';
    sending = false;
  }
});
