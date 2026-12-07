# Kemari — notes for Claude

Kemari is Alberto's desktop ambient studio (the big brother of his phone synth Temari, github.com/amachadod/temari). Web app first, served by GitHub Pages; later wrapped with Tauri for Windows 11, then macOS.

The living notes (ideas, decisions, next steps) are in the claude.ai Project "Music", doc `claude/music-projects-master-notes.md` (sections 4, 4b–4m). If you can read it, read it first. If you change something important, tell Alberto so the notes get updated.

## Rules from Alberto
- Keep Temari's design language: hardware-device look, sculpted keys with small LEDs, knobs, port labels, grille, red accent, dot-matrix screens drawn natively on a dot grid, Doto font for screen text. Smooth, fun, playful, industrial; liquid-glass rail and capsule. Intuitive but never in the way.
- Looks: Glyph (default), Void, Aluminium, Black Alu. Names are configurable in `js/core/state.js` (LOOKS); "Glyph" may be renamed before a public release.
- Uncluttered: few keys at once, "More" rows, names shown in dot letters.
- No AI-generated audio. Everything synthesised in code, Alberto's recordings, or properly licensed Freesound sounds (keep author + licence; credits file on export).
- Don't copy GPL/AGPL code (AMB-1, hydra, FM-1 firmwares): ideas only. No other brands' names or logos in the app.
- Modular code (no build step, ES modules) so Tauri and an MCP operator can plug in later. Every feature should stay reachable from `window.kemari.actions` (js/actions.js).

## Map
- `js/main.js` shell · `js/core/` state, dots, ui · `js/audio/` engine, synth, sfx, beds, convert, analyse, wav · `js/tabs/` temari (iframe host for Temari + Keys + Zen), studio, tracks, sound, library, video, field · `js/store.js` IndexedDB library · `js/patches.js` patch registry · `js/instrument.js` playable synth · `js/midi.js`.
- `instruments/temari/` is a copy of Temari's `index.html` with a small embed patch: when `window.parent.KEMARI_HOST` exists it uses Kemari's AudioContext and sends its output into Kemari's "Temari" mixer channel, skips its intro and its own MIDI, exposes `window.TEMARI`, and adds the Black Alu look. When Temari changes, re-copy it and re-apply that patch (search for `EMB`).

## Testing
`python3 -m http.server` in the repo, open http://localhost:8000 in Chrome, check the console is clean. After pushing to `main`, GitHub Pages serves https://amachadod.github.io/Kemari/ (the repo is named "Kemari" with a capital K; the lowercase URL gives a 404).

## Trabajo en paralelo
Lee `CONTEXTO.md` antes de empezar. Con otro asistente en marcha: rama `claude/...` y pull request (ver su punto 7), y apunta lo hecho en `BITACORA_CLAUDE.md`.
