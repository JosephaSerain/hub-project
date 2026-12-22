import { expect, test } from '@playwright/test';

test('connexion → catalogue → création d’un service', async ({ page }) => {
    // Un nom unique par exécution : le test peut être relancé sans conflit (409)
    const nom = `e2e-${Date.now().toString(36)}`;

    await page.goto('/services');
    await expect(page.getByRole('heading', { name: 'Catalogue des services' })).toBeVisible();

    await page.getByRole('link', { name: 'Nouveau service' }).click();
    await page.getByLabel('Nom du service').fill(nom);
    await page.getByLabel('Équipe propriétaire').fill('qualite');
    await page.getByRole('button', { name: 'Créer le service' }).click();

    // La Server Action a créé le service et redirigé vers sa page
    await expect(page).toHaveURL(`/services/${nom}`);
    await expect(page.getByRole('heading', { name: nom })).toBeVisible();

    // On le retrouve par la recherche (le catalogue complet peut dépasser 20 services)
    await page.goto(`/services?q=${nom}`);
    await expect(page.getByRole('link', { name: new RegExp(nom) })).toBeVisible();
});

test('un nom invalide est refusé sans quitter le formulaire', async ({ page }) => {
    await page.goto('/services/nouveau');
    await page.getByLabel('Nom du service').fill('Mon Service');
    await page.getByLabel('Équipe propriétaire').fill('qualite');
    await page.getByRole('button', { name: 'Créer le service' }).click();

    await expect(page.getByText('Entre 2 et 40 caractères')).toBeVisible();
    await expect(page).toHaveURL('/services/nouveau');
    // La valeur saisie est conservée
    await expect(page.getByLabel('Équipe propriétaire')).toHaveValue('qualite');
});

test('un développeur ne voit pas l’administration', async ({ page }) => {
    await page.goto('/services');
    await expect(page.getByRole('link', { name: 'Administration' })).toHaveCount(0);

    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Accès refusé' })).toBeVisible();
});