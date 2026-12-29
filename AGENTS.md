# Frostline release workflow

The owner wants every completed game iteration pushed to `rohan1107/My-AI-Game` and hosted on Vercel. Keep this workspace connected to that repository. Use `main` unless the owner asks for another branch.

- Review status, sync with the remote, and preserve unrelated changes.
- Run `npm test` and `npm run build`. Test the affected flows in a browser. For multiplayer changes, run `npm run test:rooms` as well.
- Stage the iteration's game files, tests, original assets, and relevant documentation explicitly. Exclude credentials, local captures and the original reference footage.
- Commit the finished iteration with a descriptive message, then run `npm run ship` on a clean, committed main branch linked to the Vercel project `rohan-cca8/frostline-game`. This pushes main and deploys directly. If other unrelated local edits are present, publish from a clean checkout of the committed revision.
- Check the remote commit and the production page at https://frostline-game.vercel.app. Report the commit, live link and anything still unverified. If native Git integration is enabled later, use its deployment for a pushed commit and avoid duplicates.
