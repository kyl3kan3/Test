import {
  cpSync, existsSync, lstatSync, mkdtempSync, readdirSync, realpathSync, renameSync, rmSync, statSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const KEEP = {
  nunito: new Set(["400Regular", "600SemiBold", "700Bold"]),
  fraunces: new Set(["500Medium", "600SemiBold", "600SemiBold_Italic"]),
};

export function publishDemo(source, destination, rename = renameSync) {
  const target = resolve(destination);
  const parent = realpathSync(dirname(target));
  const output = join(parent, basename(target));
  const staging = mkdtempSync(join(parent, ".demo-export-"));
  const next = join(staging, "new");
  const previous = join(staging, "previous");
  let preserveBackup = false;

  try {
    // Complete all potentially failing preparation before touching the public output.
    cpSync(source, next, {
      recursive: true,
      filter(path) {
        if (lstatSync(path).isSymbolicLink()) throw new Error("Expo demo input must not be a symlink");
        return true;
      },
    });
    const index = statSync(join(next, "index.html"));
    if (!index.isFile() || index.size === 0) throw new Error("Expo demo index is empty or invalid");

    for (const [family, names] of Object.entries(KEEP)) {
      const dir = join(next, "assets", "__node_modules", "@expo-google-fonts", family);

      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory() && !names.has(entry.name)) {
          rmSync(join(dir, entry.name), { recursive: true });
        }
      }
    }

    if (existsSync(output)) {
      rename(output, previous);
      preserveBackup = true;
    }
    try {
      rename(next, output);
      preserveBackup = false;
    } catch (error) {
      if (preserveBackup) {
        try {
          rename(previous, output);
          preserveBackup = false;
        } catch (rollbackError) {
          throw new AggregateError([error, rollbackError], "Demo swap failed; previous output remains at " + previous);
        }
      }
      throw error;
    }
  } finally {
    if (!preserveBackup) rmSync(staging, { recursive: true, force: true });
  }
}
