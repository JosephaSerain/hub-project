import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

// Node 24 sait charger un fichier .env sans dépendance
if (existsSync('.env.e2e.local')) process.loadEnvFile('.env.e2e.local');

const SESSION = 'e2e/.auth/utilisateur.json';

export default defineConfig({
    testDir: './e2e',
    fullyParallel: false,
    retries: process.env.CI ? 2 : 0,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        baseURL: 'http://localhost:3000',
        locale: 'fr-FR',
        trace: 'retain-on-failure', // en cas d'échec : film, captures, réseau et console, étape par étape
    },
    projects: [
        // 1. Se connecte une seule fois via la vraie page Auth0 et sauvegarde la session
        { name: 'setup', testMatch: /auth\.setup\.ts/ },
        // 2. Les tests démarrent déjà connectés
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'], storageState: SESSION },
            dependencies: ['setup'],
        },
    ],
    // Démarre la console si elle ne tourne pas déjà
    webServer: {
        command: 'pnpm dev',
        url: 'http://localhost:3000',
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
    },
});