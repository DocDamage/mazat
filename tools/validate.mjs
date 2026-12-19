// Check exported files against the glTF specification. This covers the glTF
// container, meshes, skins and animations. It does not prove VRM conformance.
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import validator from "gltf-validator";

export async function validateGLB(bytes) {
  const { issues } = await validator.validateBytes(new Uint8Array(bytes), {
    maxIssues: 1000,
  });
  return {
    errors: issues.numErrors,
    warnings: issues.numWarnings,
    messages: issues.messages
      .filter((m) => m.severity <= 1)
      .map(({ code, message, pointer, severity }) => ({ code, message, pointer, severity })),
  };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error("Usage: node tools/validate.mjs model.vrm [more files]");
    process.exitCode = 1;
  }
  for (const file of files) {
    const { errors, warnings, messages } = await validateGLB(await readFile(file));
    console.log(`${file}: ${errors} errors, ${warnings} warnings`);
    for (const m of messages.slice(0, 20)) console.log(`  ${m.code} ${m.pointer} ${m.message}`);
    if (errors) process.exitCode = 1;
  }
}
