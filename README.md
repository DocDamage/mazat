# [Mazat](https://mazat.maravilla.fun/)

Create a rigged Chibi, Anime or PS2 character for a game or animation. Try a different palette, compare toon shading, and see how the character reads from a gameplay camera. Work in the visual editor or give an AI agent a saved project to make variations.

**[Launch the editor](https://mazat.maravilla.fun/studio/)** · [Download for Windows and macOS](https://github.com/maravillalabs/mazat/releases/latest/download/Mazat.zip) · [Play the demo](https://mazat.maravilla.fun/#play) · [Read the guides](https://mazat.maravilla.fun/docs/intro/)

[![Lumi in the Mazat editor with hairstyle previews and hair color swatches](docs/media/editor.jpg)](https://mazat.maravilla.fun/studio/)

## Buildings, creatures and towns

[View the architecture renders](docs/level%20skinning/render-review/README.md) · [Implementation plan](docs/level%20skinning/MAZAT_Level_Skinning_v2.md) · [Test results and open work](docs/level%20skinning/MAZAT_IMPLEMENTATION_PROGRESS.md)

Structures opens Structure Studio. Its architectural construction tools include a reviewed GLB reconstruction workflow. The generated outline changes openings. Retain source assets and review the shape, rights, floor plan and entrance before approving. Source-only tools require a complete checkout and npm ci.

- Run `node tools/kinds/verify-identity.mjs ../mazat-identity-review` to check 18 building types, four high-rises, six repaired features and five mapped building uses in a new folder.
- Add `--paint` to the skin fixture command for the three painted house studies. Add `--district` to the town check for street and district materials.
- Run `node tools/kinds/skin-fixture.mjs ../mazat-skin-demo` to make three regional kits and a Godot test project.
- Run `node tools/kinds/check-town.mjs ../mazat-town-demo` for the 25-tile Godot test with a local Godot executable on PATH.
- Run `node tools/kinds/check-block.mjs ../mazat-block-demo` to restyle three real blocks and walk them in Godot. `node tools/kinds/skin-lots.mjs check PLACE LOTS.json` reviews your own list against the street.
- Run `npm run test:creatures` for the creature regression suite.

The desktop package carries runtime scripts. The bulk conversion CLI stays in the source checkout. Use private output folders outside the repository. Keep avatars and creature rigs out of building conversion.

## Launch trailer

https://github.com/user-attachments/assets/0e4baf39-dd09-4fde-a6f9-b5fcadf5feb3

## Try it in two minutes

1. Open the editor in a browser. Start from a template or choose **New character** and pick a style and body.
2. Try a hairstyle, change the outfit, then select a fabric color and compare lighting in the viewport.
3. Use **Save** to keep an editable `.avatar.json` project. Choose **Export VRM** to take a rigged character into your engine.
4. Open [Canopy Walk](https://mazat.maravilla.fun/#play) (DEMO) and choose **+ VRM** to try your export in a 3D scene.

The website, ZIP and repository share the same templates, rigs, wardrobe, hair, textures, motion previews and downloadable resources. Recent characters stay in your browser. **Open character** also accepts saved projects and self-contained VRM 1.0 files. Imported controls depend on the rig and materials. Projects can embed a copy of your model, so check the file before sharing it.

## Run the desktop download

For a faster development experience, it's recommended to download the desktop app if you find yourself liking the browser editor.

Extract the [ZIP](https://github.com/maravillalabs/mazat/releases/latest/download/Mazat.zip) first. Install Python 3.10 or later. On Windows double-click **Start Studio.cmd**. On macOS run `python3 launch.py` from the extracted folder. Keep `public/library` with the editor. The optional command-line robot samples are in `Samples/`. The local server listens on your computer only.

## Work with an agent

Install Node.js 24 and run `npm ci` in a checkout, or `npm ci --omit=dev` in the extracted download. Configure your MCP client to run `node` with the absolute path to `tools/mcp.js` as its argument. You can also use the [command line](https://mazat.maravilla.fun/docs/agents/).

> Inspect my character's materials. Make a warm and a cool variation of the jacket, keep the face and hair unchanged, and save a separate project and VRM for each.

For new characters use the [creation skill](.agents/skills/create-avatar/SKILL.md). For existing characters use the [editing skill](.agents/skills/edit-avatar-item/SKILL.md). For engine handoff, follow the [import skill](.agents/skills/import-mazat/SKILL.md) and compare the result with the kit's reference images.

To chat with an agent inside the editor while it changes Mazat itself, run `npm run workshop` in a checkout and open http://127.0.0.1:46151. The workshop serves the editor live from `src/`. Its chat panel drives the Claude Code or Codex app already signed in on your computer, so it runs under your own login. Saved changes hot-reload while your open character stays on screen, and garments in `art/fashion/garments/` rebuild as you save them. Claude Code asks in the panel before running commands, and Codex works inside its own sandbox. If either app is somewhere unusual, set `MAZAT_CLAUDE` or `MAZAT_CODEX` to its binary.

[Unity](https://mazat.maravilla.fun/docs/unity/) · [Unreal Engine](https://mazat.maravilla.fun/docs/unreal/) · [Godot](https://mazat.maravilla.fun/docs/godot/) · [Three.js](https://mazat.maravilla.fun/docs/web/) · [Blender and compatibility notes](docs/compatibility.md)

## Made with Mazat

[Browse the showcase](https://mazat.maravilla.fun/#showcase)

## Build from source

```sh
git clone https://github.com/maravillalabs/mazat.git
cd mazat
npm ci
npm run dev
```

Open the URL printed by Vite. Run `npm test` for the test suite, `npm run build` to generate and validate the site and desktop package inputs, and `npm run preview` to review the result. Run `python tools/package_studio.py` after building to create a complete desktop ZIP. Cloudflare Pages hosts the site and editor. GitHub Actions publishes the desktop release and redirects the old website. See [website maintenance](site/README.md) for the release process.

## Community

Forks are welcome. Pull requests are disabled.

To report a bug, have your agent follow the [reporting instructions](CONTRIBUTING.md) and check existing issues first.

## License

Mazat is free and open source under the [MIT License](LICENSE).

**You can use characters created with Mazat in personal and commercial projects**, including games, films, animations, videos and other creative works. Maravilla Labs requires no royalties, attribution or additional purchases to use your exported characters.

You are welcome to fork Mazat, modify the editor, extend its asset library and build your own character creation tools.

Third-party assets featured in the Canopy Walk demo are subject to their respective licenses. Assets you import yourself remain subject to their original terms.

See [credits and notices](https://mazat.maravilla.fun/docs/license/).

Copyright © 2026 Maravilla Labs LLC.
