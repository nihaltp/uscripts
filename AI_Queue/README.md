# AI_Queue

This folder contains the source for the AI_Queue userscripts.

## Scripts

- [`chatgpt.user.js`](https://raw.githubusercontent.com/nihaltp/uscripts/main/AI_Queue/dist/chatgpt.user.js) is the userscript for ChatGPT.
- [`gemini.user.js`](https://raw.githubusercontent.com/nihaltp/uscripts/main/AI_Queue/dist/gemini.user.js) is the userscript for Gemini.
- [`notebook.user.js`](https://raw.githubusercontent.com/nihaltp/uscripts/main/AI_Queue/dist/notebook.user.js) is the userscript for Gemini Notebook (formerly NotebookLM).
- [`all.user.js`](https://raw.githubusercontent.com/nihaltp/uscripts/main/AI_Queue/dist/all.user.js) supports all three providers in one userscript.

## Prompt previews

Long queued prompts show a four-line preview with **Show more / Show less**.
Expanded text scrolls within a bounded container, and short prompts need no
extra control. Only the display is clipped: editing and sending still use the
complete prompt. Expansion is retained when the queue is re-rendered.

Controls remain reachable by keyboard and on touchscreens. Previews wrap long
unbroken text to fit narrow panels.

## Layout

- [`core/`](core/) contains shared queue, UI, storage, and browser interaction helpers.
- [`providers/`](providers/) contains the ChatGPT, Gemini, and Gemini Notebook entrypoints and provider-specific behavior.
- [`dist/`](dist/) contains the built userscripts that should be installed in the browser.
- [`build.js`](build.js) bundles the source files into the distributable scripts.

## Build

Run `npm run build-aiqueue` after changing files in `core/` or `providers/`.

The generated output in `dist/` should not be edited directly unless you are intentionally patching the built bundle.
