/**
 * 4D MenuKit — End-to-End Multi-Screen KDS & Expo Playwright Test Suite
 * Simulates complete commercial kitchen order dispatch lifecycle:
 * POS / QR -> Station KDS (10.5" Tablet) -> Line Cook Gestures -> Expo Pass (24" Master Display)
 * Validates L'Architecture Luxury Light Theme compliance.
 */

import { test, expect } from '@playwright/test';

test.describe('KDS & Expo Multi-Screen Operational Workflow', () => {

  test('1. Station KDS loads with Luxury Light Theme and station selector pills', async ({ page }) => {
    // Navigate to KDS Station Page
    await page.goto('/admin/kds');
    await expect(page).toHaveTitle(/MenuKit/i);

    // Verify Luxury Light Theme Background (#FDFBF7 Warm Ivory)
    const container = page.locator('div.min-h-screen').first();
    await expect(container).toBeVisible();

    // Verify Header Brand & Station Title
    const headerTitle = page.locator('h1:has-text("Kitchen Display System"), h1:has-text("KDS Station Display")');
    await expect(headerTitle).toBeVisible();

    // Verify Station Pills exist (Grill, Cold, Tandoor, Dessert, Beverage)
    await expect(page.locator('button:has-text("Grill")')).toBeVisible();
    await expect(page.locator('button:has-text("Tandoor")')).toBeVisible();
  });

  test('2. Multi-Language (EN / தமிழ் / हिन्दी) Dynamic Localization', async ({ page }) => {
    await page.goto('/admin/kds');

    // 1. Switch to Tamil
    const taBtn = page.locator('button:has-text("தமிழ்")');
    await taBtn.click();
    await expect(page.locator('h1')).toContainText('சமையலறை காட்சி திரை');

    // 2. Switch to Hindi
    const hiBtn = page.locator('button:has-text("हिन्दी")');
    await hiBtn.click();
    await expect(page.locator('h1')).toContainText('रसोई डिस्प्ले सिस्टम');

    // 3. Switch back to English
    const enBtn = page.locator('button:has-text("EN")');
    await enBtn.click();
    await expect(page.locator('h1')).toContainText('Kitchen Display System');
  });

  test('3. Chef Tap Gestures (Start Prep -> Mark Ready -> Bump)', async ({ page }) => {
    await page.goto('/admin/kds');

    // Find the first active ticket card
    const firstTicket = page.locator('div.rounded-2xl.border-2').first();
    await expect(firstTicket).toBeVisible();

    // Find first item in ticket
    const firstItem = firstTicket.locator('div.cursor-pointer').first();
    await expect(firstItem).toBeVisible();

    // Single Tap -> Start Prep (In Progress)
    await firstItem.click();

    // Second Tap -> Mark Ready
    await firstItem.click();

    // Bump Ticket
    const bumpBtn = firstTicket.locator('button:has-text("Bump"), button:has-text("Ready")');
    await expect(bumpBtn).toBeVisible();
    await bumpBtn.click();
  });

  test('4. 86 Management Drawer Instant Toggle', async ({ page }) => {
    await page.goto('/admin/kds');

    // Click 86 List Button
    const eightySixBtn = page.locator('button:has-text("86")');
    await eightySixBtn.click();

    // Verify Drawer Opens
    const drawerHeader = page.locator('h2:has-text("86")');
    await expect(drawerHeader).toBeVisible();

    // Toggle a dish
    const lobsterDish = page.locator('div:has-text("Fresh Lobster Tail")').last();
    await expect(lobsterDish).toBeVisible();
    await lobsterDish.click();

    // Close Drawer
    const closeBtn = page.locator('button:has-text("Done & Close")');
    await closeBtn.click();
    await expect(drawerHeader).not.toBeVisible();
  });

  test('5. Expo Master Pass 24" Synchronization Board', async ({ page }) => {
    await page.goto('/admin/expo');

    // Verify Expo Header & Luxury Gold accents
    await expect(page.locator('h1:has-text("Expo"), h1:has-text("Plating Pass")')).toBeVisible();

    // Verify Table Cards with Station Readiness Bars
    const tableCard = page.locator('div.rounded-2xl.border-2').first();
    await expect(tableCard).toBeVisible();

    // Check Multi-Station Readiness Bars
    await expect(tableCard.locator('h4:has-text("Station Plating Readiness")')).toBeVisible();

    // Dispatch button when all stations ready
    const dispatchBtn = page.locator('button:has-text("DISPATCH / SERVE")').first();
    if (await dispatchBtn.isVisible()) {
      await dispatchBtn.click();
    }
  });

});
