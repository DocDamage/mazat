import { bald, hairChoice, hairStyle } from "../src/hair.js";
import {
  wardrobeCatalog,
  defaultTints,
  fitFor,
  fits,
  garmentName,
  surfaces,
  finishes,
  dyeOptions,
  cutName,
} from "../src/wardrobe.js";
import {
  readFile,
  mkdir,
  mkdtemp,
  writeFile,
  link,
  rm,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { registerStructureTools } from "./kinds/mcp-structures.mjs";
import { readAvatar, replaceTextures } from "../src/avatar.js";
import { offsetSurface } from "../src/geometry.js";
import { fashionControls } from "../src/fashion/fit.js";
import { fashionStyles, garmentText, matches as textMatches } from "../src/fashion/search.js";

import { availableOptions, createCharacter } from "./create.mjs";
import { generate, maxBatch, measure, patch, toGlb } from "./batch.mjs";
import { sections } from "../src/generation/variant.js";
const root = fileURLToPath(new URL("../", import.meta.url));
const server = new McpServer({ name: "anime-avatar-api", version: "0.1.0" });
registerStructureTools(server, root);
const reply = (value) => ({
  content: [{ type: "text", text: JSON.stringify(value, null, 2) }],
});
const base = z
  .string()
  .describe("Absolute VRM 1.0 input path, or relative to the repository");
const output = z
  .string()
  .regex(/^[a-zA-Z0-9_-]+\.vrm$/)
  .describe("New filename under exports/");
async function save(name, data) {
  const dir = path.join(root, "exports");
  await mkdir(dir, { recursive: true });
  const tmp = await mkdtemp(path.join(dir, ".pending-"));
  const file = path.join(tmp, "model.vrm"),
    destination = path.join(dir, name);
  try {
    await writeFile(file, data);
    await link(file, destination);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
  return reply({ file: destination });
}
server.tool(
  "list_items",
  "Search native Studio items. File and thumbnail paths are relative to public/library.",
  { query: z.string().default("") },
  async ({ query }) => {
    const { items } = JSON.parse(
      await readFile(path.join(root, "public/library/index.json"), "utf8"),
    );
    return reply(
      items
        .filter((x) =>
          (x.label + " " + x.category)
            .toLowerCase()
            .includes(query.toLowerCase()),
        )
        .map(({ id, label, category, file, thumbnail }) => ({ id, label, category, file, thumbnail })),
    );
  },
);
server.tool(
  "search_stock",
  "Search local factory resource labels and return source and PNG layer paths relative to public/library",
  {
    query: z.string(),
    offset: z.number().int().nonnegative().default(0),
  },
  async ({ query, offset }) => {
    const all = JSON.parse(
      await readFile(
        path.join(root, "public/library/stock/index.json"),
        "utf8",
      ),
    );
    const matches = all.filter((x) =>
      (x.label + " " + x.category + " " + x.source)
        .toLowerCase()
        .includes(query.toLowerCase()),
    );
    return reply({
      total: matches.length,
      resources: matches.slice(offset, offset + 25),
    });
  },
);
server.tool(
  "list_pieces",
  "Browse fitted cuts and hair. Use a finish ID in wear, and that finish’s dye keys in tints or textures. Hair IDs go in locks.",
  {
    slot: z.string().default(""),
    body: z.enum(["Female", "Male"]).optional(),
    query: z.string().default(""),
    style: z.string().default("").describe("Optional clothing style group, such as Skirts or Formal"),
    offset: z.number().int().nonnegative().default(0),
  },
  async ({ slot, offset, body, query, style }) => {
    const entries = wardrobeCatalog(
      JSON.parse(
        await readFile(
          path.join(root, "public/library/pieces/index.json"),
          "utf8",
        ),
      ),
    );
    entries.push({ id: bald, slot: "AllHair", label: bald });
    const matches = entries.filter(
      (x) =>
        !x.hidden &&
        (!slot || x.slot.toLowerCase() === slot.toLowerCase()) &&
        fits(x, body) &&
        (!style || fashionStyles(x).some((s) => s.toLowerCase() === style.toLowerCase())) &&
        textMatches(
          (
            (x.parts
              ? garmentText(x, entries) + " " + surfaces(x).map((m) => m.label).join(" ")
              : [x.id, hairStyle(x).label, hairStyle(x).group, x.label].join(" "))
          ).toLowerCase(),
          query,
        ),
    );
    matches.sort((a, b) => hairStyle(a).order - hairStyle(b).order);
    const seen = new Set();
    const found = matches.filter((x) => {
      const id = x.parts ? (x.family ?? x.id) : hairChoice(x).ids[0];
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    return reply({
      slots: [...new Set(entries.map((x) => x.slot))],
      total: found.length,
      items: found.slice(offset, offset + 24).map((x) => ({
        id: x.id,
        label: x.parts ? cutName(x) : hairStyle(x).label,
        slot: x.slot,
        ...(x.parts
          ? {
              fit: fitFor(x),
              styles: fashionStyles(x),
              adjustments: Object.fromEntries(
                Object.entries(fashionControls(x)).map(([key, { min, max }]) => [key, { min, max }]),
              ),
              defaultTints: defaultTints(x),
              materials: surfaces(x),
              dyes: dyeOptions(x),
              finishes: finishes(entries, x, body).map((r) => ({
                id: r.id,
                label: garmentName(r),
                dyes: dyeOptions(r),
                materials: surfaces(r),
              })),
            }
          : {
              group: hairStyle(x).group,
              aliases: hairStyle(x).ids.filter((id) => id !== x.id),
            }),
        field: x.parts ? "wear" : "locks",
        preview: x.id === bald ? null : path.join(root, "public/library/pieces", x.id + ".webp"),
      })),
    });
  },
);
server.tool(
  "inspect_avatar",
  "List editable material indices and the meshes that use them",
  { base },
  async ({ base }) => {
    const { doc } = readAvatar(await readFile(path.resolve(root, base)));
    return reply(
      doc.materials.map((m, index) => ({
        index,
        name: m.name,
        fabric: m.extras?.mazatFabric,
        meshes: doc.meshes
          .filter((mesh) => mesh.primitives.some((p) => p.material === index))
          .map((mesh) => mesh.name),
      })),
    );
  },
);
server.tool(
  "replace_item_texture",
  "Apply a PNG to one exported material",
  { base, material: z.number().int().nonnegative(), png: z.string(), output },
  async (args) => {
    const [model, image] = await Promise.all(
      [args.base, args.png].map((file) => readFile(path.resolve(root, file))),
    );
    return save(
      args.output,
      replaceTextures(model, new Map([[args.material, image]])),
    );
  },
);
server.tool(
  "offset_item_surface",
  "Move vertices on one material along their normals in local mesh units",
  {
    base,
    material: z.number().int().nonnegative(),
    distance: z.number().finite(),
    output,
  },
  async (args) => {
    const bytes = await readFile(path.resolve(root, args.base));
    return save(
      args.output,
      offsetSurface(bytes, args.material, args.distance),
    );
  },
);
server.tool(
  "avatar_options",
  "List body styles, local template IDs, hair, fabrics, colors, brows and shape controls",
  {},
  async () => reply(await availableOptions()),
);
server.tool(
  "create_avatar",
  "Build a local editable character and a verified VRM from a recipe using avatar_options",
  {
    recipe: z.record(z.string(), z.unknown()),
    stem: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,60}$/)
      .default("avatar"),
  },
  async ({ recipe, stem }) => reply(await createCharacter(recipe, stem)),
);
const stem = z.string().regex(/^[a-zA-Z0-9_-]{1,40}$/);
const projectFile = z.string().describe("Path to an .avatar.json project, absolute or relative to the repository");
server.tool(
  "generate_avatars",
  "Make new characters from seeds, or variations of a project. The same inputs always give the same characters. Writes a project and VRM for each under exports/.",
  {
    seed: z.number().int().min(0).max(0xffffffff),
    count: z.number().int().min(1).max(maxBatch).default(1),
    project: projectFile.optional(),
    locked: z.array(z.enum(sections)).optional().describe("Sections a variation keeps unchanged"),
    strength: z.number().min(0).max(1).optional().describe("How far a variation's shape moves"),
    body: z.enum(["Female", "Male"]).optional().describe("New characters only"),
    build: z.enum(["Sculpt", "PS2", "Chibi"]).optional().describe("New characters only"),
    stem: stem.default("character"),
  },
  async (args) => reply(await generate(args)),
);
server.tool(
  "patch_avatar",
  "Change listed settings of a project and save a new project and VRM. The source stays as it is. Set preview to see the changes without writing. Paths look like sculpt.values.legLength, values.cheeks, shading.preset or tints.<key>. null removes an optional setting.",
  {
    project: projectFile,
    operations: z.array(z.object({ path: z.string(), value: z.unknown() })).min(1).max(128),
    preview: z.boolean().default(false),
    stem: stem.default("edited"),
  },
  async (args) => reply(await patch(args)),
);
server.tool(
  "measure_avatar",
  "Count a model's triangles, draw calls, materials, bones and texture memory",
  { base },
  async ({ base }) => reply(await measure(base)),
);
server.tool(
  "export_glb",
  "Write a standard GLB next to a VRM. Toon shading, spring bones and expression presets are left out.",
  { base },
  async ({ base }) => reply(await toGlb(base)),
);
await server.connect(new StdioServerTransport());
