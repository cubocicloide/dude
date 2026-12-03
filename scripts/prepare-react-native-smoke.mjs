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

const workspace = await readFile(workspaceFile, 'utf8')
await writeFile(
  workspaceFile,
  `${workspace.trimEnd()}\n\noverrides:\n  '@cubocicloide/dude': ${yamlString(fileSpec(dude))}\n`,
)
