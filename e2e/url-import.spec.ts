import { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

/**
 * Admin URL import (backend CLAUDE.md §9.9). Fully mocked, unlike upload.spec.ts: the feature is
 * admin-only and the shared local test account is a regular user, and a real import would need
 * yt-dlp plus a reachable third-party site. The session is mocked the same way the admin-header
 * measurements were (refresh + /api/me, CLAUDE.md §12, 2026-09-20), so this suite runs without
 * the backend.
 */

const VIDEO_ID = 'e2e-import-video-id';
const VIDEO_SLUG = 'e2e-imported-clip';
const LINK = 'https://video.example/watch?v=e2e';

interface ImportMocks {
  startRequests: unknown[];
  settingsRequests: () => number;
}

async function mockSession(page: Page, role: 'ADMIN' | 'USER'): Promise<void> {
  await page.route('**/api/auth/refresh', (route) =>
    route.fulfill({ json: { accessToken: 'e2e-access-token', expiresInSeconds: 900 } }),
  );
  await page.route('**/api/me', (route) =>
    route.fulfill({
      json: {
        id: 'e2e-user-id',
        username: role === 'ADMIN' ? 'e2e-admin' : 'e2e-user',
        email: 'e2e@example.com',
        role,
        status: 'ACTIVE',
      },
    }),
  );
  await page.route('**/api/categories', (route) =>
    route.fulfill({ json: [{ id: 1, slug: 'drama', name: 'Drama', sortOrder: 1 }] }),
  );
}

/**
 * @param statuses what GET /status answers, one entry per poll; the last one repeats
 */
async function mockImportBackend(
  page: Page,
  options: { enabled?: boolean; statuses?: object[] } = {},
): Promise<ImportMocks> {
  const { enabled = true, statuses = [{ status: 'READY' }] } = options;
  const startRequests: unknown[] = [];
  let settingsRequests = 0;

  await page.route(
    (url) => url.pathname === '/api/admin/imports/settings',
    (route) => {
      settingsRequests++;
      return route.fulfill({ json: { enabled } });
    },
  );

  await page.route(
    (url) => url.pathname === '/api/admin/imports/preview',
    (route) => {
      const url = new URL(route.request().url()).searchParams.get('url') ?? '';
      if (url.includes('playlist')) {
        return route.fulfill({
          status: 422,
          contentType: 'application/problem+json',
          body: JSON.stringify({
            title: 'Unprocessable Content',
            status: 422,
            detail: 'This link is a playlist or channel - paste the link of a single video.',
            reason: 'PLAYLIST',
          }),
        });
      }
      return route.fulfill({
        json: {
          title: 'E2E Imported Clip',
          uploader: 'E2E Uploader',
          siteName: 'video.example',
          durationSeconds: 95,
          estimatedSizeBytes: 25_000_000,
          height: 720,
        },
      });
    },
  );

  await page.route(
    (url) => url.pathname === '/api/admin/imports',
    (route) => {
      startRequests.push(route.request().postDataJSON());
      return route.fulfill({ status: 202, json: { videoId: VIDEO_ID } });
    },
  );

  let polls = 0;
  await page.route(`**/api/videos/${VIDEO_ID}/status`, (route) => {
    const response = statuses[Math.min(polls, statuses.length - 1)];
    polls++;
    return route.fulfill({ json: response });
  });

  await page.route('**/api/me/videos', (route) =>
    route.fulfill({ json: { items: [{ id: VIDEO_ID, slug: VIDEO_SLUG }] } }),
  );

  return { startRequests, settingsRequests: () => settingsRequests };
}

async function checkLink(page: Page, link: string): Promise<void> {
  await page.getByRole('tab', { name: 'From a link' }).click();
  await page.getByLabel('Link to the video').fill(link);
  await page.getByRole('button', { name: 'Check link' }).click();
}

test.describe('URL import (admin)', () => {
  test('link → preview → details → importing → published', async ({ page }) => {
    await mockSession(page, 'ADMIN');
    const mocks = await mockImportBackend(page, {
      statuses: [
        { status: 'IMPORTING', progressPercent: 40, currentStep: 'Downloading' },
        { status: 'PROCESSING', progressPercent: 30, currentStep: 'Transcoding 720p' },
        { status: 'READY', progressPercent: 100 },
      ],
    });
    await page.goto('/upload');

    await checkLink(page, LINK);
    const preview = page.getByRole('region', { name: 'E2E Imported Clip' });
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('video.example');
    await expect(preview).toContainText('1:35');
    await expect(preview).toContainText('720p');
    await preview.getByRole('button', { name: 'Continue' }).click();

    await expect(page.getByRole('heading', { name: 'Add a few details' })).toBeVisible();
    await expect(page.getByLabel('Title')).toHaveValue('E2E Imported Clip');
    await page.getByRole('button', { name: 'Select a genre' }).click();
    await page.getByRole('option', { name: 'Drama' }).click();

    // Without the rights confirmation nothing is sent.
    await page.getByRole('button', { name: 'Start import' }).click();
    await expect(page.getByText('Confirm the rights to import this video.')).toBeVisible();
    expect(mocks.startRequests).toHaveLength(0);

    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Start import' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Importing 1 video' })).toBeVisible();
    expect(mocks.startRequests).toEqual([
      {
        sourceUrl: LINK,
        title: 'E2E Imported Clip',
        categoryId: 1,
        visibility: 'PUBLIC',
        rightsConfirmed: true,
      },
    ]);
    await expect(page.getByText('Downloaded from the link')).toBeVisible();

    // Status polls every 5 s: IMPORTING → PROCESSING → READY.
    await expect(page.getByRole('heading', { level: 1, name: 'E2E Imported Clip' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('heading', { name: 'Your video is live' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('link', { name: 'Watch your video' })).toHaveAttribute(
      'href',
      `/watch/${VIDEO_SLUG}`,
    );
  });

  test("a link that can't be imported shows the backend's message", async ({ page }) => {
    await mockSession(page, 'ADMIN');
    await mockImportBackend(page);
    await page.goto('/upload');

    await checkLink(page, 'https://video.example/playlist?list=e2e');

    await expect(page.getByRole('alert')).toContainText('playlist or channel');
    await expect(page.getByRole('button', { name: 'Continue' })).toHaveCount(0);
  });

  /** The download runs on the server - a reload only has to pick the polling up again. */
  test('a running import is picked up again after a reload', async ({ page }) => {
    await mockSession(page, 'ADMIN');
    await mockImportBackend(page, {
      statuses: [{ status: 'IMPORTING', progressPercent: 55, currentStep: 'Downloading' }],
    });
    await page.goto('/upload');

    await checkLink(page, LINK);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Select a genre' }).click();
    await page.getByRole('option', { name: 'Drama' }).click();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Start import' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Importing 1 video' })).toBeVisible();

    await page.reload();

    await expect(page.getByRole('heading', { level: 1, name: 'Importing 1 video' })).toBeVisible();
    await expect(page.getByText('55%').first()).toBeVisible();
  });

  test('regular users get no link option and never ask for it', async ({ page }) => {
    await mockSession(page, 'USER');
    const mocks = await mockImportBackend(page);
    await page.goto('/upload');

    await expect(page.getByRole('heading', { name: 'Add a video' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'From a link' })).toHaveCount(0);
    expect(mocks.settingsRequests()).toBe(0);
  });

  test('the link option is hidden while import is switched off', async ({ page }) => {
    await mockSession(page, 'ADMIN');
    const mocks = await mockImportBackend(page, { enabled: false });
    await page.goto('/upload');

    await expect(page.getByRole('heading', { name: 'Add a video' })).toBeVisible();
    await expect.poll(() => mocks.settingsRequests()).toBe(1);
    await expect(page.getByRole('tab', { name: 'From a link' })).toHaveCount(0);
  });
});
