import { defineConfig } from 'vitest/config'

// Unit tests for the pure game logic (app/game/**). No Nuxt environment needed.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 60_000,
  },
})
