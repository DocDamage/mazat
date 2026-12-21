# V45 — catalog, construction and mechanism integration

This is an incremental delivery, not a final release. Original catalog files
are byte-identical to the pinned upstream commit. No repository push or
upstream license changes were performed. All V1–V44 implementation files and
wall kits remain included. The integrated source is deployment/project.

## New implementation

- Browser architecture/mechanisms.js and Godot architecture_mechanisms.gd:
  hinged doors and shutters, lifting garage door, elevator and platform,
  cycling escalator steps and rotating ventilation louvers. Moving parts keep
  canonical mesh transforms, collision position and shockwave sample positions
  synchronized. A group stops on loss of any member. Motion save/restore,
  toggle and locking use stable piece IDs. Mechanism groups intentionally
  remain near LOD in Godot and out of static GPU batches in the browser.
- architecture/custom-plan.js: arbitrary plan angle wall segments, window
  and door openings, slabs and roof panels. The top-down editor supports
  snapped pointer drawing, room generation, floor duplication, explicit
  earlier-placement supports, undo/redo and prefab JSON. The 24-placement and
  96-module bounds remain enforced. The generated source meshes are closed.
- Purpose-specific fixtures for all 18 building archetypes; furniture pieces
  are support-linked destructible modules, not merely decorations. Styles
  retain original low-poly stylization and material palettes.
- Existing 12,718 upstream catalog files included once; original lock and
  SHA-256 manifest remain authoritative. Setup needs no catalog download.
- Browser collision shapes are reused on motion when geometry is unchanged.
  Navigation invalidation occurs when a moving bounding footprint changes.
  Existing adaptive worker, pooling, LOD, and global physics budget remain.

## Usage

Select Architecture group and component. Choose preview, then Mechanism and
Shift-click a moving member. Lock mechanism toggles locking. Native construction
gallery has equivalent Mechanism and Lock controls. In the architecture plan
choose Draw wall or Draw room and drag on the plan; set wall opening before
drawing. Floor duplicates are translated upward by 3 m; the room generator
creates an opening and an optional flat roof. Set Support placement to an
earlier 1-based index, then add or update the placement. Export assembled kit.

## Acceptance still outstanding

- Stylized geometry is not bespoke hand-sculpted high-detail art. Building
  layouts now have use-specific furnishings, not complete individually
  decorated multi-room interiors. The editor is not CAD/BIM.
- Mechanisms move collision shapes and stop on structural loss, but actor
  riding, safe door obstruction handling, elevator call scheduling and
  machinery interlocks are not complete host-game gameplay simulations.
- Realistic engineering-grade materials and actual GPU 60 FPS under every
  destruction event are not certified. Hardware and end-to-end frame timing
  gates remain mandatory. Unity/Unreal bridges are not native solver parity.
- Arbitrary import is limited to sealed bounded meshes supported by the
  runtime; not every malformed or animated mesh is fracturable.
