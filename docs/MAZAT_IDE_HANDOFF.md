# MAZAT IDE Handoff

You are continuing an existing development effort for MAZAT that has already undergone extensive repository auditing, implementation planning, prototyping, debugging and testing through ChatGPT.

## Repository

| Reference | Value |
|---|---|
| Repository | [DocDamage/mazat](https://github.com/DocDamage/mazat) |
| Branch | [feature/lighting-vfx-motion](https://github.com/DocDamage/mazat/tree/feature/lighting-vfx-motion) |
| Audited commit | [`9cf2166fbfb29f48afa7d03d2e35453977d9cdb1`](https://github.com/DocDamage/mazat/commit/9cf2166fbfb29f48afa7d03d2e35453977d9cdb1) |
| Recommended location for this handoff | `docs/MAZAT_IDE_HANDOFF.md` |
| Persistent progress tracker | `docs/level skinning/MAZAT_IMPLEMENTATION_PROGRESS.md` |

## Current implementation

Use the [integrated 2.2 implementation plan](level%20skinning/MAZAT_Level_Skinning_v2.md), [progress log](level%20skinning/MAZAT_IMPLEMENTATION_PROGRESS.md) and [render review](level%20skinning/render-review/README.md). The code is already in this branch. Skip the historical patch and standalone installer.

1. Inspect the assembled Queen Street junction on tile `16,12`. The approach exists and passes its walking tests, but the adjoining pavement overlaps and the painted lines break. Inspect `src/kinds/structure/production/architecture/town-repairs.js`, `src/kinds/structure/production/architecture/roads.js` and `src/kinds/structure/production/architecture/town.js` together.
2. Keep all six repaired features and the four earlier bends. Run `node --test tools/test-kinds/building-identity.test.js tools/test-kinds/district.test.js tools/test-kinds/finish.test.js`. Section 1 of the plan includes the export, Godot, walking and Blender checks.
3. Compare all 18 catalog types and the four high-rises at normal playing distance. The three painted houses are separate controls. Preserve reviewed openings, block approval, terrain, interiors, services, structural loads and fracture behavior.
4. Start with a fresh save. There are no existing player saves requiring conversion. Exercise a door, damage and service state across an unload and reload.
5. Capture the same views after changing geometry, surfaces, lighting or planting. Update the progress log with observations and test evidence.

## Original reference documents

- [docs/MAZAT_Full_Repository_Audit.md](https://github.com/DocDamage/mazat/blob/9cf2166fbfb29f48afa7d03d2e35453977d9cdb1/docs/MAZAT_Full_Repository_Audit.md)
- [docs/level skinning/level skinning plan.txt](https://github.com/DocDamage/mazat/blob/9cf2166fbfb29f48afa7d03d2e35453977d9cdb1/docs/level%20skinning/level%20skinning%20plan.txt)

## Your objective

Continue development from where ChatGPT left off and fully implement the corrected MAZAT Level Skinning and Regional Architecture system, including **all 25 original implementation batches**, their corrections, remaining production requirements and acceptance criteria.

The ultimate goal is a professional-quality, production-ready architectural transformation and environment creation system capable of converting existing buildings and entire environments into detailed, regionally accurate, stylized anime environments while preserving source assets, structural integrity, gameplay functionality, destructibility, performance and engine compatibility.

## Initial instructions

1. Read the repository's `AGENTS.md` and applicable development instructions.
2. Read the complete revised implementation document, original audit and original level skinning plan.
3. Inspect the actual repository and current branch before making changes. Identify everything already implemented, partially implemented, missing, duplicated or incompatible.
4. Compare the current repository against the audited commit. Preserve all subsequent development and existing user changes.
5. Review the integrated code against the current source and regression tests. Keep unrelated work intact.
6. Establish a fresh test baseline and compare the results after editing.
7. Create and maintain a persistent implementation progress document at `docs/level skinning/MAZAT_IMPLEMENTATION_PROGRESS.md`. If it already exists, read it and continue from the last verified state.

Record completed work, remaining requirements, modified files, architectural decisions, test results, discovered problems and the next implementation step.

## Historical prototype results

ChatGPT tested the revised prototype in an isolated working copy and reported the following results.

- 515 passing repository tests.
- Successful production build.
- 39 new or modified files.
- 37 architectural profiles.
- 273 generated GLB files passing validation.
- Successful 858-tile town export.
- 31 passing Godot runtime checks.
- Successful testing across five NPC regression seeds on a smaller town area.
- Successful processing of 200 synthetic building conversion jobs.
- Successful interrupted batch recovery.
- Working Blender collection export and interaction authoring.

Use the progress log for the integrated branch results. Repeat affected checks on the current checkout.

The batch tests used translated copies of one procedural house. The full-town Godot scenario sampled loaded locations. Test representative artist-made buildings and additional routes before approving bulk conversion or release.

## Development requirements

- Implement all remaining production requirements from the revised roadmap.
- Preserve the complete original vision and feature scope.
- Use real, functional, production-quality code.
- No placeholders, empty implementations, simulated functionality, fake test results or unfinished stubs.
- Never mark a feature complete simply because its interface exists.
- Reuse and extend existing MAZAT systems wherever appropriate.
- Avoid duplicate frameworks, generators, physics systems and rendering pipelines.
- Maintain modular architecture, preferably keeping individual source files around 300–500 lines where practical.
- Identify and install required dependencies before implementing dependent features.
- Prefer free, open-source dependencies with compatible licensing.
- Preserve backward compatibility with existing projects and exports.
- Preserve all existing avatar, creature, animation, VRM, physics and destruction functionality.
- Never overwrite original source models or artist-authored assets.
- Keep generated output separate from original assets.
- Preserve the verified public library and its integrity checks.
- Never remove validation or weaken tests simply to obtain a passing result.

## Critical production requirements

Fully develop and validate every area below.

- Existing building mesh analysis and semantic segmentation.
- Accurate facade, foundation, roof, floor, door and window recognition.
- Source geometry and architectural feature preservation.
- All regional architectural styles with genuinely distinctive geometry.
- Professional anime-inspired architectural art direction.
- Detailed regional materials, textures, trim and structural ornamentation.
- Functional, accessible, furnished interiors.
- Working doors, windows, stairs, elevators and utilities.
- Collision detection and character-scale navigation.
- Structural support, damage, destruction and collapse.
- Persistent structural identities and safe save-game compatibility.
- Non-destructive Blender integration and editing.
- Browser-based architectural editing and previews.
- Recoverable, deterministic batch processing.
- Large-scale environment and town generation.
- Terrain adaptation, roads, vegetation and environmental integration.
- Portable gameplay interactions and state machines.
- Godot, Unity and Unreal Engine integration.
- LOD generation, streaming, instancing and memory optimization.
- Automated regression testing and release packaging.

## Visual quality

The current three-profile prototype establishes technical feasibility. Continue refining the actual architectural quality substantially.

Regional differences must be recognizable through geometry, silhouette, construction methods, roofing, proportions, windows, materials and ornamentation, even without color.

Avoid generic box-shaped buildings with palette swaps.

Use professional stylized anime RPG environments as the quality benchmark. Preserve architectural authenticity while maintaining a cohesive visual identity.

## Performance

Target smooth **60 FPS** gameplay wherever supported by the hardware.

Use appropriate multithreading, worker processes, GPU acceleration, instancing, batching, spatial partitioning, streaming, adaptive LODs, physics budgets and memory management.

### Primary desktop target

- Intel Core i5-14600K
- 48 GB RAM
- NVIDIA RTX 3060 12 GB
- Windows 11 Pro

### Secondary laptop target

- Intel Core i7-1185G7
- 16 GB RAM
- Intel Iris Xe

Measure actual performance. Never claim performance targets have been achieved without rendered runtime benchmarks.

## Testing requirements

Test each implementation stage before proceeding to dependent stages.

Run the existing repository tests, production builds, new regression tests, GLB validation, Blender tests and native engine verification wherever applicable.

Test representative real-world building assets before approving large-scale conversion.

Verify save/load behavior, structural damage, geometry integrity, interaction state, collision accuracy, memory usage and performance.

Treat every discovered regression as an issue requiring investigation and correction.

## Autonomous workflow

Continue working through the implementation roadmap systematically and autonomously.

- Do not stop after producing another plan.
- Continue from the integrated implementation and keep the tests passing.
- Do not stop after completing the prototype.
- Do not repeatedly ask for permission to proceed with ordinary implementation decisions.

Make reasonable engineering decisions independently and document them.

If a task encounters a blocker, investigate it, attempt appropriate solutions and continue independent work wherever possible.

Only request clarification when a genuine decision, missing essential asset, unavailable credential or destructive operation requires my involvement.

**Do not push, merge, publish or delete existing work without my authorization.**

## Context management

Before reaching your context limit, update the persistent progress document with all of the following.

- Current implementation stage.
- Completed features.
- Exact files created or modified.
- Tests executed and results.
- Outstanding bugs.
- Remaining implementation requirements.
- Important architectural decisions.
- Exact next development task.

When starting a new session, read this progress document and continue from the last verified state without restarting the project or repeating completed work unnecessarily.

## Final expectation

Continue until every requirement in the corrected implementation roadmap has been implemented, tested, optimized and documented, or an explicitly identified external dependency prevents completion.

Be honest about incomplete functionality and unverified capabilities.

**Begin now** by inspecting the current repository, reading all supplied documentation, comparing the supplied implementation against the existing codebase, establishing the progress tracker and proceeding with implementation.
