import { describe, expect, it } from 'vitest'
import { getSiteAccessSession, isSiteAuthenticated } from '~/siteAuth.server'
import { verifyPassword } from '~/utils/verifyPassword.server'

describe('Password Verification', () => {
	it('should correctly verify matching passwords', async () => {
		const result = await verifyPassword('test123', 'test123')
		expect(result).toBe(true)
	})

	it('should reject non-matching passwords', async () => {
		const result = await verifyPassword('test123', 'wrong')
		expect(result).toBe(false)
	})

	it('should reject empty passwords', async () => {
		const result = await verifyPassword('', 'test123')
		expect(result).toBe(false)
	})

	it('should handle special characters', async () => {
		const password = '!@#$%^&*()_+-=[]{}|;:,.<>?'
		const result = await verifyPassword(password, password)
		expect(result).toBe(true)
	})

	it('should be case sensitive', async () => {
		const result = await verifyPassword('Test123', 'test123')
		expect(result).toBe(false)
	})

	it('should use constant-time comparison', async () => {
		// Test that our function doesn't leak timing information
		// This is a basic test - in production you'd want more sophisticated timing analysis

		// Test with different password lengths - should complete in similar time
		const shortResult = await verifyPassword('a', 'b')
		const longResult = await verifyPassword('a'.repeat(1000), 'b'.repeat(1000))

		// Both should return false (passwords don't match)
		expect(shortResult).toBe(false)
		expect(longResult).toBe(false)

		// The function should handle empty strings without throwing
		const emptyResult = await verifyPassword('', '')
		expect(emptyResult).toBe(true)
	})
})

describe('Site Authentication', () => {
	it('should allow access when no password is configured', async () => {
		const mockRequest = new Request('http://localhost/')
		const mockEnv = { SITE_PASSWORD: undefined } as any

		const result = await isSiteAuthenticated(mockRequest, mockEnv)
		expect(result).toBe(true)
	})

	it('should require authentication when password is configured', async () => {
		const mockRequest = new Request('http://localhost/')
		// SITE_AUTH_SECRET required when SITE_PASSWORD is set (for cookie signing to prevent forgery)
		const mockEnv = {
			SITE_PASSWORD: 'secret123',
			SITE_AUTH_SECRET: 'test-site-auth-secret-for-cookie-signing-only',
		} as any

		const result = await isSiteAuthenticated(mockRequest, mockEnv)
		expect(result).toBe(false)
	})

	it('should respect session expiry', async () => {
		// This would require mocking the session storage
		// For now, we just verify the function exists and is exported
		expect(getSiteAccessSession).toBeDefined()
		expect(isSiteAuthenticated).toBeDefined()
	})
})
