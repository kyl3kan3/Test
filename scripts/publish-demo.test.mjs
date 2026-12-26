import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { test } from "node:test";
import { publishDemo } from "./publish-demo.mjs";

function fixture(t, fonts = true) {
  const root = mkdtempSync(join(tmpdir(), "dtt-demo-fixture-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, "expo");
  const publicDir = join(root, "public");
  const destination = join(publicDir, "demo");
  const fontPath = (...parts) => join("assets", "__node_modules", "@expo-google-fonts", ...parts);
  mkdirSync(source);
  mkdirSync(destination, { recursive: true });
  writeFileSync(join(source, "index.html"), "new");
  writeFileSync(join(destination, "index.html"), "old");
  for (const [family, weight] of fonts ? [
    ["nunito", "400Regular"], ["nunito", "300Light"],
    ["fraunces", "600SemiBold_Italic"], ["fraunces", "900Black"],
  ] : []) mkdirSync(join(source, fontPath(family, weight)), { recursive: true });
  if (fonts) writeFileSync(join(source, fontPath("nunito", "LICENSE")), "notice");
  return { root, source, destination, fontPath };
}

test("publishes the new demo and trims only unused font directories", t => {
  const f = fixture(t);
  publishDemo(f.source, f.destination);
  assert.equal(readFileSync(join(f.destination, "index.html"), "utf8"), "new");
  assert.equal(readFileSync(join(f.destination, f.fontPath("nunito", "LICENSE")), "utf8"), "notice");
  assert.ok(existsSync(join(f.destination, f.fontPath("nunito", "400Regular"))));
  assert.ok(existsSync(join(f.destination, f.fontPath("fraunces", "600SemiBold_Italic"))));
  assert.ok(!existsSync(join(f.destination, f.fontPath("nunito", "300Light"))));
  assert.ok(!existsSync(join(f.destination, f.fontPath("fraunces", "900Black"))));
  assert.ok(existsSync(join(f.source, f.fontPath("nunito", "300Light"))));
});

test("a failed preparation leaves the previous demo untouched", t => {
  const f = fixture(t, false);
  assert.throws(() => publishDemo(f.source, f.destination), { code: "ENOENT" });
  assert.equal(readFileSync(join(f.destination, "index.html"), "utf8"), "old");
});

test("a failed swap restores the previous demo", t => {
  const f = fixture(t);
  const blocked = new Error("fixture: destination temporarily locked");
  assert.throws(() => publishDemo(f.source, f.destination, (from, to) => {
    if (basename(from) === "new") throw blocked;
    renameSync(from, to);
  }), err => err === blocked);
  assert.equal(readFileSync(join(f.destination, "index.html"), "utf8"), "old");
});

test("retains the backup if the restore also fails", t => {
  const f = fixture(t);
  let backup;
  assert.throws(() => publishDemo(f.source, f.destination, (from, to) => {
    if (basename(to) === "previous") {
      backup = to;
      return renameSync(from, to);
    }
    throw new Error("fixture: destination temporarily locked");
  }), AggregateError);
  assert.equal(readFileSync(join(backup, "index.html"), "utf8"), "old");
});

test("does not follow a symlinked font directory outside staging", t => {
  const f = fixture(t);
  const originalFontDir = join(f.source, f.fontPath("nunito"));
  const linked = join(f.root, "outside-fonts");
  renameSync(originalFontDir, linked);
  symlinkSync(linked, originalFontDir, "junction");
  assert.throws(() => publishDemo(f.source, f.destination), /must not be a symlink/);
  assert.ok(existsSync(join(linked, "300Light")));
  assert.equal(readFileSync(join(f.destination, "index.html"), "utf8"), "old");
});
