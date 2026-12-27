const fs = require('node:fs/promises')
const path = require('node:path')
const sharp = require('sharp')
const { name, productName: regularName, version, main } = require('../package.json')
const preview = process.argv.includes('--preview')
const productName = preview ? 'Nasaq Preview' : regularName

const root = path.resolve(__dirname, '..')
const release = path.join(root, 'release')
const destination = path.join(release, preview ? 'Nasaq-Preview' : 'Nasaq-' + version)
const runtime = path.dirname(require('electron'))
const appFolder = path.join('resources', 'app')
const manifest = { name, productName, version, main, nasaqDesktopBuild: 1, ...(preview && { nasaqPreview: true }) }

async function notices() {
  const packages = require('../package-lock.json').packages
  const files = []
  for (const [dir, info] of Object.entries(packages)) {
    if (!dir || info.dev) continue
    const folder = path.join(root, dir)
    const names = await fs.readdir(folder)
    const terms = names.filter(f => /^licen[cs]e|^notice/i.test(f))
    files.push(dir.split('node_modules/').pop() + ' ' + info.version)
    for (const f of terms) files.push(await fs.readFile(path.join(folder, f), 'utf8'))
  }
  return files.join('\n\n')
}

async function assemble(folder) {
  const { default: pngToIco } = await import('png-to-ico')
  const { rcedit } = await import('rcedit')
  await fs.cp(runtime, folder, {
    recursive: true,
    filter: source => path.basename(source) !== 'default_app.asar',
  })
  const exe = path.join(folder, 'Nasaq.exe')
  await fs.rename(path.join(folder, 'electron.exe'), exe)
  const app = path.join(folder, appFolder)
  const dist = path.join(app, 'dist')
  await fs.mkdir(path.join(app, 'desktop'), { recursive: true })
  for (const file of ['main.cjs', 'preload.cjs', 'updates.cjs', 'update-format.cjs', 'update-public.pem']) {
    await fs.copyFile(path.join(__dirname, file), path.join(app, 'desktop', file))
  }
  await fs.writeFile(path.join(app, 'package.json'), JSON.stringify(manifest, null, 2))
  await fs.writeFile(path.join(folder, 'Third-party notices.txt'), await notices())
  await fs.copyFile(path.join(root, 'LICENSE'), path.join(folder, 'Nasaq-LICENSE.txt'))
  await fs.copyFile(path.join(root, preview ? 'docs/PREVIEW.ar.md' : 'README.md'), path.join(folder, 'Nasaq-guide.txt'))
  await fs.cp(path.join(root, 'dist'), dist, { recursive: true })
  await fs.access(path.join(dist, 'index.html'))

  const icon = path.join(dist, 'Nasaq.ico')
  const sizes = [16, 24, 32, 48, 64, 128, 256]
  const bitmaps = await Promise.all(sizes.map(size =>
    sharp(path.join(root, 'public', 'brand.svg'), { density: 384 }).resize(size, size).png().toBuffer()
  ))
  await fs.writeFile(icon, await pngToIco(bitmaps))
  await rcedit(exe, {
    icon,
    'file-version': version,
    'product-version': version,
    'version-string': {
      ProductName: productName, FileDescription: productName,
      CompanyName: productName, InternalName: productName, OriginalFilename: 'Nasaq.exe',
    },
  })
}

async function hasOldBuild() {
  const stat = await fs.lstat(destination).catch(error => {
    if (error.code !== 'ENOENT') throw error
  })
  if (!stat) return false
  if (stat.isDirectory() && !stat.isSymbolicLink()) {
    const file = path.join(destination, appFolder, 'package.json')
    const previous = JSON.parse(await fs.readFile(file, 'utf8'))
    if (previous.nasaqDesktopBuild === 1 && previous.name === name && !!previous.nasaqPreview === preview) return true
  }
  throw Error('Refusing to replace an unrecognized build folder.')
}

async function pack() {
  if (process.platform !== 'win32') throw Error('Build this Windows package on Windows.')
  await fs.mkdir(release, { recursive: true })
  if ((await fs.lstat(release)).isSymbolicLink()) throw Error('The release folder must not be a link.')
  if (!(await hasOldBuild())) {
    await assemble(destination)
    console.log('Packaged', path.join(destination, 'Nasaq.exe'))
    return
  }
  const staging = await fs.mkdtemp(path.join(release, '.nasaq-'))
  try {
    await assemble(staging)
    // Windows can lock a whole directory during a scan. Update only verified builds.
    const page = path.join(appFolder, 'dist', 'index.html')
    await fs.cp(staging, destination, {
      recursive: true, filter: src => src !== path.join(staging, page)
    })
    await fs.copyFile(path.join(staging, page), path.join(destination, page))
    const assets = path.join(appFolder, 'dist', 'assets')
    const keep = new Set(await fs.readdir(path.join(staging, assets)))
    for (const file of await fs.readdir(path.join(destination, assets))) {
      if (!keep.has(file) && /^(?:Editor|index|es)-[\w-]{8}\.(?:css|js)$/.test(file)) {
        await fs.unlink(path.join(destination, assets, file))
      }
    }
    console.log('Packaged', path.join(destination, 'Nasaq.exe'))
  } finally {
    await fs.rm(staging, { recursive: true, force: true, maxRetries: 3 })
  }
}

pack().catch(error => {
  console.error(error)
  process.exitCode = 1
})
