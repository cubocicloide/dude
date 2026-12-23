import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const [projectDirectory, packDirectory] = process.argv.slice(2)
if (!projectDirectory || !packDirectory) {
  throw new Error('usage: node scripts/prepare-react-native-smoke.mjs <project-dir> <pack-dir>')
}

const archives = await readdir(packDirectory)
const dude = archives.find((file) => /^cubocicloide-dude-.*\.tgz$/.test(file))
const stack = archives.find((file) =>
  /^cubocicloide-stack-react-native-firebase-.*\.tgz$/.test(file),
)
if (!dude || !stack) throw new Error('expected packed dude and react-native-firebase archives')

const packageFile = resolve(projectDirectory, 'package.json')
const workspaceFile = resolve(projectDirectory, 'pnpm-workspace.yaml')
const pkg = JSON.parse(await readFile(packageFile, 'utf8'))
const fileSpec = (file) => `file:${join(resolve(packDirectory), file).replaceAll('\\', '/')}`
const yamlString = (value) => `'${value.replaceAll("'", "''")}'`

pkg.devDependencies['@cubocicloide/dude'] = fileSpec(dude)
pkg.devDependencies['@cubocicloide/stack-react-native-firebase'] = fileSpec(stack)

await writeFile(packageFile, `${JSON.stringify(pkg, null, 2)}\n`)

// The template may already declare `overrides:` (react-native-firebase pins
// advisories there): add the entry to that block, since a second key with the
// same name is a YAML error pnpm refuses.
const workspace = await readFile(workspaceFile, 'utf8')
const entry = `  '@cubocicloide/dude': ${yamlString(fileSpec(dude))}\n`
const block = /^overrides:[ \t]*\n/m
await writeFile(
  workspaceFile,
  block.test(workspace)
    ? workspace.replace(block, (line) => `${line}${entry}`)
    : `${workspace.trimEnd()}\n\noverrides:\n${entry}`,
)
