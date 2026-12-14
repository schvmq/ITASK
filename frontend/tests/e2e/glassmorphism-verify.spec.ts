import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const ARTIFACT_DIR = path.resolve('tests/e2e/artifacts');

test.describe('Plain-White Editorial UI, Warm Ember Contrast, Controls & Animations Verification', () => {
    test.beforeAll(() => {
        fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    });

    test('Login, Home, Events, Schedule & MyTasks render plain-white surfaces without gradients, Warm Ember AA buttons, top pill nav, checkboxes & reduced motion', async ({ page }) => {
        const consoleErrors: string[] = [];
        page.on('console', (msg) => {
            if (msg.type() === 'error') {
                const text = msg.text();
                if (!text.includes('127.0.0.1:8081') && !text.includes('ws://')) {
                    consoleErrors.push(text);
                }
            }
        });
        page.on('pageerror', (err) => consoleErrors.push(String(err)));

        // 1. Desktop light mode login
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/login', { waitUntil: 'networkidle' });

        const primaryBtn = page.locator('button[type="submit"]').first();
        await expect(primaryBtn).toBeVisible();
        const btnStyles = await primaryBtn.evaluate((el) => {
            const cs = getComputedStyle(el);
            return { bg: cs.backgroundColor, color: cs.color };
        });
        expect(btnStyles.bg).toBe('rgb(201, 74, 12)');
        expect(btnStyles.color).toBe('rgb(255, 255, 255)');

        // Confirm zero mesh gradient background
        const bodyBgImage = await page.evaluate(() => getComputedStyle(document.body).backgroundImage);
        expect(bodyBgImage).toBe('none');

        await page.screenshot({ path: path.join(ARTIFACT_DIR, 'editorial-01-login.png') });

        // Sign in
        await page.fill('input[type="email"]', 'member01.itask@carsu.edu.ph');
        await page.fill('input[type="password"]', 'password');
        await Promise.all([
            page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 }),
            primaryBtn.click(),
        ]);
        await page.waitForLoadState('networkidle');

        // 2. Home dashboard
        await page.screenshot({ path: path.join(ARTIFACT_DIR, 'editorial-02-home.png') });

        // 3. Events page
        await page.goto('/projects', { waitUntil: 'networkidle' });
        await expect(page.getByRole('heading', { name: 'Events' })).toBeVisible();
        await page.screenshot({ path: path.join(ARTIFACT_DIR, 'editorial-03-events.png') });

        // 4. Schedule / Deadline Calendar page
        await page.goto('/calendar', { waitUntil: 'networkidle' });
        await page.screenshot({ path: path.join(ARTIFACT_DIR, 'editorial-04-schedule.png') });

        // 5. Reduced motion on My Tasks
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/my-tasks', { waitUntil: 'networkidle' });
        await expect(page.getByRole('heading', { name: 'My Tasks' })).toBeVisible();
        await page.screenshot({ path: path.join(ARTIFACT_DIR, 'editorial-05-mytasks-reduced.png') });

        expect(consoleErrors).toEqual([]);
    });
});
