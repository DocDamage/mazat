---
name: create-avatar
description: Build an editable Mazat character from a written brief, reference photos, or an existing project. Use for choosing a starter, shaping features, styling hair and clothing, and exporting VRM 1.0 with MToon.
---

## Understand the design

Work in the project directory given by the user. If the user provided neither a reference nor a description, ask for one. Treat images as visual references. Use the requested silhouette, eye and brow shapes, face proportions, hair length and volume, outfit cut, colors and styling details. A written preference takes precedence over an inferred detail. Ask about the body starter only if the user has a preference you cannot determine from the brief. Keep source photos local and out of the exported project.

## Check available assets

Run `node tools/create.mjs --list` or call `avatar_options`. When `importOnly` is true, work from the user's self-contained VRM 1.0. Ask for a file if needed. Inspect its materials with `inspect_avatar` before choosing tints. Start with `examples/anime.json` and set `inputVrm` to the source path relative to the checkout or an absolute path. Preserve the source. Omit shading to keep the existing material style. Skip starter, wardrobe and template operations. Use `create_avatar` or the CLI to produce a new project and VRM under `exports/`.

## Choose local parts

Use MCP `list_pieces` for fitted assets, `list_items` for native Studio items and `search_stock` for factory resources. Without MCP, read `public/library/pieces/index.json`, `public/library/index.json` and `public/library/stock/index.json` respectively. Fitted hairstyle names are in `src/hairstyles.json`. Use the first ID in each group of identical copies. For a bald character set `"locks": {"AllHair":"Bald"}` and omit all other hair slots. Hair color still applies to facial hair. All other styles get a matching scalp automatically.

Use `avatar_options` on the local MCP server or run `node tools/create.mjs --list` from the project root. For a fresh copy, install dependencies once with `npm ci` using Node 22.12+ if missing. On Windows use `npm.cmd` in PowerShell if needed. The repository and desktop ZIP both supply `public/library`. Look at the actual `public/library/pieces/<id>.webp` hair and clothing images. For a revision, start with a copy of the user's .avatar.json file. Preserve untouched settings.

For a template, use the `templates` list. Inspect `public/library/templates/<id>-full.webp` and supply the selected `template` id with any overrides. For example, `{"template":"akane","name":"Aya","hair":"White"}` preserves the template's styling while changing the name and hair color. Template shape values merge by key. Supply a complete wear or locks selection to replace that group. The separate `rigs` list describes source geometry for custom recipes.

Anime uses `build: "Sculpt"`. New Anime and `build: "PS2"` starters default to Athletic. PS2 uses compact geometry, faceted hair and baked shading. Keep the PS2 style on export and use the supplied Three.js loader for the exact shader. Templates keep their authored physiques. Set `build` to `Chibi` for compact mobile proportions. For example, `{"template":"mika","build":"Chibi"}` uses the same outfit and exports a smaller rigged model. Preserve the build when revising a project. Choose a starter using `body` ("Female" or "Male"), or set `base` to a rig id. Sculpt starters wear fitted tops and jeans. Starters and templates have removable underwear. When replacing `wear`, include the desired `InnerBottom` and `InnerTop` layers. Use `wear` to choose clothing and `style` to choose a hair mesh. Use `wear.Onepiece` for a single dress or costume. Keep bundled rig outfits only when preserving an existing project. A different hair mesh attaches to the head without independent spring motion. Check the neckline and scalp from multiple angles.

