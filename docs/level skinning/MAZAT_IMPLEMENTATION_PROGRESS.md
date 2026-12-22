# Level skinning progress

Read this first when continuing. The plan is `MAZAT_Level_Skinning_v2.md`, the original scope is `level skinning plan.txt` and the working rules are in `docs/MAZAT_IDE_HANDOFF.md`.

## Architecture 2.2 integration · 21 December 2026

Continue on `feature/lighting-vfx-motion`. The regional implementation in `a0971a2` already included the baseline conversion work. This integration carries forward reviewed openings, room layouts, detail profiles, terrain, services, lot checks, resting loads and deformation fixes. It combines them with the painted studies, district shaders, unique building geometry and repaired Niagara placements. Skip the historical installer.

[Render comparisons and offline gallery](render-review/README.md) · [Implementation and commands](MAZAT_Level_Skinning_v2.md) · [IDE handoff](../MAZAT_IDE_HANDOFF.md)

### Results on the merged source

Linux, Node 24.24.0 and Godot 4.8 stable. The project pins Node 24.11.1. The following results refer to the integrated implementation, with build and test outputs kept outside version control.

| Check | Result |
|---|---|
| `npm ci --offline --no-audit --no-fund`, `npm test` | 648 passed across four groups (136, 123, 379, 10), zero failed, skipped or cancelled |
| `npm run build` | 12,895 library files verified, 13,062 site files checked, 103 Godot scripts and 174 dependencies. Vite warned about chunks larger than 500 kB. |
| `tools/kinds/audit-visuals.mjs` | 3,936 configurations without errors. All 858 tile plans retained 1,066 mapped buildings at seed 1. Four earlier bends and six additional features were present with zero drops or unresolved diagnostics. |
| `tools/kinds/verify-identity.mjs` | 22 distinct normalized catalog silhouettes. All 33 individual records matched the 2.2 kit for geometry counts and silhouette digests. |
| Native assembly and movement | Exported the five affected tiles individually with `--district`. Verified their assets, staged them beside 33 individual models, mounted 38 kits and completed 10 walker checks in Godot. |
| `tools/kinds/skin-fixture.mjs` with `--paint` | Three houses built with zero validator warnings. Godot passed `verify-skin.gd` and `verify-finish.gd` for each. |
| `tools/kinds/check-town.mjs` with `--district` | 25 tiles, 88 regions, 6,562 modules, 19,686 states. All five seeds passed 31 checks each. |
| Offline gallery | 117 renders and four concepts loaded locally at desktop and phone widths. Image switching, zoom and keyboard navigation passed. |

### Remaining work

- Inspect the [Queen Street junction](render-review/images/Blender/Town/junction.webp) at tile `16,12` and the [crossing](render-review/images/Blender/Town/crossing.webp). The added road is traversable. Surface overlaps, dark patches and broken markings remain visible in the assembled view.
- Improve the repeated upper façades, storefronts, window depth, foundations, planting and lighting. Render comparable views after each pass. Only three exterior house concepts and one lakefront concept have direct comparisons.
- The integrated checks covered every tile plan and selected live exports. The earlier 858-tile disk export and Blender images were produced with the separate 2.2 kit. Repeat the complete district export and review on the target hardware before release.
- No existing player saves require conversion. Keep fresh save, damage persistence and unload/reload coverage.

## Earlier development record · 21 December 2026

- Worktree `C:/dev/mazat-level-skinning`, local branch `feature/level-skinning`, based on `9cf2166`. This was the local state before `a0971a2`.
- The v2 patch is applied once (SHA-256 `27515059…c6fb` checked). Do not apply it again.
- Batch 3 (reviewed openings), the 12-source corpus gate from section 4, batch 6 (rooms), batch 7 (terrain), most of batch 8 (architectural detail), batch 9 (interiors and services) and batch 10 (town assembly) are implemented on top of the patch.
- Generated evidence is outside Git in `C:/dev/mazat-skin-lab`.

## Reproduced handoff results

Windows 11, Node 26.15.0 (the repository pins 24.11.1), Godot 4.8 stable, Blender 5.3.1 (the plan used 4.3.2).

