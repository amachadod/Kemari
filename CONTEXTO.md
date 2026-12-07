# CONTEXTO: Temari + Kemari

Documento compartido para cualquier asistente (Claude, ChatGPT/Codex) que trabaje en estos proyectos.
Actualizado: 07/12/2026. Hay una copia idéntica en `amachadod/temari` y `amachadod/Kemari`: **si cambias una, cambia la otra** (o avisa a Alberto).
Es un resumen de las notas de trabajo y del historial de git. Los repos son públicos: nada personal, ni rutas locales, ni planes de negocio.

## 1. Los proyectos
- **Temari** (móvil): sintetizador ambient de bolsillo, de una mano, con visuales. Para alguien sin conocimientos de música: todo suena en escala y cada nota brilla. Repo `temari`, web https://amachadod.github.io/temari/ (versión alternativa en `/v2/`).
- **Kemari** (ordenador): el hermano mayor. Estudio para música ambient, efectos de sonido y visuales para los vídeos de Alberto, y para tocar. Repo `Kemari`, web https://amachadod.github.io/Kemari/ (K mayúscula). Web primero; luego Tauri para Windows 11 y después macOS.

## 2. Reglas de Alberto (las dos apps)
- Hablarle en español, claro y breve.
- Aspecto de aparato físico: diseño industrial, teclas con relieve y LED, mandos, puertos, pantalla de puntos nativa, fuente Doto, acento rojo. Suave, divertido, juguetón. Intuitivo y sin saturar: pocas teclas a la vez.
- Sin audio generado por IA: síntesis en código, grabaciones propias o Freesound con licencia (guardar autor y licencia, y créditos al exportar).
- No copiar código GPL/AGPL (AMB-1, Hydra, firmwares del FM-1): solo ideas.
- Sin nombres, logos ni diseños concretos de otras marcas.
- No rediseñar ni cambiar sonidos que no pida. Los sonidos se tocan con suavidad.
- Probar en navegador con la consola limpia antes de dar algo por hecho.
- Las reglas detalladas de interfaz y funciones están en `CLAUDE.md` de cada repo. Léelo antes de tocar código.

## 3. Estado actual
### Temari
- App principal en `index.html` (un solo archivo): playgrounds (Garden, Orbit, Drift, Ink, River, Tiles, Chimes), moods, sonidos, capas, FX, Sample (micro, cámara, archivo, foto, galería), Keys, Studio de 4 pistas, Compose, looks Glyph/Void/Aluminium, MIDI.
- `v2/`: versión alternativa con pulido de interfaz y código separado. Alberto aún no ha elegido. No cambiar la original por la v2 sin que lo pida.
- Último añadido en `v2/` (07/12 13:08): modo Wind, una melodía de naturaleza sin fin que se puede dirigir.

### Kemari
- v1 montada: Temari, Temari Keys, Studio (teclado, música de fondo, SFX Lab), Tracks (secuenciador, 6 cintas, mezclador, exportación), Sound, Library (Freesound, foto/vídeo a sonido), Video synth, Field, Zen. Looks Glyph/Void/Aluminium/Black Alu.
- Hecho después: Field inmersivo con vídeo del río en bucle, Kemari horizontal + grabadora de campo con cables, cajón de aparatos, y fondo de puntos que reacciona a la música.
- La copia `instruments/temari/` está **desactualizada**: no incluye Compose. Al actualizarla hay que volver a aplicar el parche de incrustación (buscar `EMB`).
- Sin probar con el FM-1 real.

## 4. Pendiente
### Temari
- [ ] Confirmar que GitHub Pages está activo e instalarla en el iPhone (Safari → Añadir a pantalla de inicio).
- [ ] Comparar original y v2 y elegir.
- [ ] Más estilos/looks.
- [ ] Más intuitiva y menos cargada (la v2 propone una solución).
- [ ] Tutorial (más adelante).
- [ ] Renombrar el look "Glyph" antes de publicar (en v2 ya es "White").
- [ ] Sustituir o confirmar licencias de `river.mp3`, `rain.mp3`, `nature.mp3` antes de publicar.

