import { error } from './logging.js';
import { moveQueueItem } from './queue.js';
import { queueState } from './state.js';

const expandedPromptIds = new Set();
const maxRememberedExpansions = 200;
let previewMeasurementPending = false;
let previewListenersAttached = false;
let previewId = 0;

function schedulePreviewMeasurement() {
  if (previewMeasurementPending) return;
  previewMeasurementPending = true;
  requestAnimationFrame(() => {
    previewMeasurementPending = false;
    // Query live rows only: queued callbacks never retain detached queue items.
    document.querySelectorAll('.pq-queue-prompt').forEach((prompt) => {
      const text = prompt.querySelector('.pq-queue-preview');
      const toggle = prompt.querySelector('.pq-queue-toggle');
      if (!text.clientWidth) return;
      const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
      // Some engines report only the clamped height as scrollHeight.
      // Measure natural height synchronously, then restore before the next paint.
      text.classList.add('pq-queue-preview-measuring');
      const overflowing = text.scrollHeight > lineHeight * 4 + 1;
      text.classList.remove('pq-queue-preview-measuring');
      toggle.hidden = !overflowing;
      const expanded = overflowing && expandedPromptIds.has(prompt.dataset.itemId);
      text.classList.toggle('pq-queue-preview-expanded', expanded);
      text.tabIndex = expanded ? 0 : -1;
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.textContent = expanded ? 'Show less' : 'Show more';
    });
  });
}

function attachPreviewListeners() {
  if (previewListenersAttached) return;
  previewListenersAttached = true;
  // Finite measurements cover panel opening and native panel resizing without
  // per-row observers or long-lived references to removed elements.
  document.addEventListener('click', schedulePreviewMeasurement, true);
  document.addEventListener('keyup', schedulePreviewMeasurement, true);
  document.addEventListener('pointerup', schedulePreviewMeasurement, true);
  window.addEventListener('resize', schedulePreviewMeasurement);
}

// Shared queue item UI factory
export function createQueueItemElement(item, { renderQueue, saveQueue }) {
  const li = document.createElement('li');
  li.className = 'pq-queue-item';
  li.tabIndex = 0;
  li.style.marginBottom = '10px';
  li.draggable = false;
  li.style.border = '1px solid var(--pq-ui-btn-border)';
  li.style.borderRadius = '8px';
  li.style.padding = '8px';
  li.style.background = 'var(--pq-ui-btn-bg)';

  const row = document.createElement('div');
  row.className = 'pq-queue-row';

  const prompt = document.createElement('div');
  prompt.className = 'pq-queue-prompt';
  prompt.dataset.itemId = String(item.id);

  const text = document.createElement('div');
  text.className = 'pq-queue-preview';
  text.id = `pq-queue-preview-${++previewId}`;
  text.textContent = item.prompt;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'pq-queue-toggle';
  toggle.textContent = 'Show more';
  toggle.hidden = true;
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', text.id);
  toggle.addEventListener('click', () => {
    const id = String(item.id);
    const expanded = toggle.getAttribute('aria-expanded') !== 'true';
    if (expanded) {
      expandedPromptIds.delete(id);
      expandedPromptIds.add(id);
      if (expandedPromptIds.size > maxRememberedExpansions) {
        expandedPromptIds.delete(expandedPromptIds.values().next().value);
      }
    } else {
      expandedPromptIds.delete(id);
      text.scrollTop = 0;
    }
    text.classList.toggle('pq-queue-preview-expanded', expanded);
    text.tabIndex = expanded ? 0 : -1;
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.textContent = expanded ? 'Show less' : 'Show more';
  });
  prompt.append(text, toggle);

  const iconBtnStyle = {
    cursor: 'pointer',
    display: 'none',
    background: 'var(--pq-ui-btn-bg)',
    border: '1px solid var(--pq-ui-btn-border)',
    borderRadius: '4px',
    padding: '2px 6px',
    fontSize: '12px'
  };

  const editBtn = document.createElement('button');
  editBtn.textContent = '🖉';
  editBtn.title = 'Edit';
  Object.assign(editBtn.style, iconBtnStyle, { color: 'var(--pq-ui-accent)' });

  const sendBtn = document.createElement('button');
  sendBtn.textContent = '➤';
  sendBtn.title = 'Send';
  Object.assign(sendBtn.style, iconBtnStyle, { color: 'var(--pq-ui-accent)' });

  const deleteBtn = document.createElement('button');
  deleteBtn.textContent = '✕';
  deleteBtn.title = 'Delete';
  Object.assign(deleteBtn.style, iconBtnStyle, { color: 'var(--pq-ui-danger)' });

  const actions = document.createElement('div');
  actions.className = 'pq-queue-actions';
  actions.append(editBtn, sendBtn, deleteBtn);
  row.append(prompt, actions);

  const dragHandle = document.createElement('span');
  dragHandle.textContent = '☰';
  dragHandle.title = 'Drag to reorder';
  dragHandle.style.cursor = 'grab';
  dragHandle.style.userSelect = 'none';
  dragHandle.style.alignSelf = 'center';
  dragHandle.style.marginLeft = '6px';
  dragHandle.style.display = 'none';

  dragHandle.addEventListener('dragstart', (e) => {
    queueState.draggedId = item.id;
    try {
      e.dataTransfer.setData('text/plain', item.id);
      e.dataTransfer.effectAllowed = 'move';
    } catch (err) {
      error('Drag start dataTransfer error:', err);
    }
    li.style.opacity = '0.6';
  });

  dragHandle.addEventListener('dragend', () => {
    queueState.draggedId = null;
    li.style.opacity = '';
  });

  // place drag handle on the right
  actions.appendChild(dragHandle);
  li.appendChild(row);
  attachPreviewListeners();
  schedulePreviewMeasurement();
  li.addEventListener('focusin', schedulePreviewMeasurement);
  li.addEventListener('focusout', schedulePreviewMeasurement);

  // hover show/hide
  li.addEventListener('mouseenter', () => {
    editBtn.style.display = 'inline-block';
    sendBtn.style.display = 'inline-block';
    deleteBtn.style.display = 'inline-block';
    dragHandle.style.display = 'inline-block';
    schedulePreviewMeasurement();
  });

  li.addEventListener('mouseleave', () => {
    if (queueState.editingId === item.id) return;

    editBtn.style.display = 'none';
    sendBtn.style.display = 'none';
    deleteBtn.style.display = 'none';
    schedulePreviewMeasurement();

    if (queueState.draggedId === item.id) return;
    dragHandle.style.display = 'none';
  });

  // drag/drop
  li.addEventListener('dragover', (e) => {
    e.preventDefault();
    try {
      e.dataTransfer.dropEffect = 'move';
    } catch (err) {
      error('Drag over dataTransfer error:', err);
    }
    li.style.borderTop = '2px solid var(--pq-ui-accent)';
  });
  li.addEventListener('dragleave', () => {
    li.style.borderTop = '';
  });
  li.addEventListener('drop', (e) => {
    e.preventDefault();
    li.style.borderTop = '';
    const draggedId =
      queueState.draggedId ||
      (e.dataTransfer && e.dataTransfer.getData && e.dataTransfer.getData('text/plain'));
    if (draggedId && draggedId !== item.id) {
      moveQueueItem(draggedId, item.id, queueState.queue, renderQueue, saveQueue);
    }
  });

  // expose controls for provider to wire
  return { li, text, editBtn, sendBtn, deleteBtn };
}
