const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')
let base
try { base = new URL(process.env.TARO_APP_API_BASE) } catch { throw new Error('Set TARO_APP_API_BASE to the production HTTPS API URL') }
if (base.protocol !== 'https:' || /^(localhost|127\.|0\.|\[::1\])/.test(base.hostname) || base.username || base.password || base.search || base.hash || base.pathname !== '/') {
  throw new Error('Release requires a public HTTPS API origin without credentials, query or path')
}
const cli = require.resolve('@tarojs/cli/bin/taro')
const result = spawnSync(process.execPath, [cli, 'build', '--type', 'weapp'], {
  stdio: 'inherit',
  env: { ...process.env, TARO_APP_API_BASE: base.origin, NODE_ENV: 'production', TARO_RELEASE_AUDIT: '1' },
})
if (result.status !== 0) process.exit(result.status || 1)
const dist = path.resolve(__dirname, '../dist')
let foundOrigin = false
for (const name of fs.readdirSync(dist, { recursive: true })) {
  if (!name.endsWith('.js')) continue
  const code = fs.readFileSync(path.join(dist, name), 'utf8')
  if (code.includes('TARO_APP_API_BASE') || code.includes('http://127.0.0.1:8111')) {
    throw new Error(`Unresolved or local API address in ${name}`)
  }
  if (code.includes(base.origin)) foundOrigin = true
}
if (!foundOrigin) throw new Error('Configured API origin missing from weapp bundle')
const modules = JSON.parse(fs.readFileSync(path.join(__dirname, '../.release-modules.json'), 'utf8'))
if (modules.some(name => /\/node_modules\/swiper\//.test(name))) {
  throw new Error('Vulnerable Swiper dependency reached the weapp bundle; release blocked')
}
const config = JSON.parse(fs.readFileSync(path.join(__dirname, '../project.config.json'), 'utf8'))
config.miniprogramRoot = './'
config.setting = { ...config.setting, urlCheck: true, minified: true }
fs.writeFileSync(path.join(__dirname, '../dist/project.config.json'), JSON.stringify(config, null, 2))
console.log('Release candidate generated. Import miniprogram/dist and verify real-device networking before uploading.')