### Kemari
- [ ] Pasar a Kemari lo nuevo de Temari (lista del punto 5), comprobando antes qué existe ya.
- [ ] Field: fondos para Rain, Forest y Night (Alberto genera las imágenes).
- [ ] Compose ampliado: más partes y sonidos, la pieza evoluciona (intro, centro, final), duración o ajuste a vídeo, WAV + stems.
- [ ] Probar con el FM-1 (notas, mandos, entrada de audio, reloj MIDI).
- [ ] Investigar qué existe ya (SFX y música para vídeo) y en qué se diferencia Kemari.
- [ ] Tutorial (más adelante).

## 5. Lista Temari → Kemari
Al añadir algo a Temari, apuntarlo aquí.
- Intro de puntos (蹴鞠), pantalla de puntos nativa, looks, teclas grises de navegación y rojas de grabación.
- Playgrounds (Garden con 4 cabezales; Chimes con bucles de 5/7/11 compases y 75% de probabilidad).
- Moods (Dawn, Dusk, Dream, Kyoto, Snow, Cave, Island, Mist, Ocean) y sonidos (Bells, Pad, Koto, Flute, Glass, Mallet, Kalimba, E.Piano, Glow, Warm).
- Capas Drone, Water, Rain, Nature, Wind, Tape con volumen arrastrando; volumen maestro.
- FX Tape, Dark echo, Kankyō.
- Sample: micro, cámara, archivo, foto a sonido, galería permanente.
- Keys; Studio (cuenta atrás, bucles por compases, mezcla automática, guía, exportación).
- Compose; accesos Compose/Toys/Keys/Studio, trabajo guardado y About/créditos (de v2).

## 6. Ideas para más adelante
- **Temari ↔ Kemari Link:** el móvil controla Kemari por Wi-Fi con código/QR (WebRTC). Después, puerto MIDI virtual en la versión de escritorio; MIDI Bluetooth si hay app nativa.
- **Claude como operador de Kemari** por MCP (`make_bed`, `make_sfx`, `render`, `analyse`, `export`), análisis del sonido y paso a DaVinci Resolve. La base está en `js/actions.js`.
- **Engines:** instrumentos como recetas JSON (sonido, comportamiento, visuales, mandos); luego engines con código.
- **Kankyō / estudio:** secuencias asíncronas con probabilidad, grabadora tipo cinta, cadena chorus, delay oscuro, reverb de placa y cinta, sampler de objetos.
- **Compositor generativo:** piezas de 4–6 min con semilla, para publicar como propias.
- **Freesound:** mapa de sonidos parecidos, filtro CC0, tocarlos desde el teclado. Uso comercial requiere licencia de la API.
- **Video synth:** shaders propios al estilo Hydra.
- **Hardware:** Temari física (Raspberry Pi, Daisy Seed o caja controladora).
- **Temari:** tipografía propia, reverbs distintas, freeze, lo-fi, anchura estéreo, flauta soplando al micro, modo caminar, Zen que cambia con la hora.
- **Proyecto aparte:** herramienta que coloca efectos de sonido en un vídeo automáticamente.

## 7. Trabajar dos asistentes a la vez
1. Antes de empezar: traer lo último de `main` y leer este documento y las bitácoras.
2. Rama propia por tarea: `claude/...` o `chatgpt/...`. Nunca commits directos a `main`.
3. Terminar con un pull request pequeño. Alberto prueba y hace el merge.
4. No trabajar los dos en los mismos archivos. Si dudas, pregunta a Alberto.
5. Al terminar, apuntar en tu bitácora (`BITACORA_CLAUDE.md` o `BITACORA_CHATGPT.md`), dentro del mismo pull request: qué hiciste, qué probaste y qué queda.
