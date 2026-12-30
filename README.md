# Frostline

[Play Frostline on Vercel](https://frostline-game.vercel.app) · [Reference study](docs/reference.md)

Three squads of three start at separate edges of the map. Take the center flag and keep it for **60 consecutive seconds**. The first squad to finish the countdown wins.

| Kestrel Ridge | Ember Canyon | Pinefall Valley |
| --- | --- | --- |
| ![Snowy peaks](public/ridge.webp) | ![Red sandstone mesas](public/canyon.webp) | ![Forested slopes](public/valley.webp) |
| Push down open snowfields toward an alpine relay. | Fight through sandstone terraces and mining derricks. | Follow wooded paths to a relay defended by watchtowers. |

## Start a match

Enter a name of up to 14 characters in the header, or leave it blank for a numbered operator name. Use **Change map** in the lower right to choose a battlefield. Select a class and choose **Deploy** for a solo match with eight bots.

Choose **Multiplayer** to create or join a private room. Share the six-character code with friends. The host can change the map in the squad lobby for everyone. Names move with players when they change seats and appear on the scoreboard. Bots fill vacancies and take over disconnected players.

The flag changes hands when one squad occupies the seven-metre circle without opponents for three seconds. Contesting stops a new capture. The owner's clock keeps running until someone completes a steal, which resets it.

| Class | Loadout | Ability with Q |
| --- | --- | --- |
| Recon | Scoped AR-9S (30 rounds) and P12 | A drone marks enemies within 65 m for the squad for 10 seconds. |
| Assault | AR-36 (32 rounds), P12 and MG-58 | Focus tightens spread and halves reload time for 8 seconds. Assault also switches weapons faster. |
| Medic | Compact AR-5C (30 rounds), P12 and four treatment kits | Trauma Pulse restores up to 65 HP to everyone in the squad within 14 m. |

Hold the left mouse button or the touch **Fire** button for automatic fire. The primary rifle reloads when empty if reserve rounds are available.

Everyone can treat injuries and revive a nearby teammate. Medic takes 1.2 seconds to heal and 1.75 seconds to revive. Other classes take 3 and 4 seconds respectively. A downed player has 10 seconds to receive a revive, followed by a five-second respawn delay.

| Action | Keyboard and mouse |
| --- | --- |
| Move, sprint, toggle crouch | WASD, Shift, C |
| Look, shoot, aim | Mouse, left click, right click |
| Switch weapon, reload | 1–3 or wheel, R |
| Ability, treat or revive | Q, hold F within 3.5 m |
| Scoreboard, menu | Hold Tab, Esc |

On a touch device use the left stick to move, drag on the right to look and tap the action buttons. Landscape gives a wider view. A WebGL 2 browser with hardware acceleration is recommended. Use Performance in Settings to reduce rendering cost.

Use **Settings → Aim sensitivity** in the lobby or pause menu to adjust aiming from 10% to 200% without changing free look. At 100%, each weapon keeps its original zoom sensitivity. Under **Settings → Crosshair**, preview Cross, Dot, Circle, T or Chevron, choose from six colors and set size from 50% to 200%. The default white Cross switches to a red dot when fully zoomed. Custom reticles stay visible while aiming. Use **Reset crosshair** to restore the default. Your name, map choice and settings save locally in this browser.

## Development

Use Node 20.19+ or a compatible newer release and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

With Chrome installed, run `npm run test:loadout` after building to exercise the name field, map selection, repeated deployments and crosshair settings on desktop and emulated touch screens. Run `npm run test:rooms` for a nine-client test with a local signaling broker. Add `-- --live` to test PeerJS Cloud signaling. The test uses two isolated browser profiles and seven more same-origin tabs.

The browser host owns the simulation. Remote clients send controls over WebRTC and receive snapshots. Same-origin tabs can communicate through BroadcastChannel. Host departure ends a match. Keep the host tab in front while playing. These rooms are designed for friends. Network restrictions may prevent direct connectivity, and there is no dedicated game server, host migration, or ranked matchmaking.

## Rendering

Each of the three Three.js arenas has its own height field, cover, skyline, vegetation and lighting. The simulation, renderer and radar use the same ground and obstacle data. Terrain materials combine procedural textures, normal maps, roughness and ambient occlusion. The renderer uses an HDR sky, panoramic terrain, soft shadows, planar reflections, light transmission through foliage, airborne particles, light shafts, optional motion blur and color grading. The menu uses separate original artwork. Sound effects are synthesized locally with Web Audio.

## Operators

[View all three classes from the front and back](docs/operators.jpg) or download a textured model for [Recon](docs/models/recon.glb), [Assault](docs/models/assault.glb) or [Medic](docs/models/medic.glb).

Frostline builds the models in Three.js from [the operator parts](src/operator/) and shares each outfit across all three teams. [The animation code](src/actors.js) places boots from the operator's movement and solves elbow and knee positions as the weapon and stance change. The soldiers have articulated hands and limbs, sculpted uniforms, headsets and class-specific packs and weapons. In the game, their uniforms change between snow, desert and woodland camouflage. The downloadable GLBs capture a standing pose with movable parts and embedded alpine materials.

Run `npm run test:operators` with Chrome installed to check all nine characters and render the preview sheet. Add `-- --export` to generate GLBs in `.qa/` and check that each file reloads with embedded textures and the same dimensions.

## Publishing

Production is the Vercel project `rohan-cca8/frostline-game`. The current workflow publishes via the Vercel CLI. For a fresh checkout, authenticate the CLI and link it using `vercel link --project frostline-game --scope rohan-cca8`. From clean, committed `main`, run `npm run ship` to test, build, push and deploy that iteration. No secrets are stored in the repository.

## Reference analysis

[The analysis](docs/reference.md) covers 48,291 decoded frames. [The viewer](docs/frame-review.html) runs locally and accepts the [compressed metrics](docs/frames.csv.gz) and the original MP4. The source recording stays local. The game does not load it or use its audio.
