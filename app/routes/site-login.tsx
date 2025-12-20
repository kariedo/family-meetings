import {
	type ActionFunctionArgs,
	type LoaderFunctionArgs,
} from '@remix-run/cloudflare'
import { Form, useSearchParams } from '@remix-run/react'
import { useTranslation } from 'react-i18next'
import invariant from 'tiny-invariant'
import { Button } from '~/components/Button'
import { Input } from '~/components/Input'
import { authenticateSite, isSiteAuthenticated } from '~/siteAuth.server'
import { safeRedirect } from '~/utils/safeReturnUrl'
import { verifyPassword } from '~/utils/verifyPassword.server'

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
	// If already authenticated, redirect to home or return URL
	const isAuthenticated = await isSiteAuthenticated(request, context.env)
	if (isAuthenticated) {
		const url = new URL(request.url)
		const returnUrl = url.searchParams.get('return-url') ?? '/'
		return safeRedirect(returnUrl)
	}

	return null
}

export const action = async ({ request, context }: ActionFunctionArgs) => {
	const url = new URL(request.url)
	const returnUrl = url.searchParams.get('return-url') ?? '/'
	const formData = await request.formData()
	const password = formData.get('password')

	invariant(typeof password === 'string', 'Password must be provided')

	// Verify password using constant-time comparison
	const correctPassword = context.env.SITE_PASSWORD
	if (!correctPassword) {
		// If no password is configured, redirect to home
		return safeRedirect(returnUrl)
	}

	const isValid = await verifyPassword(password, correctPassword)
	if (!isValid) {
		// Return to login page with error
		const errorUrl = new URL(request.url)
		errorUrl.searchParams.set('error', 'invalid')
		// Use pathname + search to pass only the path, not full URL with scheme
		// Why: safeRedirect blocks absolute URLs to prevent open redirects
		return safeRedirect(errorUrl.pathname + errorUrl.search)
	}

	// Password is correct, create authenticated session
	// Note: Password verification already done above with constant-time comparison
	return authenticateSite(request, context.env, returnUrl)
}

export default function SiteLogin() {
	const [searchParams] = useSearchParams()
	const { t } = useTranslation('routes')
	const error = searchParams.get('error')
	const returnUrl = searchParams.get('return-url')

	return (
		<div className="grid h-full gap-4 place-content-center">
			<h1 className="text-3xl font-bold">{t('siteLogin.title')}</h1>
			<p className="text-sm text-gray-600">{t('siteLogin.description')}</p>
			<Form className="grid gap-4" method="post">
				<div className="grid gap-3">
					<label htmlFor="password">{t('siteLogin.passwordLabel')}</label>
					<Input
						autoComplete="current-password"
						autoFocus
						required
						type="password"
						id="password"
						name="password"
						aria-invalid={error === 'invalid'}
						aria-describedby={
							error === 'invalid' ? 'password-error' : undefined
						}
					/>
					{error === 'invalid' && (
						<p id="password-error" className="text-sm text-red-600">
							{t('siteLogin.incorrectPassword')}
						</p>
					)}
				</div>
				{returnUrl && (
					<input type="hidden" name="return-url" value={returnUrl} />
				)}
				<Button className="w-full" type="submit">
					{t('siteLogin.enterSite')}
				</Button>
			</Form>
		</div>
	)
}
