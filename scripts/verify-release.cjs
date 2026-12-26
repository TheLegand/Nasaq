'use strict'
// Offline verification only. This command never opens or executes the installer.
const fs = require('node:fs/promises')
const path = require('node:path')
const { parseManifest } = require('../desktop/update-format.cjs')
const { checkFile } = require('../desktop/updates.cjs')

async function verifyRelease(directory) {
  const folder = path.resolve(directory)
  const manifest = path.join(folder, 'update.json')
  const info = await fs.lstat(manifest)
  if (!info.isFile() || info.size > 65536) throw Error('Invalid update.json')
  const publicKey = await fs.readFile(path.join(__dirname, '../desktop/update-public.pem'))
  const release = parseManifest(JSON.parse(await fs.readFile(manifest, 'utf8')), publicKey)
  await checkFile(path.join(folder, release.filename), release)
  return release
}

if (require.main === module) {
  verifyRelease(process.argv[2] || 'release-artifacts').then(release => {
    console.log('Verified manifest signature, installer size and SHA-256')
    console.log(release.filename, release.sha256)
  }).catch(error => {
    console.error('Verification failed.', error.message)
    process.exitCode = 1
  })
}

module.exports = { verifyRelease }
