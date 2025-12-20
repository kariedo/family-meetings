import { VisuallyHidden } from '@radix-ui/react-visually-hidden'
import type { LoaderFunctionArgs } from '@remix-run/cloudflare'
import { json } from '@remix-run/cloudflare'
import { useNavigate, useParams, useSearchParams } from '@remix-run/react'
import { useObservableAsValue } from 'partytracks/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import invariant from 'tiny-invariant'
import { AudioIndicator } from '~/components/AudioIndicator'
import { Button } from '~/components/Button'
import { CameraButton } from '~/components/CameraButton'
import { CopyButton } from '~/components/CopyButton'
import { Disclaimer } from '~/components/Disclaimer'
import { Icon } from '~/components/Icon/Icon'
import { MicButton } from '~/components/MicButton'

import { SelfView } from '~/components/SelfView'
import { SettingsButton } from '~/components/SettingsDialog'
import { Spinner } from '~/components/Spinner'
import { Tooltip } from '~/components/Tooltip'
import { useRecentRooms } from '~/hooks/useRecentRooms'
import { useRoomContext } from '~/hooks/useRoomContext'
import { useRoomUrl } from '~/hooks/useRoomUrl'
import getUsername from '~/utils/getUsername.server'

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
	const username = await getUsername(request, context.env)
	invariant(username)
	return json({ username, callsAppId: context.env.CALLS_APP_ID })
}

let refreshCheckDone = false
function trackRefreshes() {
	if (refreshCheckDone) return
	if (typeof document === 'undefined') return

	const key = `previously loaded`
	const initialValue = sessionStorage.getItem(key)
	const refreshed = initialValue !== null
	sessionStorage.setItem(key, Date.now().toString())

	if (refreshed) {
		fetch(`/api/reportRefresh`, {
			method: 'POST',
		})
	}

	refreshCheckDone = true
}

