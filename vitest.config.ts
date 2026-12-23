import { coverageDefaults } from '@olivierzal/configs/vitest-coverage'
import { type ViteUserConfig, defineConfig } from 'vitest/config'

const config: ViteUserConfig = defineConfig({
  test: {
    coverage: {
      ...coverageDefaults,
      // `.claude/` holds agent sessions' worktrees: whole checkouts.
      exclude: ['.claude/**', '.homeybuild/**'],
      include: ['**/*.mts'],
    },
    include: ['tests/**/*.test.ts'],
  },
})

export default config
