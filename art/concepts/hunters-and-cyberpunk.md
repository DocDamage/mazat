# Cyberpunk and vampire hunter roster

Source sheets: `C:\Users\dferr\Downloads\install to mazat\` (outside Git).
The sheets set silhouette, colour and details only. Every piece is rebuilt in
Mazat's own cel style: shells from the garment pipeline, rigid props lofted like
`src/weapons.js`, colours from the fabric palettes and dye zones, outlines and
shading from the toon materials. Nothing is traced from the painted sheets.

The "set of 6, no weapons" sheets repeat cyberpunk 01–03 and 07–09, and the
"without weapons" vampire sheets repeat the vampire sheets. They are reference
for the unarmed look only: 18 characters in all.

## Pipelines

| Key | Pipeline | Exists |
|---|---|---|
| suit | `art/fashion/suit.mjs` bodysuit with panels, pipe and emblems | yes |
| garment | `art/fashion/garments/*.mjs` shells (tops, bottoms, outerwear) | yes |
| coat | long coat shell from the hips to mid-calf, with tattered or split hems and lining zone | new: extends Outerwear |
| head | `headwear` and `facewear` in `src/headwear.js`: helmets, hood and headset; shades, goggles, visor and masks | yes |
| armour | rigid plates on bone sockets: pauldrons, chest plate, bracers, greaves, knee pads | new: shares the weapon loft |
| gear | belts, harnesses, bandoliers, pouches, holsters, scarves | new: thin shells and sockets |
| back | backpacks, jetpacks, scabbards, holo emitters on the back socket | new: next to wings |
| weapon | held props in `src/weapons.js` and `traits.held` | yes: four props today |
| race | head and body traits in `src/races.js`: elf and orc ears, horns, tusks, wolf and dragon heads, tails, braided beard, Dwarf build, fantasy tones 125–127 | yes |

### Race traits

| Trait | Options | For | Status |
|---|---|---|---|
| Pointed ears (skin) | elf, orc | V01, V02 | done |
| Horns | ram, demon, dragon, oni | V03, V05, C07 | done |
| Tusks | small, large | V02 | done |
| Tail (spring bones) | devil, dragon, wolf | V03, V05, V06 | done |
| Braided beard | facialHair `braided` | V04 | done |
| Dwarf physique | Female and Male | V04 | done |
| Fantasy tones | 125 orc green, 126 tiefling crimson, 127 drake scarlet | V02, V03, V05 | done |
| Dragon head | `beast` `dragon`: snout, nostrils, teeth, banded jaw, jaw spikes, brow ridges, forehead crest; pair with tone 127 and dragon horns | V05 | done |
| Wolf head | `beast` `wolf`: muzzle, nose, fangs, white jaw and cheek ruff; pair with tone 123 and dog ears | V06 | done |

## Characters

Status: `todo`, `wip`, `done`. Each character ends as a starter template in
`src/templates.js` with its own icon and portrait.

### Cyberpunk

| # | Name | Pieces | Pipelines | Status |
|---|---|---|---|---|
| C01 | Ghost Shinobi | graphite suit with cyan glow lines; full face mask with visor slits; scarf; utility belt, thigh holster; knee pads; twin back scabbards | suit, head, gear, armour, back | todo |
| C02 | Neural Weaver | dark suit with violet piping, high collar; VR visor and headset; chest harness with orange cables; deck backpack; holo panel; belt pouches; knee pads | suit, head, gear, back, armour | todo |
| C03 | Titan Vanguard | grey undersuit; full yellow and grey plate set with hazard stripes; helmet with amber visor; thruster pack | suit, armour, head, back | todo |
| C04 | Onyx Enforcer | black suit with crimson lines; chest plating with emblem; shoulder pads; armoured gauntlets; long coat with high collar and crimson lining; visor helmet | suit, armour, coat, head | todo |
| C05 | Trauma Responder | white and teal suit with lime accents; helmet with green visor; harness; medical backpack with cross; thigh pouches; arm bracers; heavy boots | suit, head, gear, back, armour | todo |
| C06 | Wasteland Nomad | worn leather and cargo trousers; scrap shoulder and knee plates; gas mask; scarf; crossed harnesses; satchel; neon graffiti marks | garment, armour, head, gear, back | todo |
| C07 | Ronin Edge | navy suit; armoured haori with violet trim and plated skirt; obi sash; oni mask helmet with horns; violet limb armour | suit, coat, head, armour, gear | todo |
| C08 | Aero-Drifter | lime, blue and white racing suit with sponsor-style panels; full racing helmet; jetpack; boot thrusters | suit, head, back, armour | todo |
| C09 | Iron Fist | olive armour vest and plates; orange exo arms; visor helmet; cargo trousers; boots | armour, head, garment | todo |
| C10 | Synth Star | iridescent bodysuit with shorts and cropped vest; headset and choker; holo wings; thigh-high tech boots | suit, garment, head, back | todo |
| C11 | Tech-Acolyte | black hooded robe with gold circuit trim; mask; stole; bead strands; backpack | coat, head, gear, back | todo |
| C12 | Specter Operative | chrome suit with green lines; goggle helmet; slim harness and pack | suit, head, gear, back | todo |

### Vampire hunters

| # | Name | Pieces | Pipelines | Status |
|---|---|---|---|---|
| V01 | Elven Daywalker | elf ears; long silver hair; round shades; black long coat with tattered hem; silver pauldrons, bracers and greaves; belts | race, head, coat, armour, gear | todo |
| V02 | Oni-Orc Bloodreaper | green skin, tusks, pointed ears; spiked pauldrons; open sleeveless long coat; bandolier; skull buckle belt; spiked bracers; heavy boots | race, armour, coat, gear | todo |
| V03 | Tiefling Nightstalker | red skin; ram horns; spade tail; long coat with red lining and high collar; shades; chain | race, coat, head, gear | todo |
| V04 | Dwarven Forge-Hunter | dwarf build; braided beard; red goggles; plate pauldrons, bracers and greaves; long coat; bandolier | race, head, armour, coat, gear | todo |
| V05 | Draconic Blood-Drake | dragon head and horns; scales; tail; clawed feet; spiked long coat with red collar; shades | race, coat, armour, head | todo |
| V06 | Lycan-Beastkin Hunter | wolf head; fur; tail; claws; tattered long coat; crossed straps; shades | race, coat, gear, head | todo |

### Headwear

| Piece | Id | For | Status |
|---|---|---|---|
| Visor helmet | `headwear` `visor-helmet` | C04, C09 | done |
| Heavy helmet with hazard stripes | `headwear` `heavy-helmet` | C03, C05 | done |
| Racing helmet | `headwear` `racing-helmet` | C08 | done |
| Oni helmet with horns and face plate | `headwear` `oni-helmet` | C07 | done |
| Goggle helmet | `headwear` `goggle-helmet` | C12 | done |
| Headset, sized to the hair | `headwear` `headset` | C02, C10 | done |
| Hood with trim and lining | `headwear` `hood` | C11 | done |
| Round shades | `facewear` `shades` | V01, V03, V05, V06 | done |
| Goggles | `facewear` `goggles` | V04 | done |
| VR visor | `facewear` `vr-visor` | C02 | done |
| Full face mask with glowing slits | `facewear` `shinobi-mask` | C01 | done |
| Gas mask | `facewear` `gas-mask` | C06 | done |
| Half mask | `facewear` `half-mask` | C11 | done |

## Weapons

Each weapon is a held prop for either hand, with a matching back or hip
holster where the sheet shows one.

| Owner | Weapon | Status |
|---|---|---|
| C01 | `plasma-katana`, `kunai`, `shuriken`; scabbard waits for the back slot | done, scabbard todo |
| C03 | `rail-rifle` | done |
| C04 | `burst-pistol`, `baton` | done |
| C06 | `cleaver` | done |
| C07 | `energy-katana`, `tanto`; scabbard waits for the back slot | done, scabbard todo |
| C09 | `exo-gauntlet` | done |
| V01 | `katana`, `stake` in both hands; scabbard waits for the back slot | done, scabbard todo |
| V02 | `greatsword` | done |
| V03 | `smg` in both hands, `glaive` | done |
| V04 | `blunderbuss`, `battleaxe` | done |
| V05 | `drake-glaive`, `stake-gauntlet` | done |
| V06 | `revolver` in both hands, `claws`, `hunting-knife` | done |

Holsters and scabbards come with the gear and back slots.

## Build order

1. Suits for the ten bodysuit characters (C01, C02, C03, C04, C05, C07, C08, C10, C12 and V-undersuits) with the existing generator.
2. Weapons: grow `src/weapons.js` from four props to the full list.
3. Headwear slot and the helmets, masks and visors.
4. Long coats, with lining and tattered hems.
5. Rigid armour plates and gear (belts, harnesses, packs).
6. Race traits: horns, tails, tusks, beard, dwarf build, then the dragon and wolf heads.
7. Assemble each character as a starter template with icon and portrait.
