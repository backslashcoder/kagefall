# Kagefall

A side-view 3D stickman sword-fighting game for the browser. Built with Three.js, Rapier physics, TypeScript and Vite. All models, textures, animation and sound are generated in code.

    npm install
    npm run dev      # play while developing
    npm run build    # production files in dist/ (host on any static server)

| Folder | What is in it |
|---|---|
| `src/game` | Waves, enemies and difficulty (`roster.ts`), enemy AI, combat rules, camera |
| `src/fighter` | Poses, move set (`moves.ts`), character rig, ragdolls |
| `src/render` | Arena, weather, reflections, effects, post-processing |
| `src/core` | Input, audio, saved settings; `devtools.ts` is a test bot, excluded from builds |
| `src/ui` | Menus, HUD, touch controls |

## Deploy to Vercel

Import this repository at vercel.com/new and press Deploy. `vercel.json` already sets the build command, output folder and caching, and no environment variables are needed. Later pushes to `main` deploy automatically.
