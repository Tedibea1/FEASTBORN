# FEASTBORN — FR / EN

Open `index.html`. The first launch offers French or English; both the save menu and game header have a FR/EN switch. It is also available while the simulation is paused. The choice is stored separately in `feastborn_ui_language_v1` when local storage is available.

The translation dictionary contains existing interface labels, descriptions, dynamic messages and templates. A presentation-only layer translates rendered text, accessibility labels, dialogs and 3D labels; canonical class names, item identifiers, save keys and saved event texts remain unchanged. Proper names and authored save names are preserved. No new gameplay, images or external translation requests are used at runtime. Legacy or custom text without a corresponding dictionary entry remains as entered. Number groupings retain their original format. Rare generated combinations and all late-game event branches have not been exhaustively played through or manually proofread.

Tests:
- `node tests/npc-training.test.cjs` — baseline simulation regression suite.
- `node --test tests/i18n.test.cjs` — dictionary and placeholder integrity.
- `CHROMIUM_PATH=/path/to/chromium THREE_PATH=/path/to/three.min.js node --test tests/i18n.browser.test.cjs` — requires Playwright resolvable by Node. Uses the original Git commit (available in this branch's history) to create and resume a real IndexedDB save, checks both languages, paused save equality, all 12 windows, confirmation dialogs and reload. Also opens the direct index at mobile size and redraws 3D labels when the optional unchanged Three.js 0.150.1 file is supplied. The live game still loads Three.js from the original CDN.
