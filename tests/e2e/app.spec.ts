import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const go = (page: Page, hash: string) => page.goto(`./#${hash}`);

async function openMenuIfMobile(page: Page) {
  const menu = page.getByRole('button', { name: 'Menu' });
  if (await menu.isVisible()) await menu.click();
}

test('les 9 rubriques s’ouvrent sans erreur', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await go(page, '/');
  await expect(page.getByRole('heading', { name: /Bonjour/ })).toBeVisible();
  const sections: [string, RegExp][] = [
    ['Mes cours', /Mes cours/],
    ['Entraînement', /Entraînement/],
    ['Anciens examens', /Anciens examens/],
    ['Cas cliniques', /Cas cliniques/],
    ['Examens blancs', /Examens blancs/],
    ['Mes erreurs', /Mes erreurs/],
    ['Mes révisions', /Mes révisions/],
    ['Ma progression', /Ma progression/],
  ];
  for (const [link, heading] of sections) {
    await openMenuIfMobile(page);
    await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: link }).click();
    await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('QCM simple : indice, réponse fausse → correction, carnet d’erreurs, compteur', async ({ page }) => {
  await go(page, '/question/DIGEST-ND-GASTRO-QCM-003'); // Barrett, réponse attendue E
  await page.getByRole('button', { name: /Un indice/ }).click();
  await expect(page.getByText('Indice 1 :')).toBeVisible();
  await page.getByRole('button', { name: /^A\. est une métaplasie/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('❌ Réponse incorrecte')).toBeVisible();
  await expect(page.getByText(/Explication complémentaire — à valider/).first()).toBeVisible();
  await expect(page.getByText(/Compilation DIGEST 2016-2025 p\.46/)).toBeVisible();

  await go(page, '/erreurs');
  await expect(page.getByText(/A propos de l’œsophage de Barrett/)).toBeVisible();
  await go(page, '/');
  await expect(page.getByText(/^1\/\d+$/)).toBeVisible();
});

test('QCM à réponses multiples : bonne combinaison', async ({ page }) => {
  await go(page, '/question/DIGEST-ND-GASTRO-QCMM-001');
  await page.getByRole('button', { name: /^A\. une achalasie/ }).click();
  await page.getByRole('button', { name: /^D\. les varices/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
});

test('question sans réponse dans les archives : non évaluée, jamais comptée fausse', async ({ page }) => {
  await go(page, '/question/DIGEST-2023-01-RADIO-QCM-001');
  await expect(page.getByText('Pas de réponse dans les archives').first()).toBeVisible();
  await page.getByRole('button', { name: /^D\. OED/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText(/Pas de correction de référence/)).toBeVisible();
  await go(page, '/erreurs');
  await expect(page.getByText('Aucune erreur enregistrée pour le moment.')).toBeVisible();
});

test('QROC : rédaction puis auto-évaluation guidée', async ({ page }) => {
  await go(page, '/question/DIGEST-2026-08-GASTRO-QROC-001');
  await page.getByLabel('Votre réponse').fill('Œsophagite à éosinophiles chez un patient atopique');
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('Auto-évaluation.')).toBeVisible();
  await page.getByRole('checkbox').first().check();
  await page.getByRole('button', { name: 'Confirmer mon auto-évaluation' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
  await expect(page.getByText(/auto-évaluation : indicatif/)).toBeVisible();
});

test('cas clinique à étapes : l’étape 2 rappelle le contexte', async ({ page }) => {
  await go(page, '/cas-cliniques');
  // Cas « perforation de l'œsophage » (3 étapes, QCM)
  await page.locator('.card', { hasText: 'emphysème cutané' }).getByRole('button', { name: 'Commencer le cas' }).click();
  await expect(page.getByText(/question 1 \/ 3/)).toBeVisible();
  await page.getByRole('button', { name: /^C\. Perforation de l’oesophage/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
  await page.getByRole('button', { name: /Question suivante/ }).click();
  await expect(page.getByText(/Cas clinique — étape 2\//)).toBeVisible();
});

test('examen blanc : pas de correction avant la fin, puis bilan', async ({ page }) => {
  await go(page, '/examens-blancs');
  await page.getByLabel('Durée').selectOption('0');
  await page.getByRole('button', { name: 'Commencer l’examen blanc' }).click();
  await expect(page.getByText(/réponses enregistrées automatiquement/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Un indice/ })).toHaveCount(0);
  const first = page.locator('.option').first();
  if (await first.isVisible()) await first.click();
  await page.getByRole('button', { name: 'Rendre ma copie maintenant' }).click();
  await page.getByRole('button', { name: 'Oui, rendre ma copie' }).click();
  await expect(page.getByRole('heading', { name: /Bilan — Examen blanc/ })).toBeVisible();
});

test('cours : encadrés de provenance et parcours en 6 étapes', async ({ page }) => {
  await go(page, '/cours/oesophage');
  for (const s of ['1. Apprendre', '2. Vérifier ma compréhension', '3. M’entraîner', '4. Niveau examen', '5. Évaluation finale', '6. Bilan'])
    await expect(page.getByText(s, { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Commencer' }).click();
  await expect(page.getByText(/Archives UCL — ce que les examens interrogent/)).toBeVisible();
  await expect(page.getByText(/Explication complémentaire — à valider/)).toBeVisible();
  await page.getByRole('link', { name: /J’ai lu — leçon suivante/ }).click();
  await go(page, '/cours/oesophage');
  await expect(page.getByText('1/4 lues')).toBeVisible();
});

test('sauvegarde : export puis restauration dans un navigateur vierge', async ({ page, browser }) => {
  await go(page, '/question/DIGEST-ND-GASTRO-QCM-001');
  await page.getByRole('button', { name: /^A\. les varices/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
  await go(page, '/progression');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Télécharger ma sauvegarde/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/^digest-academy-sauvegarde-\d{4}-\d{2}-\d{2}\.json$/);
  const path = await download.path();
  const json = JSON.parse(readFileSync(path, 'utf8'));
  expect(json.data.attempts).toHaveLength(1);

  const fresh = await browser.newContext();
  const p2 = await fresh.newPage();
  await p2.goto(page.url().replace(/#.*/, '#/progression'));
  await p2.getByLabel('Fichier de sauvegarde').setInputFiles(path);
  await p2.getByRole('button', { name: 'Remplacer mes données actuelles' }).click();
  await expect(p2.getByText('Sauvegarde restaurée.')).toBeVisible();
  await p2.goto(page.url().replace(/#.*/, '#/'));
  await expect(p2.getByText(/^1\/\d+$/)).toBeVisible();
  await fresh.close();
});

test('une sauvegarde invalide est refusée avec un message clair', async ({ page }) => {
  await go(page, '/progression');
  await page.getByLabel('Fichier de sauvegarde').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":true}') });
  await expect(page.getByText('Ce fichier n’est pas une sauvegarde DIGEST ACADEMY valide.')).toBeVisible();
});

test('chapitre Estomac : parcours disponible et QCM « 2 faux » corrigé', async ({ page }) => {
  await go(page, '/cours');
  await page.getByRole('link', { name: /Estomac et duodénum/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: /Estomac et duodénum/ })).toBeVisible();
  await go(page, '/question/DIGEST-2025-01-GASTRO-QCMM-002');
  await page.getByRole('button', { name: /^a\. Prédispose/ }).click();
  await page.getByRole('button', { name: /^b\. Est plus fréquent/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
});

test('question contestée sans réponse retenue : non évaluée, explication du désaccord affichée', async ({ page }) => {
  await go(page, '/question/DIGEST-2024-01-CHIR-QCM-002');
  await page.getByRole('button', { name: /^E\. Cancer colique droit/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText(/Pas de correction de référence/)).toBeVisible();
  await expect(page.getByText(/Votes partagés/)).toBeVisible();
});

test('filtre Adulte / Pédiatrie disponible dans l’entraînement', async ({ page }) => {
  await go(page, '/entrainement');
  const select = page.getByLabel('Adulte / Pédiatrie');
  await expect(select).toBeVisible();
  await select.selectOption('adult');
  await expect(page.getByRole('heading', { name: /question\(s\) disponible\(s\)/ })).toBeVisible();
  await select.selectOption('pedia');
  // Les adolescents posés dans un cours adulte apparaissent aussi côté Pédiatrie.
  await expect(page.getByRole('heading', { name: /^2 question/ })).toBeVisible();
  await expect(page.getByText('👶 Adolescent · aussi en Pédiatrie').first()).toBeVisible();
});

test('Intestin grêle : question « combien ? » et question sur image', async ({ page }) => {
  await go(page, '/question/DIGEST-2026-01-GASTRO-COMB-002');
  await page.getByRole('button', { name: '7', exact: true }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
  await go(page, '/question/DIGEST-AP2017-ANAPATH-QCM-001');
  const img = page.getByRole('img', { name: /atrophie totale/ });
  await expect(img).toBeVisible();
  expect(await img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});

test('MICI : cas clinique Crohn sténosant en 4 étapes', async ({ page }) => {
  await go(page, '/cas-cliniques');
  await page.locator('.card', { hasText: '28 ans, tabagique' }).getByRole('button', { name: /le cas/ }).click();
  await expect(page.getByText(/question 1 \/ 4/)).toBeVisible();
  await page.getByRole('button', { name: /^B\. Sténose grêle/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
  await page.getByRole('button', { name: /Question suivante/ }).click();
  await expect(page.getByText(/Cas clinique — étape 2\/4/)).toBeVisible();
});

test('les filtres sont conservés après avoir ouvert une question puis être revenu', async ({ page }) => {
  // Entraînement
  await go(page, '/entrainement');
  await page.getByLabel('Chapitre', { exact: true }).selectOption('estomac');
  await page.getByLabel('Type de question').selectOption('multiple');
  const heading = page.getByRole('heading', { name: /question\(s\) disponible\(s\)/ });
  const before = await heading.textContent();
  await page.locator('.q-item').first().click();
  await expect(page.getByRole('button', { name: 'Valider ma réponse' })).toBeVisible();
  await page.getByRole('button', { name: '← Retour' }).click();
  await expect(page.getByLabel('Chapitre', { exact: true })).toHaveValue('estomac');
  await expect(page.getByLabel('Type de question')).toHaveValue('multiple');
  await expect(heading).toHaveText(before!);

  // Anciens examens → banque complète
  await go(page, '/examens');
  await page.getByRole('tab', { name: /Banque complète/ }).click();
  await page.getByLabel('Chapitre', { exact: true }).selectOption('mici');
  await page.locator('.q-item').first().click();
  await page.getByRole('button', { name: '← Retour' }).click();
  await expect(page.getByRole('tab', { name: /Banque complète/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Chapitre', { exact: true })).toHaveValue('mici');
});

test('Côlon et rectum : critères d’exérèse transanale (Buess) et question contestée', async ({ page }) => {
  await go(page, '/question/DIGEST-ND-CHIR-QCMM-010');
  await page.getByRole('button', { name: /^B\. T Bien différenciée/ }).click();
  await page.getByRole('button', { name: /^D\. Lésion < 3 cm/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
  await go(page, '/question/DIGEST-ND-CHIR-QCM-031');
  await page.getByRole('button', { name: /^C\. Coloproctectomie/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText(/Pas de correction de référence/)).toBeVisible();
  await expect(page.getByText(/erreur de retranscription/).first()).toBeVisible();
});

test('Voies biliaires : migration lithiasique et question radiologique contestée', async ({ page }) => {
  await go(page, '/question/DIGEST-ND-GASTRO-QCM-054');
  await page.getByRole('button', { name: /^E\. Elévation des transaminases/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
  await go(page, '/question/DIGEST-2025-01-RADIO-QCM-003');
  await page.getByRole('button', { name: /^C\. Liquide périvésiculaire/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText(/Pas de correction de référence/)).toBeVisible();
});

test('Pancréas : élastase fécale sous Créon et question contestée', async ({ page }) => {
  await go(page, '/question/DIGEST-ND-GASTRO-QCM-061');
  await page.getByRole('button', { name: /^C\. Le dosage de l'élastase/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
  await go(page, '/question/DIGEST-ND-CHIR-QCM-043');
  await page.getByRole('button', { name: /^b\. Peut être un bon traitement/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText(/Pas de correction de référence/)).toBeVisible();
});

test('Anus et proctologie : chapitre renommé et question sur la fissure anale', async ({ page }) => {
  await go(page, '/question/DIGEST-ND-GASTRO-QCM-066');
  await page.getByRole('button', { name: /^A\. Le traitement consiste en une pommade/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
  await go(page, '/');
  await expect(page.getByText('Anus et proctologie').first()).toBeVisible();
});

test('Foie : saturation de la transferrine et question contestée', async ({ page }) => {
  await go(page, '/question/DIGEST-ND-HEPATO-QCM-006');
  await page.getByRole('button', { name: /^D\. Biologique pour connaître le taux de saturation/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
  await go(page, '/question/DIGEST-ND-HEPATO-QCM-015');
  await page.getByRole('button', { name: /^C\. Hépatite toxique ou médicamenteuse/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText(/Pas de correction de référence/)).toBeVisible();
});

test('Abdomen aigu : plastron appendiculaire et réponses contradictoires', async ({ page }) => {
  await go(page, '/question/DIGEST-2026-01-CHIR-QCM-003');
  await page.getByRole('button', { name: /^B\. Plastron nécessite chirurgie en aigu/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText('✅ Bonne réponse')).toBeVisible();
  await go(page, '/question/DIGEST-ND-CHIR-QCM-059');
  await page.getByRole('button', { name: /^A\. Laparoscopie exploratrice/ }).click();
  await page.getByRole('button', { name: 'Valider ma réponse' }).click();
  await expect(page.getByText(/Pas de correction de référence/)).toBeVisible();
});
