import { commitSession, getSession } from '~/session'
import type { Env } from '~/types/Env'
import { ACCESS_AUTHENTICATED_USER_EMAIL_HEADER } from './constants'
import { safeRedirect } from './safeReturnUrl'

export async function setUsername(
	username: string,
	request: Request,
	env: Env,
	returnUrl: string = '/'
) {
	const session = await getSession(request.headers.get('Cookie'), env)
	session.set('username', username)
	throw safeRedirect(returnUrl, {
		headers: {
			'Set-Cookie': await commitSession(session, env),
		},
	})
}

/**
 * Utility for getting the username. In prod, this basically
 * just consists of getting the Cf-Access-Authenticated-User-Email
 * header, but in dev we allow manually setting this via the
 * username query param.
 */
export default async function getUsername(request: Request, env?: Env) {
	const accessUsername = request.headers.get(
		ACCESS_AUTHENTICATED_USER_EMAIL_HEADER
	)
	if (accessUsername) return accessUsername

	// Need env to read session securely
	if (!env) {
		console.warn('getUsername called without env - session reading will fail')
		return null
	}

	const session = await getSession(request.headers.get('Cookie'), env)
	const sessionUsername = session.get('username')
	if (typeof sessionUsername === 'string') return sessionUsername

	return null
}
