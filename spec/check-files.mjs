// Node 22 or later. Check every .blastospec and .json file in a folder with the
// Node checkers. Files are data. Nothing here runs an app or needs a build.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const folder = process.argv[2] ?? here;

function run(script, ...args) {
  const result = spawnSync(process.execPath, [join(here, script), ...args], { encoding: "utf8" });
  return { status: result.status, reply: (result.stdout || result.stderr || String(result.error)).trim() };
}

// A file that cannot be read counts as a spec, so its checker explains why.
function load(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8")) ?? {};
  } catch {
    return {};
  }
}

const files = readdirSync(folder, { recursive: true })
  .filter(name => /\.(blastospec|json)$/.test(name)).sort()
  .map(name => ({ name, path: join(folder, name), data: load(join(folder, name)) }));
// Saved reports and proposals are not specs. Some reports end in .blastospec,
// so look at the contents. tests/spec_cli.rs sorts the files the same way.
const isExtra = ({ data }) => !data.examples && Boolean(data.results || data.scenario);
const specs = files.filter(file => !isExtra(file));
const problems = [];

for (const { name, path, data } of specs) {
  const { status, reply } = data.version === 5 ? run("contracts.mjs", "check", path) : run("check.mjs", path);
  if (status !== 0) problems.push(name + ": " + reply);
}
// A report or proposal must fit at least one spec for the same operation.
for (const { name, path, data } of files.filter(isExtra)) {
  const [mode, expected] = data.scenario ? ["--proposal", 3] : ["--results", 0];
  const target = typeof data.target === "string" ? ["--target", data.target] : [];
  const tries = specs.filter(spec => spec.data.operation === data.operation)
    .map(spec => run("check.mjs", spec.path, mode, path, ...target));
  if (!tries.some(({ status }) => status === expected)) {
    problems.push(name + ": " + (tries.map(({ reply }) => reply).join(" ") || "No spec has this operation."));
  }
}
if (!specs.length) problems.push("No spec files found in " + folder);

for (const problem of problems) console.error(problem);
if (problems.length) process.exitCode = 1;
else console.log(`Checked ${files.length} files: ${specs.length} specs and ${files.length - specs.length} reports or proposals.`);
