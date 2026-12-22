import { build } from "vite";
import { zipSync, strToU8 } from "fflate";
import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
  cpSync,
} from "node:fs";
import { compose } from "../src/compose.js";
import { fromTemplate } from "../src/templates.js";
import { demoCast } from "./demo-cast.js";
import { sample, presets } from "./samples.mjs";
import { solRecipe } from "./guides.js";
import {
  siGithub,
  siBlender,
  siUnity,
  siUnrealengine,
  siGodotengine,
  siThreedotjs,
} from "simple-icons";

const out = "site/generated/";
mkdirSync(out, { recursive: true });
write(out + "fawn.svg", read("src/marks/fawn.svg"));
write(out + "Harvest.webp", read("docs/media/marigold/Harvest.webp"));

write(
  out + "brands.json",
  JSON.stringify({
    GitHub: siGithub.path,
    Blender: siBlender.path,
    Unity: siUnity.path,
    "Unreal Engine": siUnrealengine.path,
    Godot: siGodotengine.path,
    "Three.js": siThreedotjs.path,
  }),
);

// Build one editor for both the desktop archive and the hosted site.
const editor = await build({
  configFile: false,
  base: "./",
  publicDir: false,
  logLevel: "error",
  build: {
    outDir: out + "web/studio",
    emptyOutDir: true,
    copyPublicDir: false,
    rollupOptions: { input: ["index.html", "arena.html"] },
  },
});
const zip = {};
for (const file of editor.output) {
  if (/\.vrm$|mazat.*\.png$|library\/|exports\//i.test(file.fileName))
    throw Error("Unexpected editor asset: " + file.fileName);
  const data = file.type === "chunk" ? file.code : file.source;
  zip["dist/" + file.fileName] =
    typeof data === "string" ? strToU8(data) : data;
}
for (const path of [
  "LICENSE",
  "launch.py",
  "Start Studio.cmd",
  "Start Studio.command",
  "package.json",
  "package-lock.json",
  "tools/create.mjs",
  "tools/mcp.js",
  "tools/batch.mjs",
  "src/kinds/structure/static-container.js",
  "src/kinds/structure/advanced/runtime.js",
  "src/kinds/structure/advanced/support-graph.js",
  "tools/kinds/godot-runtime-files.mjs",
  "src/integration/godot-structures/adaptive_fracture_job.gd",
  "src/integration/godot-structures/adaptive_world.gd",
  "src/integration/godot-structures/advanced_world.gd",
  "src/integration/godot-structures/apply_structure_toon.gd",
  "src/integration/godot-structures/crack_display.gd",
  "src/integration/godot-structures/debris_field.gd",
  "src/integration/godot-structures/debris_lod.gd",
  "src/integration/godot-structures/debris_policy.gd",
  "src/integration/godot-structures/debris_pool.gd",
  "src/integration/godot-structures/deformation_display.gd",
  "src/integration/godot-structures/deformation_geometry.gd",
  "src/integration/godot-structures/deformation_job.gd",
  "src/integration/godot-structures/deformation_model.gd",
  "src/integration/godot-structures/deformation_world.gd",
  "src/integration/godot-structures/deformed_fracture_job.gd",
  "src/integration/godot-structures/destruction_audio_bank.gd",
  "src/integration/godot-structures/destruction_fx.gd",
  "src/integration/godot-structures/destruction_fx_profile.gd",
  "src/integration/godot-structures/effects_world.gd",
  "src/integration/godot-structures/explosion_world.gd",
  "src/integration/godot-structures/fire_visuals.gd",
  "src/integration/godot-structures/fire_world.gd",
  "src/integration/godot-structures/fracture_gpu.gd",
  "src/integration/godot-structures/fracture_gpu_lane.gd",
  "src/integration/godot-structures/fracture_job.gd",
  "src/integration/godot-structures/fx_audio/concrete_0.wav",
  "src/integration/godot-structures/fx_audio/concrete_1.wav",
  "src/integration/godot-structures/fx_audio/concrete_2.wav",
  "src/integration/godot-structures/fx_audio/glass_0.wav",
  "src/integration/godot-structures/fx_audio/glass_1.wav",
  "src/integration/godot-structures/fx_audio/glass_2.wav",
  "src/integration/godot-structures/fx_audio/shockwave_0.wav",
  "src/integration/godot-structures/fx_audio/shockwave_1.wav",
  "src/integration/godot-structures/fx_audio/shockwave_2.wav",
  "src/integration/godot-structures/fx_audio/steel_0.wav",
  "src/integration/godot-structures/fx_audio/steel_1.wav",
  "src/integration/godot-structures/fx_audio/steel_2.wav",
  "src/integration/godot-structures/fx_audio/stone_0.wav",
  "src/integration/godot-structures/fx_audio/stone_1.wav",
  "src/integration/godot-structures/fx_audio/stone_2.wav",
  "src/integration/godot-structures/fx_audio/wood_0.wav",
  "src/integration/godot-structures/fx_audio/wood_1.wav",
  "src/integration/godot-structures/fx_audio/wood_2.wav",
  "src/integration/godot-structures/parallel_cut.gd",
  "src/integration/godot-structures/parallel_fracture.gd",
  "src/integration/godot-structures/production_nav.gd",
  "src/integration/godot-structures/production_services.gd",
  "src/integration/godot-structures/production_terrain.gd",
  "src/integration/godot-structures/production_world.gd",
  "src/integration/godot-structures/runtime_cut.gd",
  "src/integration/godot-structures/runtime_fracture.gd",
  "src/integration/godot-structures/runtime_world.gd",
  "src/integration/godot-structures/secondary_contact_body.gd",
  "src/integration/godot-structures/secondary_director.gd",
  "src/integration/godot-structures/secondary_impact_model.gd",
  "src/integration/godot-structures/secondary_world.gd",
  "src/integration/godot-structures/shockwave_director.gd",
  "src/integration/godot-structures/shockwave_fx.gd",
  "src/integration/godot-structures/shockwave_model.gd",
  "src/integration/godot-structures/shockwave_ring.gdshader",
  "src/integration/godot-structures/stress_cracks.gdshader",
  "src/integration/godot-structures/stress_job.gd",
  "src/integration/godot-structures/stress_model.gd",
  "src/integration/godot-structures/stress_world.gd",
  "src/integration/godot-structures/support_graph.gd",
  "src/integration/godot-structures/thermal_model.gd",
  "src/integration/godot-structures/threaded_world.gd",
  "src/integration/godot-structures/verify_adaptive_debris.gd",
  "src/integration/godot-structures/verify_adaptive_single.gd",
  "src/integration/godot-structures/verify_advanced.gd",
  "src/integration/godot-structures/verify_deformation.gd",
  "src/integration/godot-structures/verify_deformation_budget.gd",
  "src/integration/godot-structures/verify_deformation_feedback.gd",
  "src/integration/godot-structures/verify_deformation_massive.gd",
  "src/integration/godot-structures/verify_destruction_fx.gd",
  "src/integration/godot-structures/verify_effects_massive.gd",
  "src/integration/godot-structures/verify_fire.gd",
  "src/integration/godot-structures/verify_fire_budget.gd",
  "src/integration/godot-structures/verify_fracture_gpu.gd",
  "src/integration/godot-structures/verify_fracture_stress.gd",
  "src/integration/godot-structures/verify_parallel_kernel.gd",
  "src/integration/godot-structures/verify_production.gd",
  "src/integration/godot-structures/verify_runtime_fracture.gd",
  "src/integration/godot-structures/verify_secondary_chain.gd",
  "src/integration/godot-structures/verify_secondary_deform.gd",
  "src/integration/godot-structures/verify_secondary_massive.gd",
  "src/integration/godot-structures/verify_shockwave.gd",
  "src/integration/godot-structures/verify_shockwave_budget.gd",
  "src/integration/godot-structures/verify_stress_massive.gd",
  "src/integration/godot-structures/verify_structural_stress.gd",
  "src/integration/godot-structures/verify_threaded_fracture.gd",
  "src/integration/godot-structures/production_save_vault.gd",
  "src/integration/godot-structures/verify_save_vault.gd",
  "docs/asset-kinds/RAPIER-LICENSE.txt",
  "docs/asset-kinds/THIRD-PARTY-V32.md",
  "src/integration/godot-structures/production_actor.gd",
  "src/integration/godot-structures/production_gameplay.gd",
  "src/integration/godot-structures/verify_gameplay.gd",
  "src/integration/godot-structures/wall_lod_controller.gd",
  "src/integration/godot-structures/structure_surfaces.gd",
  "src/integration/godot-structures/mazat_surface.gdshader",
  "src/integration/godot-structures/verify_walls.gd",
  "src/integration/godot-structures/prepare_wall_imports.gd",
  "src/kinds/structure/production/wall-catalog.js",
  "src/kinds/structure/production/wall-mesh.js",
  "src/kinds/structure/production/wall-kit.js",
  "src/kinds/structure/production/materials.js",
  "src/kinds/structure/advanced/architecture-mesh.js",
  "src/kinds/structure/advanced/architecture-pieces.js",
  "tools/kinds/production/build-walls.mjs",
  "src/integration/godot-structures/regional_building.gd",
  "src/integration/godot-structures/district.gd",
  "src/integration/godot-structures/district.gdshader",
  "src/integration/godot-structures/painted_finish.gd",
  "src/integration/godot-structures/painted_finish.gdshader",
  "src/integration/godot-structures/verify_regional.gd",
  "src/integration/godot-structures/verify_resting.gd",
  "src/integration/godot-structures/architecture_mechanisms.gd",
  "src/integration/godot-structures/utility_network.gd",
  "src/integration/godot-structures/utility_visuals.gd",
  "src/kinds/index.js",
  "src/kinds/creature.js",
  "src/kinds/structure/schema.js",
  "src/kinds/structure/hash.js",
  "src/kinds/structure/glb.js",
  "src/kinds/structure/production/architecture/surfaces/library.js",
  "src/kinds/structure/production/architecture/surfaces/noise.js",
  "src/kinds/structure/build.js",
  "src/kinds/structure/starter.js",
  "src/kinds/structure/physics-world.js",
  "src/creatures/physics-workers/world-registry.js",
  "tools/kinds/build-starter.mjs",
  "tools/kinds/export-structure.mjs",
  "tools/kinds/import-piece.mjs",
  "tools/kinds/mcp-structures.mjs",
  "src/integration/godot-structures/town_demo.gd",
  "src/integration/godot-structures/town_folk.gd",
  "src/integration/godot-structures/town_walker.gd",
  "src/integration/godot-structures/town_world.gd",
  "src/integration/godot-structures/verify_town.gd",
  "src/integration/godot-structures/verify_lots.gd",
  "src/integration/godot-structures/structure_world.gd",
  "src/integration/godot-structures/destructible_piece.gd",
  "src/integration/godot-structures/verify_structures.gd",
  "src/integration/godot-structures/mazat_toon.gdshader",
  "examples/anime.json",
  ...[
    "avatar",
    "catalog",
    "cel",
    "chibi",
    "compose",
    "dyes",
    "fit",
    "footwear",
    "geometry",
    "grips",
    "groom",
    "hair",
    "hats",
    "layers",
    "markings",
    "muscles",
    "mobile",
    "ornaments",
    "pieces",
    "rig",
    "physiques",
    "ps2",
    "ps2-occlusion",
    "sculpt",
    "shading",
    "soft-tissue",
    "strands",
    "templates",
    "traits",
    "wardrobe",
    "weapons",
    "wings",
  ].map((x) => "src/" + x + ".js"),
  "src/anatomy/proportions.js",
  "src/exporting/provenance.js",
  "src/exporting/conform.js",
  "src/exporting/profiles.js",
  "src/generation/recipe-patch.js",
  "src/generation/seed.js",
  "src/generation/variant.js",
  "src/materials/layers.js",
  "src/materials/marks.js",
  "src/optimization/metrics.js",
  "src/render/palettes.js",
  "src/schema/numeric.js",
  "src/state/history.js",
  "src/wardrobe.json",
  "src/hairstyles.json",
  "src/lab-wings.json",
  "src/fashion/fit.js",
  "src/fashion/search.js",
  "src/fashion/cuts.json",
  ".agents/skills/create-avatar/SKILL.md",
  ".agents/skills/edit-avatar-item/SKILL.md",
  ".agents/skills/import-mazat/SKILL.md",
  ".agents/skills/create-structure/SKILL.md",
  "docs/compatibility.md",
])
  zip[path] = new Uint8Array(read(path));
const licenses = [
  "three",
  "@pixiv/three-vrm",
  "lucide",
  "fflate",
  "iobuffer",
  "fast-png",
  "meshoptimizer",
  "@fontsource-variable/inter",
  "@fontsource-variable/cormorant-garamond",
  "@fontsource/cinzel",
  "simple-icons",
];
const notices =
  "Mazat code and generated park samples • MIT. Artwork and marks are separate. Third-party notices follow.\n\n" +
  read("public/library/motion/CREDITS.txt", "utf8") +
  "\n\n" +
  licenses
    .map(
      (id) =>
        id +
        "\n" +
        read(
          "node_modules/" +
            id +
            "/LICENSE" +
            (["meshoptimizer", "simple-icons"].includes(id) ? ".md" : ""),
          "utf8",
        ),
    )
    .join("\n\n");
write(out + "notices.txt", notices);
zip["NOTICES.txt"] = strToU8(notices);
zip["examples/sol.json"] = strToU8(JSON.stringify(solRecipe, null, 2));
zip["START HERE.txt"] = strToU8(`Mazat · desktop preview
Extract the entire archive. Install Python 3.10+ if needed.
Windows — double-click Start Studio.cmd or run python launch.py in this folder.
macOS — open Terminal here and run python3 launch.py
Use a browser with WebGL 2. The server listens only on your computer.
Choose New character for Chibi, Anime or PS2, or start with a template.
Choose Open character to load a project, a VRM or a robot from Samples.
Keep public/library with the editor. It contains the complete character and asset catalogs.

For agents, install Node 22.12+ and run npm ci --omit=dev. Run node tools/create.mjs --list.
Try node tools/create.mjs examples/sol.json to export Sol with a teal jacket.
The agent tools use the local files under src, tools and .agents. This archive includes
the built visual editor. The website and editor build sources are separate.
Keep the original model and its rights information. Only edit and redistribute authorized files.`);
for (const preset of presets) {
  const file = preset[0] + ".vrm",
    bytes = await sample(preset);
  write(out + "web/studio/" + file, bytes);
  zip["Samples/" + file] = bytes;
}
// Bake the same characters as the editor. Leave the standalone CLI samples intact.
const library = JSON.parse(read("public/library/index.json", "utf8"));
const load = async file => new Uint8Array(read("public/library/" + file));
mkdirSync(out + "web/demo", { recursive: true });
for (const { id } of demoCast) {
  const bytes = await compose(fromTemplate(id), library, load);
  write(out + "web/demo/" + id + ".vrm", bytes);
}
// Only the browser edition offers the web samples and skips local workspace discovery.
const entry = out + "web/studio/index.html";
write(
  entry,
  read(entry, "utf8").replace(
    "<html ",
    '<html data-samples="' + presets.map(([name]) => name).join(" ") + '" ',
  ),
);
write(out + "studio-base.zip", zipSync(zip, { level: 6 }));
// Keep the separate factory download collection on GitHub, pinned
// to the same revision. Local builds use the full tree.
const sha = process.env.MAZAT_PAGES_SHA;
if (sha) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw Error("Invalid Pages revision");
  write(entry, read(entry, "utf8").replace("<html ",
    '<html data-stock="https://raw.githubusercontent.com/maravillalabs/mazat/' + sha + '/public/library/" '));
}
cpSync("public/library", out + "web/studio/library", {
  recursive: true,
  filter: (path) => !sha || !path.replaceAll("\\", "/").endsWith("/stock/data"),
});
console.log("Prepared the browser editor, library and desktop package inputs.");
