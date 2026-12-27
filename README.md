# Flagbluff — Mobile Card CTF

A fast, portrait-first Capture the Flag card game with animated runners, simultaneous card flips, live **2-phone online rooms (PeerJS/WebRTC)**, adaptive AI, local Pass & Play, and a synthesized Web Audio music groove. No joystick or build step required!

## Live Link

Play directly on your phone or desktop:

https://emanuel1806.github.io/flagbluff/

## Features

- **Play Online (2 Phones):** Tap **PLAY ONLINE (2 PHONES)** → **CREATE ROOM**, then copy/text the invite link (`?room=CODE`). Both players pick secretly, and cards flip simultaneously on both phones (each player always sees themselves as the Blue runner on the bottom lane!).
- **Background Music & SFX:** Upbeat 116 BPM Web Audio arcade groove + card clash sound effects, with separate **Music (♪)** and **SFX** mute toggles saved to `localStorage`.
- **vs AI & 2-Player Local:** Choose *Easy*, *Smart*, or *Hard* AI, or play on one shared phone with a privacy curtain.

## Project Structure

- `index.html` — App screens (Home, Arena, Cards, Online Room & Rules modals)
- `styles.css` — Pure standalone CSS (light/dark theme, turf pitch, animations, online UI)
- `src/cards.js` — Card definitions, balanced 5×5 matchup matrix, SVG runner sprites
- `src/audio.js` — Synthesized Web Audio background music loop and SFX
- `src/ai.js` — Easy, Smart, and Hard (Ruthless) AI logic
- `src/online.js` — PeerJS WebRTC room-code multiplayer wrapper
- `src/main.js` — Game state, online sync, animations, and touch/click handlers
- `manifest.json` — PWA metadata for mobile "Add to Home Screen"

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

## Note on PeerJS Multiplayer

Rooms connect peer-to-peer over WebRTC using PeerJS's free public signaling broker—zero accounts or servers required. Both players should keep the browser tab open while playing. On rare strict corporate/cellular NAT networks where direct P2P is blocked, you can later swap `src/online.js` for Firebase Realtime Database or Supabase Realtime.
