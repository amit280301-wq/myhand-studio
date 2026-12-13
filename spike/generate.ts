import { mkdir, writeFile } from "node:fs/promises";
import { SPIKE_FILES, buildSpikeFile } from "./files";

const outDir = new URL("./out/", import.meta.url);
await mkdir(outDir, { recursive: true });
for (const name of Object.keys(SPIKE_FILES)) {
  const bytes = await buildSpikeFile(name);
  await writeFile(new URL(`${name}.pdf`, outDir), bytes);
  console.log(`${name}.pdf  ${(bytes.length / 1024).toFixed(1)} KB`);
}
