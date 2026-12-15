# WebReader (Chrome / Edge, Manifest V3)

## Install (unpacked)
1. Open chrome://extensions
2. Turn on Developer mode
3. Load unpacked, pick this folder

## Use
Ctrl+Shift+S (Mac: Control+Shift+S) (or toolbar icon) toggles. State persists across pages.

| Key | Action |
|---|---|
| Down / Up | next / previous item |
| H K B F D T G | heading, link, button, form field, landmark, table, graphic (Shift = back) |
| 1 to 6 | heading level |
| R | read on from here |
| I | describe current item |
| Enter / Space | activate |
| + / - | speed |
| Ctrl / Esc | stop speech (Esc also leaves a text field) |

## Notes
- Speech uses chrome.tts (system voices). Firefox needs a speechSynthesis port.
- Top frame only. Iframes and shadow DOM are next.
- Shortcut can be changed at chrome://extensions/shortcuts
