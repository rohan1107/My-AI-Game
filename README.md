# Frostline

[Play Frostline on Vercel](https://frostline-game.vercel.app) · [Reference study](docs/reference.md)

Three squads descend from separate ridges onto a mountain relay station. Take the center flag and keep it for **60 consecutive seconds**. The first squad to finish the countdown wins.

![The view from Viper's insertion point on Kestrel Ridge](docs/kestrel-ridge.jpg)

## Start a match

Select a class and choose **Deploy** for a solo match with eight bots. Choose **Multiplayer** to create or join a private room. Share the six-character code with friends. Each player can select a free slot before the host starts. Bots fill vacancies and take over disconnected players.

The flag changes hands when one squad occupies the seven-metre circle without opponents for three seconds. Contesting stops a new capture. The owner's clock keeps running until someone completes a steal, which resets it.

| Class | Loadout | Ability with Q |
| --- | --- | --- |
| Recon | S-9 DMR and P12 | A drone marks enemies within 65 m for the squad for 10 seconds. |
| Assault | AR-36, P12 and MG-58 | Focus tightens spread and halves reload time for 8 seconds. Assault also switches weapons faster. |
| Medic | K-5 SMG, P12 and four treatment kits | Trauma Pulse restores up to 65 HP to everyone in the squad within 14 m. |

Everyone can treat injuries and revive a nearby teammate. Medic takes 1.2 seconds to heal and 1.75 seconds to revive. Other classes take 3 and 4 seconds respectively. A downed player has 10 seconds to receive a revive, followed by a five-second respawn delay.

| Action | Keyboard and mouse |
| --- | --- |
| Move, sprint, toggle crouch | WASD, Shift, C |
| Look, shoot, aim | Mouse, left click, right click |
| Switch weapon, reload | 1–3 or wheel, R |
| Ability, treat or revive | Q, hold F within 3.5 m |
| Scoreboard, menu | Hold Tab, Esc |

On a touch device use the left stick to move, drag on the right to look and tap the action buttons. Landscape gives a wider view. A WebGL 2 browser with hardware acceleration is recommended. Use Performance in Settings to reduce rendering cost.

Use **Settings → Aim sensitivity** in the lobby or pause menu to adjust aiming from 10% to 200% without changing free look. At 100%, each weapon keeps its original zoom sensitivity. Changes save automatically in this browser.

## Development

Use Node 20.19+ or a compatible newer release and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run preview
```

With Chrome installed, run `npm run test:rooms` for a nine-client test with a local signaling broker. Add `-- --live` to test PeerJS Cloud signaling. The test uses two isolated browser profiles and seven more same-origin tabs.

The browser host owns the simulation. Remote clients send controls over WebRTC and receive snapshots. Same-origin tabs can communicate through BroadcastChannel. Host departure ends a match. Keep the host tab in front while playing. These rooms are designed for friends. Network restrictions may prevent direct connectivity, and there is no dedicated game server, host migration, or ranked matchmaking.

## Rendering

Three.js renders an original alpine arena with procedurally textured terrain, normal maps, roughness and ambient occlusion maps, an HDR sky, a panoramic mountain backdrop, soft shadows, and a planar reflection on nearby meltwater. The trees approximate light transmission through needles. Snow particles, shaded light shafts, an adjustable motion blur pass and color grading finish the scene. The menu uses separate original artwork. Sound effects are synthesized locally with Web Audio.

## Alpine operators

[View all three classes from the front and back](docs/operators.jpg) or download a textured model for [Recon](docs/models/recon.glb), [Assault](docs/models/assault.glb) or [Medic](docs/models/medic.glb).

Frostline builds the models in Three.js from [the operator parts](src/operator/) and shares each outfit across all three teams. [The animation code](src/actors.js) places boots from the operator's movement and solves elbow and knee positions as the weapon and stance change. The GLB files capture a single standing pose with movable parts and embedded materials. In-game movement, team colors and snow shading run in the browser.

Run `npm run test:operators` with Chrome installed to check all nine characters and render the preview sheet. Add `-- --export` to generate GLBs in `.qa/` and check that each file reloads with embedded textures and the same dimensions.

## Publishing

Production is the Vercel project `rohan-cca8/frostline-game`. The current workflow publishes via the Vercel CLI. For a fresh checkout, authenticate the CLI and link it using `vercel link --project frostline-game --scope rohan-cca8`. From clean, committed `main`, run `npm run ship` to test, build, push and deploy that iteration. No secrets are stored in the repository.

## Reference analysis

[The analysis](docs/reference.md) covers 48,291 decoded frames. [The viewer](docs/frame-review.html) runs locally and accepts the [compressed metrics](docs/frames.csv.gz) and the original MP4. The source recording stays local. The game does not load it or use its audio.