- Use a `tone` number from `skinTones` for a matched SkinColor face/body pair, `deepSkinTones` for darker human skin or `fantasySkinTones` for non-human colors and a listed `hair` label for cel shading. Zero tone and empty hair retain source maps.
- Use `shading` for rendering preferences. New starters default to `{"preset":"Anime"}`. Choose `Flat` for minimal shading, `Hoyo` for three tones and hair glints `Manga` for monochrome ink, `Noir` for black and white with one part left in color (`accent` is None, Eyes, Hair or Clothing) or `Clay` for a plain sculpted look. Use `avatar_options` for control ranges. Preserve existing overrides during revisions. Set `lighting` to `Studio` (default), `Warm` or `Cool` for three lights with a room reflected in the clothing, `Classic` for flat toon clothing or `Energy` for comic-cover lighting. Energy takes `primary` and `secondary` (#RRGGBB), `backdrop` (Swirl, Lightning or Dark), `glow`, `hairGlow` and `eyeGlow`. Lighting, azimuth, elevation and intensity are editor settings saved in the project. Textures and MToon material controls travel with the VRM.
- Pick a listed `iris`, optional `eyeColor` as #RRGGBB and numeric `brow`. Set `browColor` to `"hair"` or a `#RRGGBB` value, or omit it to keep the original eyebrow color. Check `public/library/features` for swatches.
- Set only relevant `values` using the exact feature keys. Start with subtle changes in the range −30 to 30. Limits are −100 and 100.
- Animal ears support optional `earColors` overrides. For example, `{"ears":"dog","earColors":{"primary":"#563323","secondary":"#d68983","tertiary":"#ffe6c3"}}` colors the fur, inner ear and tuft. Omit any channel to keep its original color.
- Fantasy races: `ears` `elf` or `orc` are pointed skin ears that follow the `tone`. `horns` takes `ram`, `demon`, `dragon` or `oni`, with `hornColors` `primary` (base) and `secondary` (tip). `tusks` takes `small` or `large`. `tail` takes `devil`, `dragon` or `wolf` and hangs from the hips on its own spring bones. The devil and dragon tails take the skin tone, and `tailColors` sets their tip or plates (`secondary`) and the wolf tail's fur (`primary`) and tip (`secondary`). `beast` takes `wolf` or `dragon` and adds a muzzle in the skin tone that leaves the anime eyes and brows free, so blinks and brow expressions still work. The mouth is covered and its visemes don't show. `beastColors` sets `primary` (wolf nose or dragon spikes) and `secondary` (lower jaw and wolf cheek ruff). Pair it with a matching tone, such as 123 for a grey wolf or 127 for a red dragon, plus `ears` `dog` or `horns` `dragon`. `facialHair` `braided` is a full beard with two plaits. `sculpt.preset` `Dwarf` shortens the legs, arms and neck on a broad frame. Fantasy tones 125–127 are orc green, tiefling crimson and drake scarlet. For example, `{"ears":"orc","tusks":"large","tone":125}` or `{"horns":"demon","tail":"devil","tone":126}`.
- Wings come in `feathered`, `bat`, `fairy` and `dragon`. Each style has its own three-color palette (`avatar_options` lists `wingColors`), and `wingColors` overrides any of `primary`, `secondary` and `tertiary` (accent). For example, `{"wings":"dragon","wingColors":{"primary":"#1d3b2a"},"wingPose":"folded"}`. `wingPose` is the rest pose saved in the VRM, `open` by default. Wings use spring bones on their outer joints and carry `Wings Folded`, `Wings Open`, `Wings Flap` and `Wings Glide` glTF animations for engines. The editor previews these under Motion. Check the wings from behind and in motion.
- `headwear` takes `visor-helmet`, `heavy-helmet`, `racing-helmet`, `oni-helmet`, `goggle-helmet`, `headset` or `hood`, and `facewear` takes `shades`, `goggles`, `vr-visor`, `shinobi-mask`, `gas-mask` or `half-mask`. Both can be worn together, such as `{"headwear":"headset","facewear":"vr-visor"}`. `headwearColors` and `facewearColors` set `primary` (shell), `secondary` (trim) and `tertiary` (visor or lens, which glows on visors and slits). The five helmets hide the hair. The hood is cut wide enough to go over it, and the headset sizes itself to the hair. Masks follow each character's own face, across the nose and into the chin.
- `weapon` fills the right hand and `offhand` the left. Each takes one item. Blades: `sword`, `katana`, `plasma-katana`, `energy-katana`, `tanto`, `kunai`, `hunting-knife`, `cleaver`, `greatsword`. Polearms: `glaive`, `drake-glaive`, `battleaxe`, `baton`, `stake`, `wand`. Guns: `pistol`, `burst-pistol`, `revolver`, `smg`, `rail-rifle`, `blunderbuss`. Gear: `shield`, `shuriken`, `claws`, `stake-gauntlet`, `exo-gauntlet`. The gauntlets close over the fist or ride the forearm, and plasma, UV, shock and rail parts glow. Use the same item in both hands for pairs, such as `{"weapon":"revolver","offhand":"revolver"}`. Items follow `Weapon_R` and `Weapon_L` socket bones, and the VRM carries finger-only `Weapon Grip Right` and `Weapon Grip Left` glTF animations that close each hand. The editor applies the grips automatically, keeps held items off the body during previews and offers other hand poses under Motion. Those previews are not saved.
- Use a fitted garment’s material keys or an imported VRM’s material indices for `tints` (#RRGGBB) or `textures` (base64-encoded UV-matched PNG data without the data URL prefix). Clear those maps when changing outfits. Follow the sibling edit-avatar-item skill for custom surface work.

### Sculpt

For an adjustable physique choose `build: "Sculpt"` or `build: "PS2"` on a library starter or template. Choose `sculpt.preset` from Slim, Athletic, Curvy and Hourglass for Female or Slim, Athletic, Muscular and Heavyweight for Male. Check `avatar_options` for the exact keys by body. Use absolute overrides under `sculpt.values` in the range −100 to 100, for example `{"body":"Male","build":"Sculpt","sculpt":{"preset":"Muscular","values":{"arms":72,"frame":65}}}`. Ordinary `values` still controls the face and hair. Its five body sliders apply only in the other styles. Preserve both sets of settings on edits. Check the fit in motion. Save the editable project alongside the baked VRM.

Anatomical detail is part of `sculpt.values` and bakes into the VRM mesh. `cleft`, `gluteShape`, `seatFold` and `softness` go from 0 to 100, as do `sulcus` and `underfold` on Female bodies. `cleftWidth`, `seatLeft`, `seatRight` and `asymmetry` go from −100 to 100, as do `rootWidth`, `rootHeight`, `bustLeft` and `bustRight` on Female bodies. Fabric covers most creases, so check them on the layers that show.

`softTissue` adds optional secondary motion to Sculpt and PS2 characters, for example `{"softTissue":{"breast":{"mode":"simulated","preset":"Athletic"},"glutes":{"mode":"simulated","preset":"Firm"}}}`. Presets are Firm, Average, Soft, Athletic and Supported. Use `values`, `left` and `right` for overrides from 0 to 100, with `"preset":"Custom"`. Male bodies have `glutes` only. Omit it to keep the rig's own springs. Read [what reaches other apps](../../../docs/compatibility.md#soft-tissue-motion) before promising motion in an engine.

`legLength`, `torsoLength`, `neckLength`, `armLength`, `handSize` and `footSize` go from −100 to 100 in `sculpt.values`. They move the skeleton together with the mesh and clothes.

### Layers

`decals` lays a transparent PNG over a texture, for example `{"decals":{"body":{"image":"<base64 PNG>","opacity":80}}}`. Use `body`, `face` or a garment material key. The PNG must follow that texture's UV layout. `hairTips` dyes the ends of the hair, for example `{"hairTips":{"color":"#e05a9c","start":45}}`.

### Seeds, edits and other files

Run `node tools/batch.mjs` for its usage, or use the MCP tools `generate_avatars`, `patch_avatar`, `measure_avatar` and `export_glb`. The same seed and inputs always give the same character, 20 at most per call. Variations keep the sections named in `locked`. For a small revision prefer `patch_avatar` with `preview` first. It changes only the listed settings and writes new files. A GLB has no toon shading, spring bones or expression presets, so give the user the VRM as well. Run `npm run validate -- model.vrm` from a full checkout to check a file against the glTF specification.

### Fitted parts

Use MCP `list_pieces` with `body`, `slot`, `query` and `offset` to search names, filter base layers by fit, and see material keys. For offline lookup use `public/library/pieces/index.json` and `src/wardrobe.json`. Inspect `public/library/pieces/<id>.webp` before selecting. Pass IDs by slot. For example, use `"wear":{"Tops":"Tops-019","Bottoms":"Bottoms-002","Shoes":"Shoes-001"}` with `"locks":{"Front":"Front-001","Back":"Back-101"}`. Use the requested separates or Onepiece. Omit a slot to leave it empty in a fitted selection. Set `"outfit":"none","wear":{}` to remove every item. Optional slots include Outerwear, AccessoryNeck, AccessoryArm, Socks, InnerTop and InnerBottom. Search hair by style or group using `list_pieces`, e.g. `slot: "Front", query: "blunt bangs"`. Use the returned ID in `locks`. Aliases share the same mesh or scalp. AllHair replaces Front and Back. Use the hair color label independently. Remove wear or locks to return to the corresponding template selection.

For clothing, `list_pieces` returns one item per cut. Choose the desired `finishes[].id` for the wear slot and use that finish's `dyes[].key` values for Primary, Secondary and Tertiary. Some simple layers offer fewer areas. Supply hex colors under `tints` or base64 UV-matched RGB/RGBA PNGs under `textures`. For example, `"wear":{"Tops":"Tops-001"},"tints":{"Tops-001.0.primary":"#163058","Tops-001.0.secondary":"#ed5548","Tops-001.0.tertiary":"#ffc141"}` gives a navy tee with coral and gold accents. Preserve other requested slots. Clear obsolete keys for the replaced garment when switching finishes. Check the rendered areas since panel boundaries vary by finish.

Fitted separates use Astrid or Rimor as the receiving rig. Use the `materials[].key` from `list_pieces` for `tints` and `textures`. For example, `"tints":{"Tops-119.0":"#3f6092","Socks-001.layer":"#262837"}` changes a school jacket and tights independently. The `.layer` key controls a painted body layer before compositing. Use `avatar_options` for named fabric colors. Prefer these stable keys for separates, since numeric VRM indices can change with wardrobe order. Recheck fit during motion. The preview clip and facial expression selection stay in the editor.

`fashion` adjusts the fit of worn clothes, for example `{"fashion":{"version":1,"edits":{"Bottoms-104":{"hemLength":40,"flare":60}}}}`. Use the `adjustments` ranges from `list_pieces`, which also accepts a `style` such as Skirts or Formal.

## Produce and check both files

Call `create_avatar` with a recipe object and simple output stem, or save a UTF-8 JSON recipe and run `node tools/create.mjs recipe.json sora`. Each run makes a new directory in exports. This example uses a fitted tee, trousers and sneakers with a layered crop.

```json
{
  "name": "Sora",
  "base": "Yvette-Proto",
  "style": "Astrid",
  "wear": {"Tops":"Tops-007","Bottoms":"Bottoms-003","Shoes":"Shoes-007","InnerBottom":"InnerBottom-001","InnerTop":"InnerTop-005"},
  "hair": "Blond",
  "tone": 17,
  "iris": "Rimor",
  "eyeColor": "#3676be",
  "brow": 151,
  "values": {"eyeSize": 12, "jaw": -10, "hairVolume": 8},
  "tints": {"Tops-007.0.primary": "#6547ab"}
}
```

Confirm both output paths exist and check the reported MToon count. Open the project via Open character when the editor is available. Check the face, coverage and fit against the brief. If possible, verify the exported VRM in the destination viewer as well. Explain approximations and identify untested views. Give the user both absolute file paths. Keep edits outside original assets and avoid overwriting prior versions.

For Three.js, Blender, Unity or Unreal handoff, follow [Import a Mazat character](../import-mazat/SKILL.md). Use the matching kit preview to check the chosen style, particularly PS2.
