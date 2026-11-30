# DEAD SIGNAL — Disconnect the city.

A desktop-first cyberpunk run-and-gun browser game. In 2187, Ghost, a rogue courier, must disconnect the corrupted district relay. Level 01 is Neon Slums.

## Run locally

Install Node.js 22 LTS (or another supported Vite 6 version), then open this folder in VS Code and run:

```bash
npm install
npm run dev
```

Open the local URL Vite prints (usually http://localhost:5173). Select **Initiate Run**. No database, external art or API keys required.

## Controls

- A/D or left/right arrows — move
- Space/W/up — jump
- J (hold) — fire in the direction you're facing
- Shift — dash (1 second cooldown, brief damage immunity)
- 1/2/3 — switch unlocked weapons (pistol / SMG / shotgun)
- Escape — pause/resume
- On a touch device, on-screen buttons appear in-game. Weapon pickups automatically equip. Rotate to landscape.

Find the SMG and shotgun on elevated platforms, collect medkits when hurt, defeat the Riot Mech, then reach the relay exit. Pistol ammunition is unlimited; pickup weapons have limited ammo. Falling into a pit ends the run.

## Project map

- `src/main.ts` — Phaser game configuration
- `src/PlayScene.ts` — movement, physics, enemy AI, combat, pickups and game flow
- `src/config.ts` — level coordinates, enemy/pickup spawns and weapon tuning
- `src/art.ts` — procedural pixel-style sprite textures and parallax cityscape
- `src/ui.ts` — title, HUD, touch buttons and pause/death/win screens
- `src/audio.ts` — synthesized sound effects using Web Audio
- `src/style.css` — visual identity and responsive layout

## Build and deploy

```bash
npm run build
npm run preview
```

Push the project to GitHub and import that repository at https://vercel.com/new. Vercel should detect Vite, run `npm run build` and publish `dist`. No environment variables required. `vercel.json` makes those settings explicit.

## Development notes

This starter uses Phaser 3.90, TypeScript and Vite 6. Art is drawn procedurally (no licensed sprite packs). The first version has a single level, limited enemy AI, simple sprite animation and synthesized effects. It does not include a PWA, persistent scores, grenades, a full soundtrack or additional levels. Mobile layout has not been device-tested.

The package registry was unavailable in the creation environment, so dependencies could not be installed and a real browser playthrough or TypeScript build could not be completed there. Run `npm install` and `npm run build` locally before deploying. The level layout and tuning may need adjustments after playtesting.
