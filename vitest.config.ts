import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['apps/serveur/src/**/*.test.ts'],
        coverage: {
            provider: 'v8',
            include: ['apps/serveur/src/**/*.ts'],
            exclude: [
                '**/*.test.ts',
                'apps/serveur/src/essais/**',
                'apps/serveur/src/main.ts',
                'apps/serveur/src/cli.ts',
            ],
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
