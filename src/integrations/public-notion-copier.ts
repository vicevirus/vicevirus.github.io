import { cp, mkdir } from 'node:fs/promises'
import type { AstroIntegration } from 'astro'

export default (): AstroIntegration => {
  let publicDir: URL

  return {
    name: 'public-notion-copier',
    hooks: {
      'astro:config:done': ({ config }) => {
        publicDir = config.publicDir
      },
      'astro:build:done': async ({ dir }) => {
        const outDir = new URL('notion/', dir)
        await mkdir(outDir, { recursive: true })
        await cp(new URL('notion/', publicDir), outDir, {
          recursive: true,
          force: false,
        })
      },
    },
  }
}
