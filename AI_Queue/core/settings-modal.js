import { loadSettings, saveSettings } from './settings.js';
import settingsStyles from '../styles/settings.css';

export function showSettingsModal() {
  const existing = document.querySelector('#pq-settings-dialog');
  if (existing) {
    existing.focus();
    return;
  }

  if (!document.querySelector('#pq-settings-styles')) {
    const style = document.createElement('style');
    style.id = 'pq-settings-styles';
    style.textContent = settingsStyles;
    document.head.appendChild(style);
  }

  const settings = loadSettings();
  const opener = document.activeElement;
  const dialog = document.createElement('dialog');
  dialog.id = 'pq-settings-dialog';
  dialog.setAttribute('aria-labelledby', 'pq-settings-title');
  dialog.setAttribute('aria-describedby', 'pq-settings-description');
  dialog.innerHTML = `
    <header class="pq-settings-header">
      <h2 id="pq-settings-title">Queue settings</h2>
      <p id="pq-settings-description">Applies to all conversations on this site.</p>
    </header>
    <form class="pq-settings-body">
      <label class="pq-settings-switch-row">
        <span class="pq-settings-copy">
          <span class="pq-settings-label" id="pq-setting-wait-label">Wait for AI responses</span>
          <span class="pq-settings-hint" id="pq-setting-wait-description">Send the next prompt only after the current response finishes.</span>
        </span>
        <span class="pq-settings-switch-control">
          <span class="pq-settings-switch">
            <input id="pq-setting-wait-for-response" type="checkbox" role="switch"
              aria-labelledby="pq-setting-wait-label"
              aria-describedby="pq-setting-wait-description pq-setting-wait-warning">
            <span class="pq-settings-track" aria-hidden="true"></span>
          </span>
          <span class="pq-settings-switch-state" aria-hidden="true"></span>
        </span>
      </label>
      <p id="pq-setting-wait-warning" class="pq-settings-notice" hidden>Sends will be attempted immediately. The client may still block them while a response is running.</p>
      <label class="pq-settings-switch-row pq-settings-retry-row">
        <span class="pq-settings-copy">
          <span class="pq-settings-label" id="pq-setting-retry-label">Retry failed prompts</span>
          <span class="pq-settings-hint" id="pq-setting-retry-description">Try again automatically when a prompt or response fails.</span>
        </span>
        <span class="pq-settings-switch-control">
          <span class="pq-settings-switch">
            <input id="pq-setting-auto-retry" type="checkbox" role="switch"
              aria-labelledby="pq-setting-retry-label" aria-describedby="pq-setting-retry-description">
            <span class="pq-settings-track" aria-hidden="true"></span>
          </span>
          <span class="pq-settings-switch-state" aria-hidden="true"></span>
        </span>
      </label>
      <fieldset class="pq-settings-retry-options">
        <legend class="pq-settings-sr-only">Retry options</legend>
        <div class="pq-settings-number-row">
          <label class="pq-settings-copy" for="pq-setting-max-retries">
            <span class="pq-settings-label" id="pq-setting-attempts-label">Retry attempts</span>
            <span class="pq-settings-hint" id="pq-setting-attempts-description">Per prompt, from 0 to 10. Set 0 for no retries.</span>
          </label>
          <input id="pq-setting-max-retries" type="number" min="0" max="10" step="1"
            inputmode="numeric" aria-labelledby="pq-setting-attempts-label"
            aria-describedby="pq-setting-attempts-description">
        </div>
        <label class="pq-settings-label" for="pq-setting-retry-action">If retries still fail</label>
        <select id="pq-setting-retry-action" aria-describedby="pq-setting-action-description">
          <option value="stop">Stop the queue</option>
          <option value="continue">Send next prompt; requeue failed</option>
        </select>
        <p class="pq-settings-hint" id="pq-setting-action-description"></p>
      </fieldset>
      <p class="pq-settings-hint pq-settings-retry-note" id="pq-setting-retry-note" role="status" hidden></p>
    </form>
    <footer class="pq-settings-footer">
      <span class="pq-settings-hint">Changes save automatically.</span>
      <button id="pq-settings-close" type="button">Done</button>
    </footer>
  `;

  const form = dialog.querySelector('form');
  const waitInput = dialog.querySelector('#pq-setting-wait-for-response');
  const retryInput = dialog.querySelector('#pq-setting-auto-retry');
  const attemptsInput = dialog.querySelector('#pq-setting-max-retries');
  const actionInput = dialog.querySelector('#pq-setting-retry-action');
  const retryOptions = dialog.querySelector('fieldset');
  const retryNote = dialog.querySelector('#pq-setting-retry-note');

  waitInput.checked = settings.waitForResponse;
  retryInput.checked = settings.autoRetryEnabled;
  attemptsInput.value = settings.maxRetries;
  actionInput.value = settings.retryLimitAction;

  const updateControls = () => {
    for (const input of [waitInput, retryInput]) {
      input.closest('.pq-settings-switch-control').querySelector('.pq-settings-switch-state')
        .textContent = input.checked ? 'On' : 'Off';
    }
    dialog.querySelector('#pq-setting-wait-warning').hidden = waitInput.checked;
    retryOptions.disabled = !retryInput.checked;
    retryNote.hidden = retryInput.checked && Number(attemptsInput.value) > 0;
    retryNote.textContent = retryInput.checked
      ? 'No retries will run while retry attempts is set to 0.'
      : 'Turn on retries to change these options.';
    dialog.querySelector('#pq-setting-action-description').textContent = actionInput.value === 'continue'
      ? 'Move the failed prompt to the end of the queue, then try the next one.'
      : 'Stop sending prompts so you can review the error.';
  };

  form.addEventListener('submit', (event) => event.preventDefault());
  attemptsInput.addEventListener('input', () => {
    if (attemptsInput.value === '' || !attemptsInput.validity.valid) return;
    settings.maxRetries = attemptsInput.valueAsNumber;
    saveSettings(settings);
    updateControls();
  });
  form.addEventListener('change', () => {
    const attempts = attemptsInput.valueAsNumber;
    attemptsInput.value = Number.isFinite(attempts)
      ? Math.max(0, Math.min(10, Math.trunc(attempts)))
      : settings.maxRetries;
    Object.assign(settings, {
      waitForResponse: waitInput.checked,
      autoRetryEnabled: retryInput.checked,
      maxRetries: Number(attemptsInput.value),
      retryLimitAction: actionInput.value,
    });
    saveSettings(settings);
    updateControls();
  });
  updateControls();

  dialog.querySelector('#pq-settings-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) {
      dialog.close();
    }
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }, { once: true });
  (document.documentElement || document.body).appendChild(dialog);
  dialog.showModal();
}