export default function Lobby() {
	const { roomName } = useParams()
	const navigate = useNavigate()
	const { t } = useTranslation('routes')
	const { setJoined, userMedia, room, partyTracks, retryConnection } =
		useRoomContext()
	const { videoStreamTrack, audioStreamTrack, audioEnabled } = userMedia
	const { saveRecentRoom } = useRecentRooms()
	const session = useObservableAsValue(partyTracks.session$)
	const sessionError = useObservableAsValue(partyTracks.sessionError$)
	const [sessionTimeout, setSessionTimeout] = useState(false)
	trackRefreshes()

	// Add timeout logic for session establishment
	useEffect(() => {
		if (session?.sessionId) {
			setSessionTimeout(false) // Clear timeout on success
			return
		}

		// Set 30-second timeout for session establishment
		const timer = setTimeout(() => {
			if (!session?.sessionId && !sessionError) {
				setSessionTimeout(true)
			}
		}, 30000)

		return () => clearTimeout(timer)
	}, [session?.sessionId, sessionError])

	// Add detailed session state logging
	useEffect(() => {
		const logSessionState = () => {
			console.log('Session Debug Info:', {
				hasSession: !!session,
				sessionId: session?.sessionId,
				hasError: !!sessionError,
				error: sessionError,
				timeout: sessionTimeout,
				timestamp: new Date().toISOString(),
				userAgent: navigator.userAgent,
				room: roomName,
			})
		}

		// Log state changes
		logSessionState()
	}, [session, sessionError, sessionTimeout, roomName])

	const joinedUsers = room.otherUsers.length + 1

	const roomUrl = useRoomUrl()

	const [params] = useSearchParams()

	// Enhanced error message helper
	const getErrorMessage = (error: string) => {
		// Parse common Cloudflare Calls errors
		if (error.includes('timeout')) {
			return {
				title: t('errors.connection.timeout'),
				description:
					'The server took too long to respond. This may be a network issue.',
				action: 'Check your internet connection and try again.',
			}
		}
		if (error.includes('unauthorized') || error.includes('401')) {
			return {
				title: t('errors.connection.authError'),
				description: 'Unable to authenticate with the video service.',
				action: 'Try refreshing the page.',
			}
		}
		if (error.includes('rate limit') || error.includes('429')) {
			return {
				title: t('errors.connection.tooManyAttempts'),
				description: 'Please wait a moment before trying again.',
				action: 'Wait 30 seconds, then retry.',
			}
		}
		// Default error message
		return {
			title: t('errors.connection.failed'),
			description: error,
			action: 'Try again or refresh the page.',
		}
	}

	return (
		<div className="flex flex-col items-center justify-center h-full p-4">
			<div className="flex-1"></div>
			<div className="space-y-6 w-full sm:w-[85vw] md:w-[75vw] lg:w-[70vw] max-w-5xl">
				<div>
					<h1 className="text-3xl font-bold">{roomName}</h1>
					<p className="text-sm text-zinc-500 dark:text-zinc-400">
						{t('roomLobby.userCount', { count: joinedUsers })}{' '}
					</p>
				</div>
				<div className="relative">
					<SelfView
						className="aspect-[16/9] w-full rounded-lg overflow-hidden shadow-lg"
						videoTrack={videoStreamTrack}
					/>

					<div className="absolute left-3 top-3">
						{!sessionError && !session?.sessionId ? (
							<Spinner className="text-zinc-100" />
						) : (
							audioStreamTrack && (
								<>
									{audioEnabled ? (
										<AudioIndicator audioTrack={audioStreamTrack} />
									) : (
										<Tooltip content="Mic is turned off">
											<div className="text-white indication-shadow">
												<Icon type="micOff" />
												<VisuallyHidden>Mic is turned off</VisuallyHidden>
											</div>
										</Tooltip>
									)}
								</>
							)
						)}
					</div>
				</div>
				{sessionError &&
					(() => {
						const errorInfo = getErrorMessage(sessionError)
						return (
							<div className="p-3 rounded-md text-sm text-zinc-800 bg-red-200 dark:text-zinc-200 dark:bg-red-700">
								<div className="flex justify-between items-start">
									<div>
										<p className="font-medium">{errorInfo.title}</p>
										<p className="text-xs mt-1">{errorInfo.description}</p>
										<p className="text-xs mt-2 text-zinc-600 dark:text-zinc-400">
											{errorInfo.action}
										</p>
									</div>
									<Button
										displayType="secondary"
										className="ml-3"
										onClick={retryConnection}
									>
										{t('common:actions.retry', { ns: 'common' })}
									</Button>
								</div>
							</div>
						)
					})()}
				{sessionTimeout && !sessionError && (
					<div className="p-3 rounded-md text-sm text-amber-800 bg-amber-200 dark:text-amber-200 dark:bg-amber-700">
						<div className="flex justify-between items-start">
							<div>
								<p className="font-medium">
									Connection Taking Longer Than Expected
								</p>
								<p className="text-xs mt-1">This may be a network issue</p>
							</div>
							<Button
								displayType="secondary"
								className="ml-3"
								onClick={() => {
									setSessionTimeout(false)
									retryConnection()
								}}
							>
								{t('common:actions.tryAgain', { ns: 'common' })}
							</Button>
						</div>
					</div>
				)}
				{(userMedia.audioUnavailableReason ||
					userMedia.videoUnavailableReason) && (
					<div className="p-3 rounded-md text-sm text-zinc-800 bg-zinc-200 dark:text-zinc-200 dark:bg-zinc-700">
						{userMedia.audioUnavailableReason === 'NotAllowedError' &&
							userMedia.videoUnavailableReason === undefined && (
								<p>{t('errors.permissions.micDenied')}</p>
							)}
						{userMedia.videoUnavailableReason === 'NotAllowedError' &&
							userMedia.audioUnavailableReason === undefined && (
								<p>{t('errors.permissions.cameraDenied')}</p>
							)}
						{userMedia.audioUnavailableReason === 'NotAllowedError' &&
							userMedia.videoUnavailableReason === 'NotAllowedError' && (
								<p>{t('errors.permissions.bothDenied')}</p>
							)}
						{userMedia.audioUnavailableReason === 'NotAllowedError' && (
							<p>{t('errors.permissions.enableAndReload')}</p>
						)}
						{userMedia.audioUnavailableReason === 'DevicesExhaustedError' && (
							<p>No working microphone found.</p>
						)}
						{userMedia.videoUnavailableReason === 'DevicesExhaustedError' && (
							<p>No working webcam found.</p>
						)}
						{userMedia.audioUnavailableReason === 'UnknownError' && (
							<p>Unknown microphone error.</p>
						)}
						{userMedia.videoUnavailableReason === 'UnknownError' && (
							<p>Unknown webcam error.</p>
						)}
					</div>
				)}
				<div className="flex gap-4 text-sm justify-center">
					<Button
						onClick={() => {
							setJoined(true)

							// Save to recent rooms BEFORE navigation to ensure persistence
							// Track that user actually joined this room
							if (roomName) {
								saveRecentRoom(roomName)
							}

							// we navigate here with javascript instead of an a
							// tag because we don't want it to be possible to join
							// the room without the JS having loaded
							navigate(
								'room' + (params.size > 0 ? '?' + params.toString() : '')
							)
						}}
						disabled={!session?.sessionId}
					>
						{t('common:actions.join', { ns: 'common' })}
					</Button>
					<MicButton />
					<CameraButton />
					<SettingsButton />
					<Tooltip content={t('common:actions.copyUrl', { ns: 'common' })}>
						<CopyButton contentValue={roomUrl}></CopyButton>
					</Tooltip>
				</div>
			</div>
			<div className="flex flex-col justify-end flex-1">
				<Disclaimer className="pt-6" />
			</div>
		</div>
	)
}
