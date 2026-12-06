import { test, expect, Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve('tests/e2e/artifacts');

function attachErrorCollectors(page: Page) {
    const consoleErrors: string[] = [];
    const failedResponses: string[] = [];

    page.on('console', (msg) => {
        if (msg.type() === 'error') {
            const text = msg.text();
            // Reverb WebSocket server (:8081) runs out-of-band and is not started during HTTP E2E runs.
            if (text.includes('127.0.0.1:8081') || text.includes('ws://') || text.includes('wss://')) {
                return;
            }
            consoleErrors.push(text);
        }
    });
    page.on('pageerror', (err) => {
        consoleErrors.push(String(err));
    });
    page.on('response', (res) => {
        const status = res.status();
        const url = res.url();
        if (status >= 400 && !url.includes('favicon.ico')) {
            failedResponses.push(`${status} ${url}`);
        }
    });

    return { consoleErrors, failedResponses };
}

async function signInAsDemoUser(page: Page) {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.fill('input[type="email"]', 'member01.itask@carsu.edu.ph');
    await page.fill('input[type="password"]', 'password');
    await Promise.all([
        page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 }),
        page.click('button[type="submit"]'),
    ]);
    await page.waitForLoadState('networkidle');
}

test.describe('ITASK Enterprise UI & Smart S.O. Import Suite', () => {
    test.beforeAll(() => {
        fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    });

    test('Architectural split login renders capability cards right, form left, and clean mobile viewport', async ({ page }) => {
        const { consoleErrors, failedResponses } = attachErrorCollectors(page);

        await page.setViewportSize({ width: 1280, height: 800 });
        await page.goto('/login', { waitUntil: 'networkidle' });

        const formBox = await page.locator('form').first().boundingBox();
        const showcaseHeading = page.getByText('Where university events move from order to proof');
        await expect(showcaseHeading).toBeVisible();
        await expect(page.getByText('S.O. Extraction')).toBeVisible();
        await expect(page.getByText('Committee Flow')).toBeVisible();
        await expect(page.getByText('MOV Verification')).toBeVisible();

        const showcaseBox = await showcaseHeading.boundingBox();
        expect(formBox).not.toBeNull();
        expect(showcaseBox).not.toBeNull();
        expect(formBox!.x).toBeLessThan(showcaseBox!.x);

        const bgImage = page.locator('img[src*="hiraya-building"]');
        await expect(bgImage).toBeVisible();
        const naturalWidth = await bgImage.evaluate((img: HTMLImageElement) => img.naturalWidth);
        expect(naturalWidth).toBeGreaterThan(0);

        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-login-desktop.png'), fullPage: false });

        // Mobile viewport overflow guard
        await page.setViewportSize({ width: 360, height: 780 });
        await page.waitForTimeout(150);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(2);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-login-mobile.png'), fullPage: false });

        expect(consoleErrors).toEqual([]);
        expect(failedResponses).toEqual([]);
    });

    test('Dashboards, relocated Smart S.O. Import, role translation review, and labeled messaging flow cleanly', async ({ page }) => {
        const { consoleErrors, failedResponses } = attachErrorCollectors(page);

        await page.setViewportSize({ width: 1440, height: 900 });
        await signInAsDemoUser(page);

        // 1. Home dashboard + Topbar Smart S.O. Import placement + NOT in Profile dropdown
        await page.goto('/dashboard', { waitUntil: 'networkidle' });
        await expect(page.getByTestId('topbar-smart-so-import')).toBeVisible();
        await page.getByTestId('topbar-account-menu').click();
        await expect(page.getByRole('menuitem', { name: /Smart S\.O\. Import/i })).toHaveCount(0);
        await page.keyboard.press('Escape');

        await expect(page.getByRole('link', { name: /Open tasks/i })).toBeVisible();
        await expect(page.getByRole('link', { name: /Active events/i })).toBeVisible();
        await expect(page.getByRole('link', { name: /Awaiting review/i })).toBeVisible();
        await expect(page.locator('[role="progressbar"]').first()).toBeVisible();
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-dashboard-desktop.png'), fullPage: false });

        // 2. My Tasks summary strip + board animated progress bars
        await page.goto('/my-tasks', { waitUntil: 'networkidle' });
        await expect(page.locator('[role="progressbar"]').first()).toBeVisible();
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-mytasks-board.png'), fullPage: false });

        // 3. Events directory with promoted Smart S.O. Import CTA + progress bars
        await page.goto('/projects', { waitUntil: 'networkidle' });
        await expect(page.getByTestId('events-smart-so-import')).toBeVisible();
        await expect(page.locator('[role="progressbar"]').first()).toBeVisible();
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-events-directory.png'), fullPage: false });

        // 4. Smart S.O. Import organized workspace + multi-format role translation upload flow
        await page.getByTestId('events-smart-so-import').click();
        await page.waitForURL('**/projects/smart-import', { timeout: 10000 });
        await expect(page.getByText('Semantic Role Translation')).toBeVisible();
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-smart-so-upload.png'), fullPage: false });

        const sampleCustomSo = [
            'CARAGA STATE UNIVERSITY',
            'Office Order No. 308, s. 2026',
            'SUBJECT: CCIS Institutional Quality Summit',
            'Target Date: December 20, 2026',
            'Project Director: Bryan Jay Oja',
            '',
            'Working Group on Documentation:',
            'TWG Head: ITASK Test Member 01',
            'Secretariat: ITASK Test Member 02',
        ].join('\n');

        await page.locator('input[type="file"]').setInputFiles({
            name: 'office_order_308.txt',
            mimeType: 'text/plain',
            buffer: Buffer.from(sampleCustomSo, 'utf-8'),
        });

        await expect(page.getByText('S.O. No. 308, s. 2026')).toBeVisible({ timeout: 10000 });
        await expect(page.getByText('Event Chairperson').first()).toBeVisible();
        await expect(page.getByText('Committee Chairperson').first()).toBeVisible();
        await expect(page.getByText('Committee Member').first()).toBeVisible();
        await expect(page.locator('[role="progressbar"]').first()).toBeVisible();
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-smart-so-review.png'), fullPage: false });

        // 5. Messaging / Inbox decluttered event labels
        await page.goto('/messages', { waitUntil: 'networkidle' });
        await expect(page.locator('h2', { hasText: 'Event Coordination' })).toHaveCount(0);
        expect(await page.getByText(/Event Chat/i).count()).toBeGreaterThan(0);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-messaging-inbox.png'), fullPage: false });

        expect(consoleErrors).toEqual([]);
        expect(failedResponses).toEqual([]);
    });

    test('Eligibility deliberation appears automatically on Committee task assignment and selects best suitable user', async ({ page }) => {
        const { consoleErrors, failedResponses } = attachErrorCollectors(page);

        await page.setViewportSize({ width: 1440, height: 900 });
        await page.goto('/login', { waitUntil: 'networkidle' });
        await page.fill('input[type="email"]', 'staff.itask@carsu.edu.ph');
        await page.fill('input[type="password"]', 'password');
        await Promise.all([
            page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15000 }),
            page.click('button[type="submit"]'),
        ]);
        await page.waitForLoadState('networkidle');

        await page.goto('/projects/1/committees/1', { waitUntil: 'networkidle' });
        await page.getByRole('button', { name: /Add Task/i }).first().click();

        await expect(page.getByText('Eligibility & Best-Fit Assignee')).toBeVisible();
        await page.fill('#comm-task-title', 'Prepare Accreditation Documentation Report & Minutes');

        // Wait for debounced auto-deliberation & best-fit auto-selection
        await expect(page.getByText('#1 Best Fit')).toBeVisible({ timeout: 10000 });
        await expect(page.getByText('18-Skill Profile').first()).toBeVisible();
        const selectedVal = await page.locator('#comm-task-assignee').inputValue();
        expect(selectedVal).not.toBe('');

        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-committee-eligibility-auto.png'), fullPage: false });

        expect(consoleErrors).toEqual([]);
        expect(failedResponses).toEqual([]);
    });
});
