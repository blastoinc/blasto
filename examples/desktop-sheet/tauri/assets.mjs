import { execFileSync } from 'node:child_process'
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Tauri includes the entire frontendDist directory. Reject stray files and
// symlinks, including on subsequent builds, without deleting user files.
function outputDir(dir, allowed) {
  if (!lstatSync(dir, { throwIfNoEntry: false })) mkdirSync(dir)
  if (!lstatSync(dir).isDirectory()) throw new Error('Expected a directory at ' + dir)
  for (const file of readdirSync(dir, { withFileTypes: true })) {
    if (!allowed.includes(file.name) || file.isSymbolicLink()) {
      throw new Error('Unexpected output path ' + join(dir, file.name))
    }
  }
}

const renderer = ['index.html', 'sheet.css', 'sheet.mjs']
const kit = ['blasto.mjs', 'program.wasm']
const icons = ['icon.png', 'icon.ico']
outputDir('dist', [...renderer, 'kit'])
outputDir('dist/kit', kit)
outputDir('src-tauri/icons', icons)

const work = mkdtempSync('.work-assets-')
try {
  execFileSync(process.env.BLASTO || 'blasto', [
    'build', '../order.blasto', '--release', '--emit=browser', '--persistent',
    '--function', 'quote', '-o', join(work, 'kit'),
  ], { stdio: 'inherit' })

  // Reuse the worksheet's inline flower mark for the native window icon.
  const html = readFileSync('../app/index.html', 'utf8')
  const flower = html.match(/<svg [\s\S]*?<\/svg>/)?.[0]
  if (!flower) throw new Error('Worksheet logo is missing')
  const svg = join(work, 'flower.svg')
  writeFileSync(svg, flower.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))
  execFileSync(process.execPath, [
    'node_modules/@tauri-apps/cli/tauri.js', 'icon', svg, '--output', join(work, 'icons'),
  ], { stdio: 'pipe' })

  for (const name of icons) copyFileSync(join(work, 'icons', name), join('src-tauri/icons', name))
  for (const name of renderer) copyFileSync(join('../app', name), join('dist', name))
  for (const name of kit) copyFileSync(join(work, 'kit', name), join('dist/kit', name))
} finally {
  rmSync(work, { recursive: true, force: true })
}
