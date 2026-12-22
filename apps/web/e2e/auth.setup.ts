import { expect, test as setup } from '@playwright/test';

const SESSION = 'e2e/.auth/utilisateur.json';

setup('connexion via Auth0', async ({ page }) => {
    const email = process.env.E2E_EMAIL;
    const motDePasse = process.env.E2E_MOT_DE_PASSE;
    if (!email || !motDePasse) {
        throw new Error('E2E_EMAIL et E2E_MOT_DE_PASSE sont absents : voir apps/web/.env.e2e.local');
    }

    await page.goto('/');
    await page.getByRole('link', { name: 'Se connecter' }).click();

    // On est maintenant sur la page hébergée par Auth0 (Universal Login)
    await page.getByRole('textbox', { name: /email/i }).fill(email);
    await page.locator('input[type="password"]').fill(motDePasse);
    // exact : ne pas cliquer sur « Continue with Google »
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    // De retour sur DevHub, connectée
    await expect(page.getByRole('link', { name: 'Catalogue' })).toBeVisible();
    await page.context().storageState({ path: SESSION });
});