| Check | Result |
|---|---|
| Tests before the patch | 504 passed |
| Tests after the patch | 515 passed |
| Production build with the patch | Passed, 13,057 site files, 95 Godot scripts, 163 dependencies |
| Three control kits | 79, 91 and 85 modules, no validator warnings, round trips identical |
| `verify-skin.gd` | Passed for all three kits |
| Blender comparison, action extraction and publishing | Passed |
| Interrupted batch recovery | Passed |
| 200 synthetic jobs | Passed, 225 MB peak sampled RSS |
| 25-tile town | Assets verified, 31 checks passed on seeds 1, 12, 19, 26 and 57 |

After batch 3 and the corpus gate: 524 tests passed (136, 123, 255 and 10), the build passed, and `verify-skin.gd` and `verify-openings.gd` passed on fresh kits. Logs from this closing run are in `C:/dev/mazat-skin-lab/final`.

After batch 6: 531 tests passed (136, 123, 262 and 10), the build passed, `verify-skin.gd`, `verify-openings.gd` and `verify-rooms.gd` passed on fresh kits, and the 25-tile town passed all 31 checks on five seeds. Logs are in `C:/dev/mazat-skin-lab/final2`; the room walks are in `rooms2.*.log` beside it. Blender, recovery and the 200-job stress run were not repeated.

Not rerun: the full 858-tile town, the single-lot PowerShell walkthrough, and anything on Node 24.11.1 or Blender 4.3.2.

After batch 9: 574 tests passed (136, 123, 305 and 10), the build passed, `verify-skin.gd`, `verify-openings.gd`, `verify-rooms.gd` and `verify-services.gd` passed, and the 25-tile town passed all 31 checks on five seeds. Logs are in `C:/dev/mazat-skin-lab/final3`; the service checks are in `services2.*.log` beside it.

After batch 10: 587 tests passed (136, 123, 318 and 10), the build passed, `verify-skin.gd`, `verify-openings.gd`, `verify-rooms.gd` (6 homes) and `verify-services.gd` (3 homes) passed on fresh kits, the 25-tile town passed all 31 checks on five seeds, and `check-block.mjs` passed. Logs are in `C:/dev/mazat-skin-lab/final5`. Blender, recovery, the 200-job stress run and the full 858-tile town were not repeated.

After batch 7: 592 tests passed (136, 123, 323 and 10), the build passed, all four kit checks passed on fresh kits, the 25-tile town passed all 31 checks on five seeds, and `check-block.mjs` passed on three blocks. Without reviewed lots the 25-tile export is byte-identical to the one after batch 10. Logs are in `C:/dev/mazat-skin-lab/final7` and `block7.log` beside it.

## Batch 3: reviewed openings

A review can now keep the source's doors and windows instead of having them replanned.

- `skin/openings.js` traces openings from facade geometry, drafts editable rows, validates them and compares them with the source.
- `skin/elevation.js` draws that comparison, one elevation per outline edge.
- `outline-openings.js` builds the wall around the approved rows, checks door swings and adds a ramp at each entrance.
- `outline-building.js`, `skin/analyze.js`, `skin/generator.js`, `skin/panel.js`, `skin-buildings.mjs` and `skin-recovery.mjs` connect it.
- `tools/test-kinds/skin-openings.test.js` has seven tests. `tools/kinds/verify-openings.gd` walks through the built kits in Godot.

Workflow: `inspect … --keep-openings`, correct the rows, `overlay PLAN FOLDER`, set `preserveOpenings`, `approved` and `openingOverlay`, then `build`.

### Decisions

- Openings are measured along an outline edge from its first corner, in metres. Heights are from the storey's finished floor.
- The sign-off is a hash of the source, outline and every row, so any edit makes it stale.
- `replaceOpenings` still works as before. A review uses one mode or the other.
- Doorways wider than 1.2 m get two leaves in one mechanism group.
- Generated furniture in a door's way is removed as a set and listed in `skin.json` under `suppressed`. Stairs and structure are never moved; the build is refused.

### Limits

- Openings are rectangles. Arched or shaped openings are measured by their bounds and noted.
- The lintel needs the top at or below 2.4 m, so a full-height passage must be corrected by hand.
- Upper-floor doors are refused because balconies do not exist yet.
- Source storey heights are mapped onto MAZAT's 2.8 m storeys.
- All sources so far are procedural. No artist-made building has been tested.
- An outline traced by hand gets no traced openings. Enter those rows by hand.

## Batch 6: rooms

Every reviewed build now writes `skin-rooms.json` and is refused if any room has no way out.

