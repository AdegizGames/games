import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['apps/serveur/src/**/*.test.ts'],
        coverage: {
            provider: 'v8',
            include: ['apps/serveur/src/**/*.ts'],
            exclude: ['**/*.test.ts', 'apps/serveur/src/main.ts'],
            reporter: ['text'],
            thresholds: {
                statements: 100,
                branches: 100,
                functions: 100,
                lines: 100,
            },
        },
    },
});
