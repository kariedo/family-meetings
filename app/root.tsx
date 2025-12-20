import {
	json,
	type LinksFunction,
	type LoaderFunctionArgs,
	type MetaFunction,
} from '@remix-run/cloudflare'
import {
	Links,
	LiveReload,
	Meta,
	Outlet,
	Scripts,
	ScrollRestoration,
	useLoaderData,
	useLocation,
} from '@remix-run/react'
import { parse } from 'cookie'
import type { FC, ReactNode } from 'react'
import { useRef } from 'react'
import { useFullscreen, useToggle } from 'react-use'

import { QueryClient, QueryClientProvider } from 'react-query'
import tailwind from '~/styles/tailwind.css'
import { LanguageProvider } from './components/LanguageProvider'
import { LanguageSelector } from './components/LanguageSelector'
import type { SupportedLanguage } from './locales/types'
import { isSiteAuthenticated } from './siteAuth.server'
import { elementNotContainedByClickTarget } from './utils/elementNotContainedByClickTarget'
import getUsername from './utils/getUsername.server'
import { safeRedirect } from './utils/safeReturnUrl'
import { cn } from './utils/style'

function addOneDay(date: Date): Date {
	const result = new Date(date)
	result.setTime(result.getTime() + 24 * 60 * 60 * 1000)
	return result
}

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
	const url = new URL(request.url)

	// Check site-wide password protection first
	if (context.env.SITE_PASSWORD && url.pathname !== '/site-login') {
		const isAuthenticated = await isSiteAuthenticated(request, context.env)
		if (!isAuthenticated) {
			const redirectUrl = new URL(url)
			redirectUrl.pathname = '/site-login'
			// Store only the path in return-url, not full URL
			// Why: safeRedirect blocks absolute URLs, so return-url must be relative
			redirectUrl.searchParams.set(
				'return-url',
				url.pathname + url.search + url.hash
			)
			// Use pathname + search to pass only the path, not full URL with scheme
			// Why: safeRedirect blocks absolute URLs to prevent open redirects
			throw safeRedirect(redirectUrl.pathname + redirectUrl.search)
		}
	}

	// Then check username authentication
	const username = await getUsername(request, context.env)
	if (
		!username &&
		url.pathname !== '/set-username' &&
		url.pathname !== '/site-login'
	) {
		const redirectUrl = new URL(url)
		redirectUrl.pathname = '/set-username'
		// Store only the path in return-url, not full URL
		// Why: safeRedirect blocks absolute URLs, so return-url must be relative
		redirectUrl.searchParams.set(
			'return-url',
			url.pathname + url.search + url.hash
		)
		// Use pathname + search to pass only the path, not full URL with scheme
		// Why: safeRedirect blocks absolute URLs to prevent open redirects
		throw safeRedirect(redirectUrl.pathname + redirectUrl.search)
	}

	const defaultResponse = json({
		userDirectoryUrl: context.env.USER_DIRECTORY_URL,
		ENV: {
			DEFAULT_LANGUAGE: context.env.DEFAULT_LANGUAGE || 'en',
		},
	})

	// we only care about verifying token freshness if request was a user
	// initiated document request.
	// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Sec-Fetch-User
	const secFetchUser = request.headers.get('Sec-Fetch-User')
	if (secFetchUser !== '?1') return defaultResponse
	const cookiesHeader = request.headers.get('Cookie')
	if (!cookiesHeader) return defaultResponse
	const { CF_Authorization } = parse(cookiesHeader)
	if (!CF_Authorization) return defaultResponse

	const [, payload] = CF_Authorization.split('.')
	const data = JSON.parse(atob(payload))
	const expires = new Date(data.exp * 1000)
	const now = new Date()
	if (addOneDay(now) > expires) {
		const headers = new Headers()
		;['CF_Authorization', 'CF_AppSession'].forEach((cookieName) =>
			headers.append(
				'Set-Cookie',
				`${cookieName}=; Expires=${new Date(0).toUTCString()}; Path=/;`
			)
		)

		// Redirect to same path (not full URL) with cleared cookies
		// Why: safeRedirect blocks absolute URLs to prevent open redirects
		// Extract path + search + hash from request URL
		const requestUrl = new URL(request.url)
		throw safeRedirect(
			requestUrl.pathname + requestUrl.search + requestUrl.hash,
			{ headers }
		)
	}

	return defaultResponse
}