- `skin/rooms.js` reads rooms, doorways and stairs from the finished pieces, for a body 0.6 m wide and 1.7 m tall. Furniture, open door leaves, porch posts and headroom all count. Each room lists its route from outside as waypoints.
- `roomsAfterLoss` removes pieces, settles the support graph and reports which rooms are cut off.
- `interior-walls.js` builds reviewed interior walls. Each has an `id`, `edge`, `floor`, `offset`, optional `from` and `to`, and a `door` gap, all in `partitions` on the review.
- `skin/analyze.js` counts separate buildings. Two or more are refused unless the review sets `isolated` to true.
- `navigation.js` gained `regions`, and `route` can now search the whole grid when asked. The default limit is unchanged.
- `skin-rooms-fixture.mjs` adds kits to a `skin-fixture.mjs` project. `verify-rooms.gd` walks every published route, destroys the stair and checks that upstairs is cut off. Six kits pass.

### Limits

- Interior walls need a single rectangular plan and are typed into the review as JSON. The browser has no drawing tool for them.
- `skin-rooms.json` describes the undamaged building. No engine updates it live after damage.
- Town lots do not go through this check.

## Batch 7: terrain and streets

The ground used to be level only under a house's traced outline, so porches and ramps hung in the air or sank. The worst porch hung 1.2 m, and ramp ends were up to 1.5 m off the ground.

- Each reviewed lot now carries `pads`: the plan of its real foundation, and of its porch, step and ramp together. `landscape.js` levels the ground there and blends it out over 4 m.
- A pad fades out between 3 m and 1.5 m from any road, water or other house. Those always keep their own ground.
- `skin/ground.js` measures the finished terrain. A lot is refused when its foundation, porch or step hangs more than 0.1 m or sinks more than 0.2 m, its ramp ends more than 0.1 m off the ground, or it moves the ground under a road, light or another house by more than 0.03 m.
- The way in must also be walkable: no steeper than 0.6 (about 31 degrees).
- An export stops if a lot adds a step of more than 0.05 m between tiles.
- `town/lots.json` lists points beside each foundation. `verify_lots.gd` measures the gap there and the step along nearby tile edges on the real colliders. Raising one lot's points by 0.3 m makes it fail.
- `check-block.mjs` has a third block on a slope, where the ground moves by up to 0.67 m.

All 1,058 lots that are not sheds, each tried alone with the four regions used in batch 10: 517 fit, 97 build but are refused, 444 cannot be built. Batch 10 had 528 that fit; the rules are now stricter.

### Limits

- Where a footpath, road or neighbour at another height is too close, the pad cannot level the ground and the lot is refused.
- Foundations keep their height. There are no stepped or tall foundations, retaining walls or stairs in place of the ramp.
- Trees keep their place. One that ends up more than 0.3 m off the ground is listed as a note.
- Houses nobody assigned keep their old ground, including porches that hang.
- All 858 tiles were scanned for steps. Three corners in the map already have one: 0.29 m at 1536,768, 0.22 m at 321,640 and 0.05 m at 1152,945. They are left alone because fixing them changes unassigned tiles.
- A review rebuilds up to nine tiles for each lot, about 1.5 s.

## Batch 8: architectural detail

In progress. The engine work is done for all 37 styles. The look is only being matched to the owner's reference pictures for three of them: colonial, craftsman and medieval_european. **The owner has not approved the look.**

`options.details` / `review.details` (`{edits:[]}`) turns it on. Without it kits do not change; the 25-tile town export is still byte-identical.

- **Detail.** `details.js` plans ornament around a finished shell in up to three sections of its own, so it can never cost a wall or stair. `skin/detail-profiles.js` lists what defines each region and what is optional. What does not fit is reported by name; losing a defining feature is refused. `detail-edits.js` keeps per-piece edits apart from generated defaults.
- **Painted surfaces.** `surfaces/library.js` paints 26 seamless pictures (slate, tile, clapboard, brick, plaster and so on) with relief. A row's `finish` names one; GLB materials carry it as `extras.surface`. Pictures are not in the kits. Make them with `tools/kinds/paint-surfaces.mjs OUT` and put them in `addons/mazat_structures/surfaces/` of the Godot project. `structure_surfaces.gd` and `mazat_surface.gdshader` apply them to whole, distant and broken pieces. Without them a kit keeps plain colours.
- **Fittings.** `surfaces/fittings.js` and `detail-fittings.js` add panelled and plank doors, sashes, shutters, lamps, door cases, arches, framing, porch joinery and curtains, each a set of sealed solids.
- **Planned fronts.** Three styles have a `layout` for doors and windows, used on two-floor buildings with four walls 6 to 10 m long and no reviewed openings.
- **Yards.** `surfaces/garden.js` makes planting and paving as a separate model for scenes and pictures. It is not part of a kit and nothing in the app uses it yet.

