# Flagbluff — Mobile Card CTF

A fast, portrait-first Capture the Flag card game with animated runners, simultaneous card flips, adaptive AI, and local 2-player Pass & Play. No joystick or keyboard required—zero external frameworks or build step!

## Project Structure

- `index.html` — App screens (Home, Arena, Cards, Modals)
- `styles.css` — Light/dark theme tokens, turf pitch, character animations, 3D card flips
- `src/cards.js` — Card definitions, balanced 5×5 matchup matrix, SVG runner sprites
- `src/audio.js` — Synthesized Web Audio sound effects (zero audio files)
- `src/ai.js` — Easy, Smart, and Hard (Ruthless) AI logic
- `src/main.js` — Game state, animations, and touch/click handlers
- `manifest.json` — PWA metadata for mobile "Add to Home Screen"

## How to Run Locally

Open `index.html` directly in any browser (works offline via `file://`), or serve the folder with any static server:

```bash
python3 -m http.server 8000
```

## Card Rules

Each card beats **2**, loses to **2**, and ties itself. Your last played card rests for **1 round**.

| Card | Effect | Beats | Loses To |
| :--- | :--- | :--- | :--- |
| **Sprint (`+2`)** | Fast dash forward | Sneak, Decoy | Guard, Trap |
| **Sneak (`+1`)** | Careful step forward | Trap, Decoy | Sprint, Guard |
| **Guard (`DEF`)** | Tackle/block runners | Sprint, Sneak | Decoy, Trap |
| **Trap (`−2`)** | Snare & knock back | Sprint, Guard | Sneak, Decoy |
| **Decoy (`FAKE`)** | Trick defenders | Guard, Trap | Sprint, Sneak |

Reach **4** to grab the flag onto your runner's back, then reach **8** to capture it and score!

## Next Step: Live Online Multiplayer

The `Online Room (Preview)` button shows the 4-letter room code UI. To connect two phones live across the internet, add a small room state backend with **PartyKit**, **Supabase Realtime**, or **Firebase** that collects both players' secret picks and reveals them simultaneously.
