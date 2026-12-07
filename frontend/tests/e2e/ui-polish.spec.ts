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
        await expect(page.getByText('Special Order Setup')).toBeVisible();
        await expect(page.getByText('Committee Execution')).toBeVisible();
        await expect(page.getByText('Verified MOV Audit')).toBeVisible();

        const showcaseBox = await showcaseHeading.boundingBox();
        expect(formBox).not.toBeNull();
        expect(showcaseBox).not.toBeNull();
        expect(formBox!.x).toBeLessThan(showcaseBox!.x);

        const bgImage = page.locator('img[src*="hiraya-building"]:visible').first();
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

        // 2. My Tasks ClickUp-style board & inline hover-expand summary strip
        await page.goto('/my-tasks', { waitUntil: 'networkidle' });
        await expect(page.getByText(/\d+\/\d+\s+done/i).first()).toBeVisible();
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-mytasks-board.png'), fullPage: false });

        // 3. Events directory without redundant header actions (available in topbar) + progress bars
        await page.goto('/projects', { waitUntil: 'networkidle' });
        await expect(page.getByTestId('events-smart-so-import')).toHaveCount(0);
        await expect(page.getByTestId('topbar-smart-so-import')).toBeVisible();
        await expect(page.locator('[role="progressbar"]').first()).toBeVisible();
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-events-directory.png'), fullPage: false });

        // 4. Smart S.O. Import organized workspace + multi-format role translation upload flow
        await page.getByTestId('topbar-smart-so-import').click();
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

        await expect(page.getByText('S.O. No. 308, s. 2026').first()).toBeVisible({ timeout: 10000 });
        await expect(page.getByText('1. Description of the Event')).toBeVisible();
        await expect(page.getByText('2. Deliverables')).toBeVisible();
        await expect(page.getByText('3. Assigning of Tasks')).toBeVisible();
        await expect(page.getByText('Event Chairperson').first()).toBeVisible();
        await expect(page.getByText('Committee Chairperson').first()).toBeVisible();
        await expect(page.getByText('Committee Member').first()).toBeVisible();
        await expect(page.locator('[role="progressbar"]').first()).toBeVisible();
        await expect(page.locator('#nprogress')).toHaveCount(0);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-smart-so-review.png'), fullPage: false });

        // 5. Messaging / Inbox decluttered event labels
        await page.goto('/messages', { waitUntil: 'domcontentloaded' });
        await expect(page.getByText(/Event Chat/i).first()).toBeVisible({ timeout: 10000 });
        await expect(page.locator('h2', { hasText: 'Event Coordination' })).toHaveCount(0);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-messaging-inbox.png'), fullPage: false });

        expect(consoleErrors).toEqual([]);
        expect(failedResponses).toEqual([]);
    });

    test('Eligibility deliberation loads immediately in centered Add Task Modal and updates on title input', async ({ page }) => {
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

        const taskDialog = page.locator('[role="dialog"][aria-modal="true"]');
        await expect(taskDialog).toBeVisible();
        await expect(page.getByText('Eligibility & Best-Fit Assignee')).toBeVisible();

        // Before entering a title, clarification state and incomplete/excluded toggle render cleanly
        await expect(page.getByText(/No matching competencies were detected|Enter a task title/i).first()).toBeVisible({ timeout: 10000 });

        await page.fill('#comm-task-title', 'Prepare Accreditation Documentation Report & Minutes');

        // Debounced auto-deliberation refreshes and auto-selects top candidate
        await expect(page.getByText('#1 Best Fit')).toBeVisible({ timeout: 10000 });
        await expect(page.getByText('18-Skill Profile').first()).toBeVisible();
        const selectedVal = await page.locator('#comm-task-assignee').inputValue();
        expect(selectedVal).not.toBe('');

        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-committee-eligibility-auto.png'), fullPage: false });
        await page.keyboard.press('Escape');
        await expect(taskDialog).toBeHidden();

        expect(consoleErrors).toEqual([]);
        expect(failedResponses).toEqual([]);
    });

    test('Elevated centered Modal pop-ups open smoothly without Inertia top loading bar across desktop and mobile', async ({ page }) => {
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

        // 1. Committee "Add Task" opens centered elevated Modal
        await page.goto('/projects/1/committees/1', { waitUntil: 'networkidle' });
        await expect(page.locator('#nprogress')).toHaveCount(0);
        await page.getByRole('button', { name: /Add Task/i }).first().click();
        const modalDialog = page.locator('[role="dialog"][aria-modal="true"]');
        await expect(modalDialog).toBeVisible();
        await expect(page.locator('#comm-task-title')).toBeVisible();
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '10-modal-committee-task.png'), fullPage: false });
        await page.keyboard.press('Escape');
        await expect(modalDialog).toBeHidden();

        // 2. Topbar "Create Event" opens centered Modal
        await page.getByRole('button', { name: /Create Event/i }).click();
        await expect(modalDialog).toBeVisible();
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '11-modal-create-event.png'), fullPage: false });
        await page.keyboard.press('Escape');
        await expect(modalDialog).toBeHidden();

        // 3. Project detail page Add Committee opens centered Modal + 360px mobile overflow guard
        await page.goto('/projects/1', { waitUntil: 'networkidle' });
        await expect(page.locator('#nprogress')).toHaveCount(0);
        const addCommBtn = page.getByRole('button', { name: /Add committee/i });
        if ((await addCommBtn.count()) > 0) {
            await addCommBtn.first().click();
            await expect(modalDialog).toBeVisible();
            await page.keyboard.press('Escape');
            await expect(modalDialog).toBeHidden();
        }

        await page.setViewportSize({ width: 360, height: 780 });
        await page.waitForTimeout(150);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow).toBeLessThanOrEqual(2);
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, '12-mobile-project-modals.png'), fullPage: false });

        expect(consoleErrors).toEqual([]);
        expect(failedResponses).toEqual([]);
    });

    test('Center throbber and S.O. extraction progress card follow accessibility, error recovery, and design tokens', async ({ page }) => {
        const { consoleErrors, failedResponses } = attachErrorCollectors(page);

        await page.setViewportSize({ width: 1440, height: 900 });
        await signInAsDemoUser(page);

        // Old top-center nav throbber is completely removed
        await expect(page.locator('[data-testid="nav-throbber"]')).toHaveCount(0);

        // 1. Center throbber appears during global wrapped request (UnifiedScheduleView Timeline/Calendar switch)
        await page.route('**/api/timeline*', async (route) => {
            await new Promise((r) => setTimeout(r, 350));
            await route.continue();
        });
        await page.goto('/calendar', { waitUntil: 'networkidle' });
        await page.getByRole('tab', { name: /Timeline/i }).click();
        const throbber = page.locator('[data-testid="global-throbber"][role="status"]');
        await expect(throbber).toBeVisible({ timeout: 5000 });
        await expect(throbber).toBeHidden({ timeout: 10000 });
        await page.unroute('**/api/timeline*');

        // 2. Real S.O. Extraction progress card on Smart S.O. Import (success path -> auto-close)
        await page.goto('/projects/smart-import', { waitUntil: 'networkidle' });
        await page.route('**/projects/smart-import/parse', async (route) => {
            await new Promise((r) => setTimeout(r, 400));
            await route.continue();
        });
        await page.getByRole('button', { name: /Try Sample S\.O\. No\. 755/i }).click();
        const extractionDialog = page.locator('[data-testid="so-extraction-dialog"][role="dialog"]');
        await expect(extractionDialog).toBeVisible({ timeout: 5000 });
        const progressBar = extractionDialog.locator('[role="progressbar"]');
        await expect(progressBar).toHaveAttribute('aria-valuenow', /\d+/);
        await expect(extractionDialog).toBeHidden({ timeout: 10000 });
        await expect(page.getByText('S.O. No. 755, s. 2025').first()).toBeVisible();
        await page.unroute('**/projects/smart-import/parse');

        // 3. Error recovery path keeps card open, focuses Retry button, and closes on Close
        await page.goto('/projects/smart-import', { waitUntil: 'networkidle' });
        await page.route('**/projects/smart-import/parse', async (route) => {
            await route.fulfill({
                status: 422,
                contentType: 'application/json',
                body: JSON.stringify({ success: false, message: 'Corrupted test S.O. stream.' }),
            });
        });
        await page.getByRole('button', { name: /Try Sample S\.O\. No\. 755/i }).click();
        await expect(extractionDialog).toBeVisible({ timeout: 5000 });
        await expect(extractionDialog.getByRole('alert')).toContainText('Corrupted test S.O. stream.');
        const retryBtn = extractionDialog.getByRole('button', { name: 'Retry' });
        await expect(retryBtn).toBeFocused();
        await extractionDialog.getByRole('button', { name: 'Close' }).click();
        await expect(extractionDialog).toBeHidden();
        await page.unroute('**/projects/smart-import/parse');

        // Ignore the synthetic 422 console/network entries triggered by the intentional failure simulation
        expect(consoleErrors.filter((m) => !m.includes('status of 422'))).toEqual([]);
        expect(failedResponses.filter((r) => !r.startsWith('422 '))).toEqual([]);
    });
});