export const meta: MetaFunction = () => [
	{
		title: 'Family Meetings',
	},
]

export const links: LinksFunction = () => [
	{ rel: 'stylesheet', href: tailwind },
	{
		rel: 'apple-touch-icon',
		sizes: '180x180',
		href: '/apple-touch-icon.png?v=orange-emoji',
	},
	{
		rel: 'icon',
		type: 'image/png',
		sizes: '32x32',
		href: '/favicon-32x32.png?v=orange-emoji',
	},
	{
		rel: 'icon',
		type: 'image/png',
		sizes: '16x16',
		href: '/favicon-16x16.png?v=orange-emoji',
	},
	{
		rel: 'manifest',
		href: '/site.webmanifest',
		crossOrigin: 'use-credentials',
	},
	{
		rel: 'mask-icon',
		href: '/safari-pinned-tab.svg?v=orange-emoji',
		color: '#A47764',
	},
	{
		rel: 'shortcut icon',
		href: '/favicon.ico?v=orange',
	},
]

const Document: FC<{
	children?: ReactNode
	env?: { DEFAULT_LANGUAGE?: string }
}> = ({ children, env }) => {
	const location = useLocation()
	const fullscreenRef = useRef<HTMLBodyElement>(null)
	const [fullscreenEnabled, toggleFullscreen] = useToggle(false)
	useFullscreen(fullscreenRef, fullscreenEnabled, {
		onClose: () => toggleFullscreen(false),
	})
	return (
		// some extensions add data attributes to the html
		// element that React complains about.
		<html
			className="h-full"
			lang={env?.DEFAULT_LANGUAGE || 'en'}
			suppressHydrationWarning
		>
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<meta name="apple-mobile-web-app-title" content="Family Meetings" />
				<meta name="application-name" content="Family Meetings" />
				<meta name="msapplication-TileColor" content="#ffffff" />
				<meta
					name="theme-color"
					content="#ffffff"
					media="(prefers-color-scheme: light)"
				/>
				<meta
					name="theme-color"
					content="#232325"
					media="(prefers-color-scheme: dark)"
				/>
				<Meta />
				<Links />
			</head>
			<body
				className={cn(
					'h-full',
					'bg-white',
					'text-zinc-800',
					'dark:bg-zinc-800',
					'dark:text-zinc-200'
				)}
				ref={fullscreenRef}
				onDoubleClick={(e) => {
					if (
						e.target instanceof HTMLElement &&
						!elementNotContainedByClickTarget(e.target)
					)
						toggleFullscreen()
				}}
			>
				{children}
				{/* Language Selector - appears on all pages except site-login */}
				{location.pathname !== '/site-login' && (
					<LanguageSelector
						defaultLanguage={env?.DEFAULT_LANGUAGE as SupportedLanguage}
					/>
				)}
				<ScrollRestoration />
				<script
					dangerouslySetInnerHTML={{
						__html: `window.ENV = ${JSON.stringify(env || { DEFAULT_LANGUAGE: 'en' })};`,
					}}
				/>
				<Scripts />
				<LiveReload />
			</body>
		</html>
	)
}

export const ErrorBoundary = () => {
	return (
		<Document env={{ DEFAULT_LANGUAGE: 'en' }}>
			<div className="grid h-full place-items-center">
				<p>
					It looks like there was an error, but don't worry it has been
					reported. Sorry about that!
				</p>
			</div>
		</Document>
	)
}

const queryClient = new QueryClient()

export default function App() {
	const { userDirectoryUrl, ENV } = useLoaderData<typeof loader>()

	// Expose ENV to window for client-side access
	if (typeof window !== 'undefined') {
		;(window as any).ENV = ENV
	}

	return (
		<Document env={ENV}>
			<div id="root" className="h-full bg-inherit isolate">
				<QueryClientProvider client={queryClient}>
					<LanguageProvider>
						<Outlet
							context={{
								userDirectoryUrl,
							}}
						/>
					</LanguageProvider>
				</QueryClientProvider>
			</div>
		</Document>
	)
}
