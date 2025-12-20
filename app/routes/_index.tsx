import type { ActionFunction, LoaderFunctionArgs } from '@remix-run/cloudflare'
import { json } from '@remix-run/cloudflare'
import { Form, useLoaderData, useNavigate } from '@remix-run/react'
import { nanoid } from 'nanoid'
import { useTranslation } from 'react-i18next'
import invariant from 'tiny-invariant'
import { Button, ButtonLink } from '~/components/Button'
import { Disclaimer } from '~/components/Disclaimer'
import { Input } from '~/components/Input'
import { Label } from '~/components/Label'
import { useRecentRooms } from '~/hooks/useRecentRooms'
import { useUserMetadata } from '~/hooks/useUserMetadata'
import { ACCESS_AUTHENTICATED_USER_EMAIL_HEADER } from '~/utils/constants'
import getUsername from '~/utils/getUsername.server'
import { safeRedirect } from '~/utils/safeReturnUrl'

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
	const directoryUrl = context.USER_DIRECTORY_URL
	const username = await getUsername(request, context.env)
	invariant(username)
	const usedAccess = request.headers.has(ACCESS_AUTHENTICATED_USER_EMAIL_HEADER)
	return json({ username, usedAccess, directoryUrl })
}

export const action: ActionFunction = async ({ request }) => {
	const room = (await request.formData()).get('room')
	invariant(typeof room === 'string')

	// SECURITY FIX: Use safeRedirect to prevent open redirect vulnerability
	// Why: User-controlled room name could be malicious URL like:
	// - "javascript:alert(1)" - executes code
	// - "//evil.com/phishing" - redirects to external site
	// - "https://fake-login.com" - phishing attack
	// safeRedirect() blocks these and only allows relative paths
	const roomPath = '/' + room.replace(/ /g, '-')
	return safeRedirect(roomPath)
}

export default function Index() {
	const { username, usedAccess } = useLoaderData<typeof loader>()
	const navigate = useNavigate()
	const { data } = useUserMetadata(username)
	const { recentRoom, clearRecentRoom, isHydrated } = useRecentRooms()
	const { t } = useTranslation('routes')

	const handleJoinBack = () => {
		// Navigate directly to room (skip lobby since they were just there)
		// DON'T clear recent room - let the user rejoin the same room multiple times
		// The room will be updated with new timestamp when they join again
		if (recentRoom) {
			const roomName = recentRoom.roomName
			navigate(`/${roomName}/room`)
		}
	}

	const getJoinBackButtonText = () => {
		// Show generic text for auto-generated IDs as requested
		// "Recent Room" for 8-char IDs, actual name for custom names
		if (!recentRoom) return ''

		return recentRoom.displayName
			? t('index.joinBack', { roomName: recentRoom.displayName })
			: t('index.joinBackRecent')
	}

	return (
		<div className="flex flex-col items-center justify-center h-full p-4 mx-auto">
			<div className="flex-1"></div>
			<div className="space-y-6 sm:min-w-96">
				<div>
					<h1 className="text-3xl font-bold">{t('index.title')}</h1>
					<div className="flex items-center justify-between gap-3">
						<p className="text-sm text-zinc-500 dark:text-zinc-400">
							{t('index.userLoggedInAs', { displayName: data?.displayName })}
						</p>
						{!usedAccess && (
							<a
								className="block text-sm underline text-zinc-500 hover:text-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-200"
								href="/set-username"
							>
								{t('common:actions.change', { ns: 'common' })}
							</a>
						)}
					</div>
				</div>

				<div className="space-y-3">
					{/* Buttons side-by-side when JOIN BACK is available */}
					{isHydrated && recentRoom ? (
						<div className="flex gap-3">
							{/* JOIN BACK button - appears FIRST when available */}
							<Button
								displayType="success"
								className="text-sm flex-1"
								onClick={handleJoinBack}
							>
								{getJoinBackButtonText()}
							</Button>

							{/* NEW ROOM button - appears second, side-by-side with centered text */}
							<ButtonLink
								to="/new"
								className="text-sm flex-1 text-center flex items-center justify-center"
								onClick={(e) => {
									// We shouldn't need a whole server visit to start a new room,
									// so let's just do a redirect here
									e.preventDefault()
									navigate(`/${nanoid(8)}`)
									// if someone clicks the link to create a new room
									// before the js has loaded then we'll use a server side redirect
									// (in new.tsx) to send the user to a new room
								}}
							>
								{t('index.newRoom')}
							</ButtonLink>
						</div>
					) : (
						/* NEW ROOM button - full width when no recent room */
						<ButtonLink
							to="/new"
							className="text-sm w-full"
							onClick={(e) => {
								// We shouldn't need a whole server visit to start a new room,
								// so let's just do a redirect here
								e.preventDefault()
								navigate(`/${nanoid(8)}`)
								// if someone clicks the link to create a new room
								// before the js has loaded then we'll use a server side redirect
								// (in new.tsx) to send the user to a new room
							}}
						>
							{t('index.newRoom')}
						</ButtonLink>
					)}
				</div>
				<details className="cursor-pointer">
					<summary className="text-zinc-500 dark:text-zinc-400">
						{t('index.orJoinRoom')}
					</summary>
					<Form
						className="grid items-end gap-4 grid-cols-[1fr_auto] w-full pt-4"
						method="post"
					>
						<div className="space-y-2">
							<Label htmlFor="room">
								{t('common:labels.roomName', { ns: 'common' })}
							</Label>
							<Input name="room" id="room" required />
						</div>
						<Button className="text-xs" type="submit" displayType="secondary">
							{t('common:actions.join', { ns: 'common' })}
						</Button>
					</Form>
				</details>
			</div>
			<div className="flex flex-col justify-end flex-1">
				<Disclaimer className="pt-6" />
			</div>
		</div>
	)
}
