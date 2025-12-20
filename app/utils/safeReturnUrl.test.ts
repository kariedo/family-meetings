import { describe, expect, it, vi } from 'vitest'
import { safeRedirect } from './safeReturnUrl'

// Mock @remix-run/cloudflare redirect
vi.mock('@remix-run/cloudflare', () => ({
	redirect: (url: string, init?: number | ResponseInit) => ({
		_type: 'redirect',
		url,
		init,
	}),
}))

describe('safeRedirect', () => {
	describe('dangerous protocols', () => {
		it('blocks javascript: protocol', () => {
			const result = safeRedirect('javascript:alert(1)')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('blocks javascript: protocol with mixed case', () => {
			const result = safeRedirect('JaVaScRiPt:alert(1)')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('blocks data: protocol', () => {
			const result = safeRedirect('data:text/html,<script>alert(1)</script>')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('blocks vbscript: protocol', () => {
			const result = safeRedirect('vbscript:msgbox(1)')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('blocks URL-encoded dangerous protocols', () => {
			// %6A%61%76%61%73%63%72%69%70%74%3A = javascript:
			const result = safeRedirect('%6A%61%76%61%73%63%72%69%70%74%3Aalert(1)')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})
	})

	describe('protocol-relative URLs', () => {
		it('blocks protocol-relative URL to external domain', () => {
			const result = safeRedirect('//evil.com/phishing')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('blocks protocol-relative URL without path', () => {
			const result = safeRedirect('//evil.com')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('blocks protocol-relative URL with port', () => {
			const result = safeRedirect('//evil.com:8080/path')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})
	})

	describe('absolute external URLs', () => {
		it('blocks http:// URLs', () => {
			const result = safeRedirect('http://evil.com/phishing')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('blocks https:// URLs', () => {
			const result = safeRedirect('https://evil.com/phishing')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('blocks ftp:// URLs', () => {
			const result = safeRedirect('ftp://evil.com/file.exe')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('blocks file:// URLs', () => {
			const result = safeRedirect('file:///etc/passwd')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('blocks mailto: URLs', () => {
			const result = safeRedirect('mailto:victim@example.com')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})
	})

	describe('safe relative paths', () => {
		it('allows simple relative path', () => {
			const result = safeRedirect('/room/abc123')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/room/abc123',
				init: undefined,
			})
		})

		it('allows path with query string', () => {
			const result = safeRedirect('/set-username?return-url=/room/test')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/set-username?return-url=/room/test',
				init: undefined,
			})
		})

		it('allows path with hash fragment', () => {
			const result = safeRedirect('/room/test#section')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/room/test#section',
				init: undefined,
			})
		})

		it('allows root path', () => {
			const result = safeRedirect('/')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('allows path with spaces (after encoding)', () => {
			const result = safeRedirect('/room/my-room-name')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/room/my-room-name',
				init: undefined,
			})
		})

		it('adds leading slash if missing', () => {
			const result = safeRedirect('room/test')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/room/test',
				init: undefined,
			})
		})
	})

	describe('edge cases', () => {
		it('handles whitespace', () => {
			const result = safeRedirect('  /room/test  ')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/room/test',
				init: undefined,
			})
		})

		it('handles empty string', () => {
			const result = safeRedirect('')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('preserves status code in init', () => {
			const result = safeRedirect('/room/test', 301)
			expect(result).toEqual({
				_type: 'redirect',
				url: '/room/test',
				init: 301,
			})
		})

		it('preserves response init object', () => {
			const init = { status: 302, headers: { 'X-Custom': 'value' } }
			const result = safeRedirect('/room/test', init)
			expect(result).toEqual({
				_type: 'redirect',
				url: '/room/test',
				init,
			})
		})
	})

	describe('internal usage (root.tsx patterns)', () => {
		it('allows pathname + search combination', () => {
			// This is the correct pattern now: return-url contains only path, not full URL
			const result = safeRedirect('/site-login?return-url=/room/test')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/site-login?return-url=/room/test',
				init: undefined,
			})
		})

		it('allows set-username with return-url to room', () => {
			// Simulate user accessing /family without username
			// Should redirect to /set-username?return-url=/family
			const result = safeRedirect('/set-username?return-url=/family')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/set-username?return-url=/family',
				init: undefined,
			})
		})

		it('allows pathname + search + hash combination', () => {
			const result = safeRedirect('/room/test?foo=bar#section')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/room/test?foo=bar#section',
				init: undefined,
			})
		})

		it('works with headers passed in init', () => {
			const headers = new Headers()
			headers.set('Set-Cookie', 'test=value')
			const result = safeRedirect('/path', { headers })
			expect(result).toEqual({
				_type: 'redirect',
				url: '/path',
				init: { headers },
			})
		})
	})

	describe('attack vectors', () => {
		it('blocks XSS via javascript: in room name', () => {
			// Simulates user typing "javascript:alert(1)" in room name field
			const result = safeRedirect('javascript:alert(1)')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('blocks phishing via protocol-relative URL in return-url', () => {
			// Simulates attacker crafting ?return-url=//phishing.com
			const result = safeRedirect('//phishing-site.com/fake-login')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('blocks phishing via absolute URL in return-url', () => {
			// Simulates attacker crafting ?return-url=https://fake-login.com
			const result = safeRedirect('https://fake-login.com/steal-credentials')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('handles encoded slashes (does not bypass)', () => {
			// Attacker tries %2F%2F to bypass // check
			const result = safeRedirect('%2F%2Fevil.com')
			// After decoding: //evil.com - should be blocked
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})

		it('handles tab and newline injection attempts', () => {
			const result = safeRedirect('javascript:\talert(1)')
			expect(result).toEqual({
				_type: 'redirect',
				url: '/',
				init: undefined,
			})
		})
	})
})
