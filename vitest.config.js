import { defineConfig } from 'vitest/config'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const serverDir = join(dirname(fileURLToPath(import.meta.url)), 'server')

export default defineConfig({
  resolve: {
    alias: [
      { find: './db.js', replacement: join(serverDir, 'db.ts') },
      { find: './otp.js', replacement: join(serverDir, 'otp.ts') },
      { find: './email.js', replacement: join(serverDir, 'email.ts') },
      { find: './types.js', replacement: join(serverDir, 'types.ts') },
      { find: './models.js', replacement: join(serverDir, 'models.ts') },
      { find: './seed.js', replacement: join(serverDir, 'seed.ts') },
      { find: './password.js', replacement: join(serverDir, 'password.ts') },
      { find: './auth.js', replacement: join(serverDir, 'auth.ts') },
      { find: './ratelimit.js', replacement: join(serverDir, 'ratelimit.ts') },
      { find: './imageCheck.js', replacement: join(serverDir, 'imageCheck.ts') },
      { find: './adminBootstrap.js', replacement: join(serverDir, 'adminBootstrap.ts') },
    ],
  },
  test: {
    environment: 'node',
  },
})
