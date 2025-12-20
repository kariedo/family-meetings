import { redirect } from '@remix-run/cloudflare'

/**
 * Safely redirects to a URL, preventing open redirect vulnerabilities.
 *
 * Security checks implemented:
 * 1. Blocks dangerous protocols (javascript:, data:, vbscript:)
 *    - Why: These can execute arbitrary code in the user's browser
 *    - Attack: User clicks link with javascript:alert(document.cookie)
 *
 * 2. Blocks protocol-relative URLs (//evil.com)
 *    - Why: Browser automatically converts //evil.com to https://evil.com
 *    - Attack: Phishing via ?return-url=//phishing-site.com
 *
 * 3. Blocks absolute external URLs (http://*, https://*, ftp://*)
 *    - Why: Enables phishing attacks that appear legitimate
 *    - Attack: ?return-url=https://fake-login-page.com
 *
 * 4. Ensures all URLs are relative paths starting with /
 *    - Why: Guarantees redirect stays within same domain
 *    - Safe: /room/abc123, /set-username
 *
 * @param url - The URL to redirect to (should be relative path)
 * @param init - Optional redirect response init (status code, headers)
 * @returns Redirect response to safe URL (or / if unsafe)
 */
export function safeRedirect(url: string, init?: number | ResponseInit) {
	// First, decode and trim the URL to handle encoded attacks
	// Why: Attackers may use %2F%2F to encode // and bypass checks
	// decodeURIComponent fully decodes including %2F -> / and %6A%61 -> ja
	// Wrapped in try/catch because malformed encoded strings throw URIError
	let decoded: string
	try {
		decoded = decodeURIComponent(url.trim())
	} catch {
		// If decoding fails (malformed %), treat as potentially malicious
		decoded = url.trim()
	}

	// Normalize for case-insensitive protocol comparison
	const normalized = decoded.toLowerCase()

	// Check 1: Block dangerous protocols
	// These can execute code or render malicious content
	// Important: Check DECODED string to catch encoded protocols like %6A%61vascript:
	if (
		['javascript:', 'data:', 'vbscript:'].some((str) =>
			normalized.startsWith(str)
		)
	) {
		console.warn(`[SECURITY] Blocked dangerous protocol in redirect: ${url}`)
		url = '/'
		return redirect(url, init)
	}

	// Check 2: Block protocol-relative URLs
	// //evil.com redirects to https://evil.com in browser
	// This bypasses protocol checks and enables phishing
	// Important: Check DECODED string to catch %2F%2F encoded slashes
	if (decoded.startsWith('//')) {
		console.warn(`[SECURITY] Blocked protocol-relative URL: ${url}`)
		url = '/'
		return redirect(url, init)
	}

	// Check 3: Block absolute URLs (any protocol)
	// Regex matches: http://, https://, ftp://, etc.
	// Only relative paths (/path) are safe
	if (normalized.match(/^[a-z][a-z0-9+.-]*:/i)) {
		console.warn(`[SECURITY] Blocked external redirect: ${url}`)
		url = '/'
		return redirect(url, init)
	}

	// Check 4: Ensure path starts with / (make it explicitly relative)
	// URLs like "evil.com/path" are technically relative to current domain
	// but adding / makes intent clearer and prevents ambiguity
	// Use decoded string for final result (preserve user's intended path)
	url = decoded
	if (!url.startsWith('/')) {
		url = '/' + url
	}

	return redirect(url, init)
}