Checked: `skin-details.test.js`, `skin-surfaces.test.js`, and `verify-details.gd` in Godot on all 37 styles (stands undamaged, door opens, upper floor reachable, ornament falls with the wall that carries it, damage survives a reload).

### Limits

- The other 34 styles have surfaces and ornament but no planned front, colours or comparison with a picture.
- Against the reference pictures: the foundation is lower (0.3 m is fixed), leaves and flowers are simpler, there is no carved corbel relief, exposed laths or splintered timber at a break, and interiors keep their plain furniture and colours. There is no street scene.
- The site's own viewer does not show the pictures, and the panel has no control for detail.
- No true courtyards, raised floors or rounded walls. Upper balconies have windows, not doors. The saltbox shell without details is still wrong.

## Batch 9: interiors and services

A review can give every room a use in `rooms`. The build then furnishes it, wires and plumbs it, and writes `skin-services.json`. Without `rooms`, builds are unchanged.

- Each row is `{id, use, floor, at:[x,z]}`, with `at` any point of the room in outline coordinates. `fixtures` can replace the use's own list. Every room needs a row. Uses: living, kitchen, open_plan, dining, bedroom, bathroom, study, laundry, storage, hall.
- Draft the rows with `skin-buildings.mjs rooms PLAN NEWPLAN` or **Draft room uses** in the browser, then correct and approve them.
- `interior-fixtures.js` is the furniture catalogue, `interior-space.js` measures free floor and door swings, `interior-rooms.js` places fixtures and `interior-services.js` routes wires and pipes.
- Each floor is its own live section (`interior_0`, …) linked to the shell, so the shell keeps its 96 modules.
- One service bay stands at the same place on every floor. Runs follow the walls and stop at each side of an interior wall. Each connection has a stable ID such as `power:kitchen_fridge` and lists its pieces in order.
- An interior wall's `door` can have a leaf: `hinge` is `from` or `to`, `swing` is `toward` or `away`.
- Refused: a room without a use, a required fixture that does not fit or cannot be reached, a seat without standing room, door swings that meet each other or anything else, and any interior piece that cuts into a wall or another fixture.
- Optional furniture that does not fit is listed in `skin.json` under `suppressed`.
- `skin-services.test.js` builds all 37 profiles with and without interior walls and runs power loss, a cut wire, repair and reload in the browser runtime. `verify-services.gd` repeats that in Godot and stands at every fixture and seat.

### Limits

- Needs a single rectangular plan, and at least 1 m of wall without a window on every floor for the service bay.
- A cut wire trips its whole floor and the floors above. There is no separate circuit per appliance.
- Vertical feeds stop at each floor slab, as in the stock service closets. Waste pipes are not modelled.
- Appliances react to power and water but have no animation or use action.
- Town lots refuse `rooms`.

## Batch 10: town assembly

Reviewed lots are checked where they stand before an export writes anything.

- A lot can name its `front`, an edge of its outline. `skin-lots.mjs` drafts the edge that looks at the nearest street. Without `front`, a lot builds as before.
- A house of two or more floors can now have its front on a short wall. The plan is turned instead of refused.
- `skin-lots.mjs check PLACE LOTS.json` reviews a list. `--near x,z,radius` drafts part of a town.
- `skin/block.js` refuses a lot that gains an overlap with a house, road, tree or water, makes an existing overlap more than 0.1 m deeper, or has no clear way on foot to the street. Clashes already in the map data are notes. A ramp may end on a footpath.
- It also refuses a list that changes or drops anything else on those tiles.
- An export with reviewed lots adds `town/lots.json`: tile, region, street, setback and a walked way in for each lot.
- `check-block.mjs OUT` restyles and exports real blocks, 14 lots on 8 tiles, including three two-storey homes. `verify_lots.gd` walks from the street through each door, runs a townsperson, damages one lot, checks that every other loaded piece is sound, then unloads, returns and restores a save.
- `town-data.mjs PLACE` checks a dataset: attribution, rights text, projection against its bounds, elevation and water cover, usual house size, names, and that seeds repeat and never move the map.

