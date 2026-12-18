# AI_Queue

This folder contains the source for the AI_Queue userscripts.

## Scripts

- [`chatgpt.user.js`](https://raw.githubusercontent.com/nihaltp/uscripts/main/AI_Queue/dist/chatgpt.user.js) is the userscript for ChatGPT.
- [`gemini.user.js`](https://raw.githubusercontent.com/nihaltp/uscripts/main/AI_Queue/dist/gemini.user.js) is the userscript for Gemini.
- [`notebook.user.js`](https://raw.githubusercontent.com/nihaltp/uscripts/main/AI_Queue/dist/notebook.user.js) is the userscript for Gemini Notebook (formerly NotebookLM).
- [`all.user.js`](https://raw.githubusercontent.com/nihaltp/uscripts/main/AI_Queue/dist/all.user.js) supports all three providers in one userscript.

## Queue behavior

- Each ChatGPT conversation has its own persistent queue, including conversations
  inside the same project or custom GPT. Navigating away stops the current queue;
  return to that conversation and press **Start Queue** to resume it.
- Unsaved new-chat pages use tab-local draft identities, retained across reloads.
  When the queue creates a conversation, its remaining prompts follow that conversation.
  Tabs showing the same saved conversation share its queue; edits to another
  conversation do not interrupt the current one.
- Existing project-wide mirrored queues migrate into their individual conversations
  without duplicating prompts. Legacy prompts with no conversation remain under
  **Global Chat** in **Manage Chat Prompts**, where they can be moved to a conversation.
- **Settings → Wait for AI responses** is enabled by default.
  Both **Start Queue** and an individual prompt's **Send** wait for an active response
  before touching the composer, then wait for the queued response to finish.
  This wait has no one-minute cutoff. **Stop Queue** cancels the wait without sending
  or discarding a pending prompt and does not stop the AI's response.
  ChatGPT's native response stream is observed from page startup, so the queue
  can wait even when no Stop button or streaming marker is visible. A closed
  connection without a completion marker is not treated as a finished answer.
  If completion cannot be confirmed, the queue pauses instead of sending the
  remaining prompts, including when the retry-limit action is set to continue.
- Turning off that setting skips response waits and attempts to send immediately.
  The client may still block sends while it is busy; this option never clicks its
  **Stop generating** control.
- Settings use keyboard-accessible on/off switches and save changes automatically.
  Retry options are disabled when **Retry failed prompts** is off. Press **Done**
  or **Escape** to close settings; focus returns to the settings button.

## Layout

- [`core/`](core/) contains shared queue, UI, storage, and browser interaction helpers.
- [`providers/`](providers/) contains the ChatGPT, Gemini, and Gemini Notebook entrypoints and provider-specific behavior.
- [`dist/`](dist/) contains the built userscripts that should be installed in the browser.
- [`build.js`](build.js) bundles the source files into the distributable scripts.

## Build

Run `npm run build-aiqueue` after changing files in `core/` or `providers/`.

The generated output in `dist/` should not be edited directly unless you are intentionally patching the built bundle.

## Regression checks

Run the focused queue tests with Node.js:

```sh
node --experimental-vm-modules --test AI_Queue/tests/*.test.js
```

They cover conversation/draft isolation, legacy queue migration, waits beyond a
minute, cancellation, the response-wait override, duplicate-submission prevention,
and sequential stream completions when all DOM generation indicators are absent.
