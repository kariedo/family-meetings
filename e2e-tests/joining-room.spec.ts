import { expect, test } from '@playwright/test'

test('Two users joining the same room', async ({ browser }) => {
	// can't use nanoid here :(
	const location = `http://localhost:8787/${crypto.randomUUID()}`

	const context = await browser.newContext()
	const page = await context.newPage()
	await page.goto(location)
	await page.getByLabel('Enter your display name').fill('kevin')
	await page.getByLabel('Enter your display name').press('Enter')
	await expect(page.getByRole('button', { name: 'Join' })).toBeVisible()
	await page.getByRole('button', { name: 'Join' }).click()
	await expect(page.getByRole('button', { name: 'Leave' })).toBeVisible()

	const pageTwo = await context.newPage()
	await pageTwo.goto(location)
	await pageTwo.getByRole('button', { name: 'Join' }).click()
	await expect(pageTwo.getByRole('button', { name: 'Leave' })).toBeVisible()

	await expect
		.poll(async () => page.locator('video').count(), { timeout: 10_000 })
		.toBe(2)

	await expect
		.poll(async () => pageTwo.locator('video').count(), { timeout: 10_000 })
		.toBe(2)
})

test('Should handle session errors with retry', async ({ page }) => {
	const location = `http://localhost:8787/test-room`

	// Mock network errors for Cloudflare Calls API
	await page.route('**/calls/**', (route) => route.abort())

	await page.goto(location)
	await page.getByLabel('Enter your display name').fill('TestUser')
	await page.getByLabel('Enter your display name').press('Enter')

	// Wait for error state
	await expect(page.getByText('Connection Failed')).toBeVisible()
	await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible()

	// Clear mock and test retry
	await page.unroute('**/calls/**')
	await page.getByRole('button', { name: 'Retry' }).click()

	// Should eventually succeed
	await expect(page.getByRole('button', { name: 'Join' })).toBeEnabled({
		timeout: 15000,
	})
})

test('Should handle session timeout', async ({ page }) => {
	const location = `http://localhost:8787/test-room`

	// Mock slow network for Cloudflare Calls API
	await page.route('**/calls/**', (route) => {
		setTimeout(() => route.continue(), 35000) // Longer than 30s timeout
	})

	await page.goto(location)
	await page.getByLabel('Enter your display name').fill('TestUser')
	await page.getByLabel('Enter your display name').press('Enter')

	// Wait for timeout state (30 seconds + buffer)
	await expect(
		page.getByText('Connection Taking Longer Than Expected')
	).toBeVisible({ timeout: 35000 })
	await expect(page.getByRole('button', { name: 'Try Again' })).toBeVisible()
})
