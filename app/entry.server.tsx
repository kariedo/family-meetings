import type { EntryContext } from '@remix-run/cloudflare'
import { RemixServer } from '@remix-run/react'
import { renderToString } from 'react-dom/server'
import i18n from './i18n'

/**
 * Sets comprehensive security headers for all responses.
 *
 * WHY: Security headers provide defense-in-depth against various attacks
 * WHY: Browser security features require explicit opt-in via headers
 * WHY: Missing headers leave application vulnerable even if code is secure
 *
 * @param headers - Response headers to modify
 * @param requestUrl - Request URL for protocol detection
 */
function setSecurityHeaders(headers: Headers, requestUrl: string): void {
	// Prevent clickjacking by disallowing iframe embedding
	// WHY: Prevents malicious sites from embedding this app in iframes
	// IMPACT: Protects against clickjacking attacks where users unknowingly perform actions
	headers.set('X-Frame-Options', 'DENY')

	// Prevent MIME-sniffing
	// WHY: Forces browser to respect Content-Type header
	// IMPACT: Prevents executing images/text as scripts
	headers.set('X-Content-Type-Options', 'nosniff')

	// Control referrer information leakage
	// WHY: Limits what information is sent to external sites
	// IMPACT: Privacy protection, prevents URL parameter leakage
	headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')

	// Control which browser features are allowed
	// WHY: Explicitly allow camera/microphone for WebRTC, block everything else
	// IMPACT: Prevents unauthorized access to device features
	headers.set(
		'Permissions-Policy',
		'camera=*, microphone=*, display-capture=*, geolocation=()'
	)

	// Content Security Policy - Primary defense against XSS attacks
	// WHY: Restricts what resources can be loaded and from where
	// IMPACT: Even if XSS exists, CSP prevents script execution
	// NOTE: Requires 'unsafe-inline' and 'unsafe-eval' for Remix and WebRTC
	const cspDirectives = [
		"default-src 'self'",
		// Scripts: Allow self, inline (Remix needs this), eval (some dependencies need this)
		"script-src 'self' 'unsafe-inline' 'unsafe-eval'",
		// Styles: Allow self and inline (dynamic styles in components)
		"style-src 'self' 'unsafe-inline'",
		// Images: Allow self, data URIs (base64 user photos), and HTTPS images
		"img-src 'self' data: https:",
		// Connect: Allow self, WebSocket (wss:), and HTTPS APIs
		"connect-src 'self' wss: ws: https:",
		// Media: Allow self and blob: for MediaStream (WebRTC)
		"media-src 'self' blob:",
		// Workers: Allow self and blob: for Web Workers (E2EE WASM)
		"worker-src 'self' blob:",
		// Fonts: Allow self only
		"font-src 'self'",
		// Frames: Disallow embedding other sites
		"frame-src 'none'",
		// Objects/embeds: Disallow plugins (Flash, Java, etc)
		"object-src 'none'",
		// Base URI: Restrict to self to prevent base tag injection
		"base-uri 'self'",
		// Form actions: Only allow posting to self
		"form-action 'self'",
		// Upgrade insecure requests to HTTPS (if on HTTPS)
		'upgrade-insecure-requests',
	].join('; ')

	headers.set('Content-Security-Policy', cspDirectives)

	// HSTS - Force HTTPS for all future requests
	// WHY: Prevents downgrade attacks to HTTP
	// IMPACT: All future requests automatically use HTTPS
	// Only set if current request is HTTPS
	try {
		const url = new URL(requestUrl)
		if (url.protocol === 'https:') {
			headers.set(
				'Strict-Transport-Security',
				'max-age=31536000; includeSubDomains' // 1 year
			)
		}
	} catch (error) {
		// Invalid URL, skip HSTS
		console.error('Failed to parse request URL for HSTS:', error)
	}
}

export default async function handleRequest(
	request: Request,
	responseStatusCode: number,
	responseHeaders: Headers,
	remixContext: EntryContext
) {
	try {
		// Extract DEFAULT_LANGUAGE from the root route's loader data
		// staticHandlerContext is available during SSR and contains all loader data
		const rootLoaderData = remixContext.staticHandlerContext?.loaderData
			?.root as { ENV?: { DEFAULT_LANGUAGE?: string } } | undefined
		const defaultLanguage = rootLoaderData?.ENV?.DEFAULT_LANGUAGE ?? 'en'

		// Set i18n language for server-side rendering to match DEFAULT_LANGUAGE
		// This ensures SSR renders in the correct language from the start (no FOUC)
		await i18n.changeLanguage(defaultLanguage)

		let markup = renderToString(
			<RemixServer context={remixContext} url={request.url} />
		)

		// Set content type
		responseHeaders.set('Content-Type', 'text/html; charset=utf-8')

		// Apply comprehensive security headers
		setSecurityHeaders(responseHeaders, request.url)

		return new Response('<!DOCTYPE html>' + markup, {
			status: responseStatusCode,
			headers: responseHeaders,
		})
	} catch (error) {
		console.error(error)

		// Also set security headers on error responses
		responseHeaders.set('Content-Type', 'text/html; charset=utf-8')
		setSecurityHeaders(responseHeaders, request.url)

		return new Response(
			'<!DOCTYPE html>' +
				`<body>
					<p>Something went really wrong. We've been notified and are working on it!</p>
				</body>`,
			{
				status: 500,
				headers: responseHeaders,
			}
		)
	}
}
