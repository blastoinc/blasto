import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));

// Check a folder that holds a valid spec, its report and one more file.
function check(t, name, text) {
  const folder = mkdtempSync(join(tmpdir(), "blasto-spec-files-"));
  t.after(() => rmSync(folder, { recursive: true }));
  for (const file of ["room.blastospec", "room-results-v2.json"]) cpSync(join(here, file), join(folder, file));
  if (name) {
    mkdirSync(join(folder, "nested"));
    writeFileSync(join(folder, "nested", name), text);
  }
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(here, "check-files.mjs"), folder], { encoding: "utf8" });
  return { status, output: stdout + stderr };
}
const service = padding => {
  const spec = JSON.parse(readFileSync(join(here, "examples/service-provider.blastospec"), "utf8"));
  return JSON.stringify(spec) + " ".repeat(padding);
};

test("valid specs and reports pass", t => {
  assert.deepEqual(check(t), { status: 0, output: "Checked 2 files: 1 specs and 1 reports or proposals.\n" });
});

test("a service spec may pass 64 KiB but not 256 KiB", t => {
  assert.equal(check(t, "service.blastospec", service(70 * 1024)).status, 0);
  const { status, output } = check(t, "service.blastospec", service(256 * 1024));
  assert.equal(status, 1);
  assert.match(output, /service\.blastospec: .*up to 256 KiB/);
});

test("other specs stop at 64 KiB", t => {
  const { status, output } = check(t, "large.json", readFileSync(join(here, "cart.blastospec"), "utf8") + " ".repeat(64 * 1024));
  assert.equal(status, 1);
  assert.match(output, /large\.json: .*64 KiB/);
});

test("broken files in subfolders are named", t => {
  const { purpose, ...rest } = JSON.parse(service(0));
  for (const text of ["", "{", "null", "{}", JSON.stringify(rest)]) {
    const { status, output } = check(t, "broken.blastospec", text);
    assert.equal(status, 1, text);
    assert.match(output, /broken\.blastospec: /);
  }
});

test("a report must match a spec", t => {
  const report = JSON.parse(readFileSync(join(here, "room-results-v2.json"), "utf8"));
  assert.match(check(t, "lost.json", JSON.stringify({ ...report, operation: "lost" })).output, /lost\.json: No spec/);
  assert.equal(check(t, "old.json", JSON.stringify({ ...report, revision: 99 })).status, 1);
});