All 1,058 lots of Niagara-on-the-Lake that are not sheds, each tried alone at seed 1 with colonial, craftsman, english_cottage or alpine:

| Result | Lots |
|---|---|
| Fits | 528 |
| Builds but clashes with the street | 86 |
| Cannot be built, mostly upper floors on a plan that is not one rectangle | 444 |

Of the 614 that build, 608 face their street. Before this batch 538 took the colonial profile and 117 of those faced it.

### Limits

- Upper floors still need one rectangular plan of at least 6 x 6.5 m. This is what stops most refused lots.
- The way in is a straight walk with one turn, up to 45 m. A lot that needs a longer way round is refused.
- Where a street has no sidewalk, the way in starts at its verge. Townspeople only use mapped walks, so none pass those doors.
- The plan's walkthrough for lot `1058.050,839.250` expects 81 pieces. Its draft now has a street front, which gives 86. A list without `front` still gives 81, and the test for it is unchanged.
- No other real place was added. That needs a download and a rights review.
- `verify-rooms.gd` and `verify-openings.gd` wait in real time and fail under `--fixed-fps`.

## Source corpus

`tools/kinds/skin-corpus.mjs` makes the 12 sources named in section 4 of the plan. `tools/test-kinds/skin-corpus.test.js` checks each expected result, unchanged inputs, cache replay, and an interrupted batch against a clean rebuild.

| Expected | Sources |
|---|---|
| Accept as traced | Mirrored, separate stoop, rotated, mixed materials, instanced detail, external buffer and image, raised off-origin floor |
| Correct, then build | Open shell, L-shape, entrances on two walls |
| Refuse | Detached annex, courtyard |

The test does not record door and stair clearance or facade error for each source, which section 4 also asks for.

## Problems found

- **Fixed: stock buildings collapsed on their own.** This predates the patch and affected Godot and the browser alike. Kits rest at up to 61 % of capacity, and the runtime shares load by stiffness, which puts some stock steel at 76 % and some concrete at 95 %. Permanent bending began at 55 % and 86 %.
  - `yield_point` in `deformation_model.gd` and `yieldPoint` in `deformation-model.js` now keep the limit above a member's own undamaged load by a quarter of its spare capacity. The material limit still applies when it is higher. Kits, capacities and support profiles are unchanged.
  - Saves carry `restingYield: 1`. A save without it loses the bending on members at full health that were never heated. A save made after pieces had already lost health still falls (seen in a stock house saved after 30 s).
  - `resting-load.test.js` runs every stock building type for ten simulated minutes. `verify_resting.gd` does the same for 500 updates in Godot, then overloads one steel member and requires it to bend. The old runtime fails it within a second.
- **Fixed: a slightly bent piece could refuse to break in Godot.** Rounding opened its mesh, the cutter refused it, and everything else waiting to fall in that section waited with it. In 8 detailed styles 110 of about 1,650 pieces, plain walls and glass among them, could be refused. `deformation_geometry.gd` now joins such points, only when the mesh would otherwise be refused, so other pieces break as they did in earlier saves.
- Undamaged sections of buildings with more than four sections get no stress updates in Godot until they are hit, because the scheduler wakes each for one frame and puts it back to sleep before it runs. Left as it is: linked supports are still checked, and a hit wakes the section.
- Fixed: in 8 of the 37 profiles (craftsman, adirondack, canadian_mountain, alpine, chinese_courtyard, balinese, pnw_coastal and bavarian) a porch post stood in front of the entrance. The craftsman control kit therefore has one piece fewer than the plan's 91.
- Fixed: without a stoop, intake suggested the longest wall as the front even when the only door was on another wall. A single wall with doors is now suggested, and doors on several walls add a note.
- **Existing generated doors open outward.** `outline-building.js` says they open inward, but the hinge sign is reversed. This predates the patch. Reviewed doors swing inward; the old path is unchanged because fixing it changes kit revisions and existing saves.
- `check-town.mjs` could not start a shell-script `godot` on Windows. It now says to set `GODOT`, and it runs three seeds at a time.

## Remaining

Every batch in section 6 of the plan still has open production work. Batch 3 lacks artist-made sources and vertex editing on the overlay.

## Next task

Get the owner's verdict on the three reference houses, then give the other 34 styles the same treatment. After that continue with the remaining batches in section 6, and run artist-made buildings through the corpus gate as soon as some are supplied.
