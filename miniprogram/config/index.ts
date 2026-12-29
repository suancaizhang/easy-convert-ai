import { defineConfig, type UserConfigExport } from '@tarojs/cli'
import fs from 'node:fs'
import path from 'node:path'

class ReleaseModuleAudit {
  apply(compiler: any) {
    compiler.hooks.done.tap('ReleaseModuleAudit', (stats: any) => {
      const names = new Set<string>()
      const visit = (module: any) => {
        names.add(module.identifier().replace(/\\/g, '/'))
        if (module.modules) for (const child of module.modules) visit(child)
      }
      for (const chunk of stats.compilation.chunks) {
        for (const module of stats.compilation.chunkGraph.getChunkModulesIterable(chunk)) visit(module)
      }
      fs.writeFileSync(path.resolve(__dirname, '../.release-modules.json'), JSON.stringify([...names].sort(), null, 2))
    })
  }
}

export default defineConfig(async (): Promise<UserConfigExport> => {
  const config: UserConfigExport = {
    projectName: 'easy-convert-mini',
    date: '2026-9-14',
    designWidth: 750,
    deviceRatio: {
      640: 2.34 / 2,
      750: 1,
      375: 2,
      828: 1.81 / 2,
    },
    sourceRoot: 'src',
    outputRoot: 'dist',
    plugins: [],
    env: { TARO_APP_API_BASE: JSON.stringify(process.env.TARO_APP_API_BASE || '') },
    copy: {
      patterns: [],
      options: {},
    },
    framework: 'react',
    compiler: {
      type: 'webpack5',
      prebundle: { enable: false },
    },
    cache: { enable: false },
    mini: {
      webpackChain(chain) {
        if (process.env.TARO_RELEASE_AUDIT === '1') chain.plugin('release-module-audit').use(ReleaseModuleAudit)
      },
      postcss: {
        pxtransform: { enable: true, config: {} },
        cssModules: { enable: false },
      },
    },
    h5: {
      publicPath: '/',
      staticDirectory: 'static',
    },
  }
  return config
})
