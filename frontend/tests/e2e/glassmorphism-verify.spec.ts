import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const ARTIFACT_DIR = path.resolve('tests/e2e/artifacts');

test.describe('Glassmorphism UI, Contrast, Motion & Mobile Blur Verification', () => {
    test.beforeAll(() => {
        fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    });

    test('Login & Events render frosted glass surfaces, AA orange primary button, dark mode, mobile blur reduction, and reduced motion', async ({ page }) => {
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
            return { bg: cs.backgroundColor, color: cs.color, radius: cs.borderRadius };
        });
        expect(btnStyles.bg).toBe('rgb(255, 90, 54)');
        expect(btnStyles.color).toBe('rgb(22, 19, 15)');

        await page.screenshot({ path: path.join(ARTIFACT_DIR, 'glass-01-login-light.png') });

        // Sign in
        await page.fill('input[type="email"]', 'member01.itask@carsu.edu.ph');
        await page.fill('input[type="password"]', 'password');
        await Promise.all([
            page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 }),
            primaryBtn.click(),
        ]);
        await page.waitForLoadState('networkidle');

        // 2. Projects Index (desktop light)
        await page.goto('/projects', { waitUntil: 'networkidle' });
        const glassDesktop = await page.locator('.glass').first().evaluate((el) => {
            const cs = getComputedStyle(el);
            return {
                backdropFilter: cs.backdropFilter,
                borderRadius: cs.borderRadius,
            };
        });
        expect(glassDesktop.backdropFilter).toContain('blur(20px)');
        expect(glassDesktop.borderRadius).toBe('24px');
        await page.screenshot({ path: path.join(ARTIFACT_DIR, 'glass-02-projects-light.png') });

        // 3. Dark mode verification
        await page.evaluate(() => {
            document.documentElement.classList.add('dark');
            document.documentElement.setAttribute('data-theme', 'dark');
        });
        const darkGlassBg = await page.locator('.glass').first().evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(darkGlassBg).toBe('rgba(20, 20, 24, 0.5)');
        await page.screenshot({ path: path.join(ARTIFACT_DIR, 'glass-03-projects-dark.png') });

        // Reset to light and check mobile blur reduction (12px)
        await page.evaluate(() => {
            document.documentElement.classList.remove('dark');
            document.documentElement.setAttribute('data-theme', 'light');
        });
        await page.setViewportSize({ width: 390, height: 844 });
        await page.goto('/projects', { waitUntil: 'networkidle' });
        const glassMobile = await page.locator('.glass').first().evaluate((el) => getComputedStyle(el).backdropFilter);
        expect(glassMobile).toContain('blur(12px)');
        await page.screenshot({ path: path.join(ARTIFACT_DIR, 'glass-04-projects-mobile.png') });

        // 4. Reduced motion emulation
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/my-tasks', { waitUntil: 'networkidle' });
        await expect(page.getByRole('heading', { name: 'My Tasks' })).toBeVisible();
        await page.screenshot({ path: path.join(ARTIFACT_DIR, 'glass-05-mytasks-reduced-motion.png') });

        expect(consoleErrors).toEqual([]);
    });
});
