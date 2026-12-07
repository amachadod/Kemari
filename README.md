# Kemari 蹴鞠

The big brother of [Temari]([https://github.com/amachadod/temari](https://amachadod.github.io/Kemari/)). Kemari is a full-screen studio in your browser for making **original ambient music, sound effects and visuals for videos**, and for playing. Everything is synthesised in code (Web Audio): FM, wavetables, filters, your own recordings and properly licensed Freesound sounds. No AI-generated audio.
The big brother of [Temari](). Kemari is a full-screen studio in your browser for making **original ambient music, sound effects and visuals for videos**, and for playing. Everything is synthesised in code (Web Audio): FM, wavetables, filters, your own recordings and properly licensed Freesound sounds. No AI-generated audio.

**Live:** https://amachadod.github.io/kemari/ (once GitHub Pages is switched on) · works best in Chrome or Edge on a computer.

## What's inside

| Section | What it does |
|---|---|
| **Temari** | The real Temari instrument, running inside Kemari. Its sound goes through Kemari's mixer, so you can record it on tape. |
| **Temari Keys** | Temari's horizontal keyboard version: white keys play the mood's scale, black keys play soft chords. |
| **Studio** | Big keyboard (mouse, computer keys, FM-1 over MIDI), **music beds** (mood, exact length or *fit to clip*, energy curve, seed, layers, stems) and the **SFX Lab** (whoosh, riser, downlifter, impact, glitch, UI click, chime, swell, transition, sparkle). |
| **Tracks** | Step sequencer with per-step chance and tracks of different lengths (5/7/11-bar loops), 6-track tape recorder, mixer with a master chain (chorus, dark echo, plate reverb, tape), master volume, export WAV mix or a ZIP with mix + stems + credits + session recipe. MIDI clock in/out, FM-1 audio input. |
| **Sound** | Voice editor: sine/triangle/square/pulse/saw/wavetable oscillators, unison 1–9 with detune and spread, filter with its own envelope and LFO, 4-op and 6-op FM with algorithms, sampler, polyphony up to 16. Patches are JSON recipes (export/import = engines). |
| **Library** | Every recording, upload and render is kept on this computer. Record a found object and play it as an instrument. Photo → sound, video → soundtrack that follows the cuts. Freesound browser (map of dots, CC0 by default, credits kept). |
| **Video synth** | Audio-reactive visuals written from scratch (WebGL feedback shader). Presets, a small command language and knobs. Records MP4/WebM with sound in 16:9, 9:16 or 1:1. |
| **Field** | Devices on a desk wired with colourful patch cables (drag from jack to jack). Generative synth, places (river, rain, forest, wind, night, your sounds), effects, a mixer and a field recorder that saves to the Library. |
| **Zen** | Temari's playgrounds full screen. Keys 1–7 change playground, Space plays, R surprises, Esc leaves. |

Looks: **Glyph** (white, default), **Void** (dark), **Aluminium**, **Black Alu**. Look names live in `js/core/state.js` (`LOOKS`) so they can be renamed.

Shortcuts: **Alt + 1–9** sections · **A W S E D F T G Y H U J K O L P ; '** play notes · **Z / X** octave · **Space** plays the song in Tracks · **Esc** closes menus.

## How it's built

No build step: plain ES modules, so it runs from GitHub Pages and can later be wrapped with **Tauri** (Windows 11, then macOS) without changes.

```
index.html
css/kemari.css              design language (4 looks, keys, knobs, dot screens, liquid glass rail)
js/main.js                  shell: intro, rail, looks, status capsule, keyboard + MIDI routing
js/core/                    state + events, dot-matrix screens and font, UI parts (keys, knobs, faders, keyboard)
js/audio/engine.js          AudioContext, mixer channels, master chain, record bus, input
js/audio/synth.js           patch voices: subtractive, 4/6-op FM, sampler, wavetables
js/audio/sfx.js             SFX Lab generators + soft percussion
js/audio/beds.js            music beds (mix + stems)
js/audio/convert.js         photo → sound, video → soundtrack
js/audio/analyse.js         numbers that describe a sound (for the future Claude operator)
js/tabs/*.js                one module per section
js/actions.js               actions API (below)
js/store.js                 sound library (IndexedDB)
instruments/temari/         a copy of Temari, adapted to run inside Kemari
```

## Actions API (for a future MCP server / Claude operator)

Open the browser console and try:

```js
await kemari.actions.make_sfx({ type: 'whoosh', len: .8, tone: .6, seed: 12 })
await kemari.actions.make_bed({ mood: 'kyoto', len: 30, curve: 'swell', seed: 4 })
kemari.actions.make_visual('temple')
await kemari.actions.analyse()        // duration, peak, ~LUFS, attack, brightness, pitch
await kemari.actions.render('my bed') // keep the last result in the Library
kemari.actions.connect_cable('p', 'out', 'e', 'in')
await kemari.actions.search_freesound('temple bell')
await kemari.actions.export('stems')
```

## Licences and rules

- Kemari's code is Alberto's. No GPL/AGPL code is included (AMB-1, hydra and FM-1 firmwares were used as inspiration only).
- No other brands' names or logos are used in the app.
- `instruments/temari/river.mp3`, `rain.mp3`, `nature.mp3`: see Temari's sound credits. Fine for personal use; replace with your own or CC0 recordings before a public release.
- Freesound: personal use of the API is free (you need your own key). Selling Kemari would need a Freesound commercial licence. Kemari keeps author + licence for every Freesound sound and writes a credits file.
