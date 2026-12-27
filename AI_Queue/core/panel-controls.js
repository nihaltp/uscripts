import { error, log, formatError } from './logging.js';
import { setStatus } from './queue.js';
import { updateToolbarButton, getPanel } from './ui.js';
import { queueState } from './state.js';
import { toggleChatManager } from './chat-manager.js';

const boundPanels = new WeakSet();

export function setupPanelControls({ createItem, renderQueue, saveQueue, processQueue, stopProcessing, openChatManager }) {
  const panel = getPanel();
  if (!panel) return;
  if (boundPanels.has(panel)) return;

  const input = panel.querySelector('#pq-input');
  const addBtn = panel.querySelector('#pq-add');
  const manageChatsBtn = panel.querySelector('#pq-manage-chats');
  const startBtn = panel.querySelector('#pq-start');

  const getToolbarButton = () => document.querySelector('#pq-toolbar-button');

  const handleAddClick = () => {
    const text = input.value.trim();

    if (!text) {
      log('Empty prompt, not adding to queue');
      return;
    }

    if (queueState.editingId !== null) {
      const item = queueState.queue.find((item) => item.id === queueState.editingId);

      if (!item) {
        log('Editing item not found in queue:', queueState.editingId);
        queueState.queue.push(createItem(text));
      } else {
        item.prompt = text;
      }

      queueState.editingId = null;
      addBtn.textContent = 'Add To Queue';
    } else {
      queueState.queue.push(createItem(text));
    }

    updateToolbarButton(getToolbarButton(), queueState.queue, queueState.running);
    input.value = '';
    renderQueue();
    saveQueue();
  };

  addBtn.addEventListener('click', handleAddClick);

  if (manageChatsBtn) {
    manageChatsBtn.addEventListener('click', () => {
      toggleChatManager(openChatManager);
    });
  }

  input.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleAddClick();
    }
  });

  function updateStartStopButtons() {
    if (!startBtn) return;
    startBtn.textContent = queueState.running ? 'Stop Queue' : 'Start Queue';
    startBtn.disabled = false;
  }

  startBtn.addEventListener('click', async () => {
    if (queueState.running) {
      // act as Stop button
      stopProcessing?.();
      setStatus(panel, 'Stopped');
      updateStartStopButtons();
      updateToolbarButton(getToolbarButton(), queueState.queue, queueState.running);
      return;
    }

    // act as Start button
    queueState.running = true;
    updateStartStopButtons();
    updateToolbarButton(getToolbarButton(), queueState.queue, queueState.running);
    try {
      await processQueue();
    } catch (err) {
      error('Queue processor error:', formatError(err));
    } finally {
      // The processor owns running state so an older canceled run cannot stop a new one.
      updateStartStopButtons();
      updateToolbarButton(getToolbarButton(), queueState.queue, queueState.running);
    }
  });

  boundPanels.add(panel);
  // initialize button state
  updateStartStopButtons();
}
