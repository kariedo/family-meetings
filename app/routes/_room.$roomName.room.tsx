import type { LoaderFunctionArgs } from '@remix-run/cloudflare'
import { json } from '@remix-run/cloudflare'
import {
	useLoaderData,
	useNavigate,
	useParams,
	useSearchParams,
} from '@remix-run/react'
import { useEffect, useState } from 'react'
import { useMount, useWindowSize } from 'react-use'
import { ButtonLink } from '~/components/Button'
import { CameraButton } from '~/components/CameraButton'
import { CopyButton } from '~/components/CopyButton'
import { E2EERecoveryButton } from '~/components/E2EERecoveryButton'
import { HighPacketLossWarningsToast } from '~/components/HighPacketLossWarningsToast'
import { IceDisconnectedToast } from '~/components/IceDisconnectedToast'
import { LeaveRoomButton } from '~/components/LeaveRoomButton'
import { MicButton } from '~/components/MicButton'
import { ParticipantLayout } from '~/components/ParticipantLayout'
import { ParticipantsButton } from '~/components/ParticipantsMenu'
import { PresentationLayout } from '~/components/PresentationLayout'
import { PullAudioTracks } from '~/components/PullAudioTracks'
import { RaiseHandButton } from '~/components/RaiseHandButton'
import { SafetyNumberToast } from '~/components/SafetyNumberToast'
import { ScreenshareButton } from '~/components/ScreenshareButton'
import { SettingsButton } from '~/components/SettingsDialog'
import Toast, { useDispatchToast } from '~/components/Toast'
import { VideoSrcObject } from '~/components/VideoSrcObject'
import { useAutoPinForTwoParticipants } from '~/hooks/useAutoPinForTwoParticipants'
import useBroadcastStatus from '~/hooks/useBroadcastStatus'
import useIsSpeaking from '~/hooks/useIsSpeaking'
import { useOrientation } from '~/hooks/useOrientation'
import { useRoomContext } from '~/hooks/useRoomContext'
import { useShowDebugInfoShortcut } from '~/hooks/useShowDebugInfoShortcut'
import useSounds from '~/hooks/useSounds'
import useStageManager, { screenshareSuffix } from '~/hooks/useStageManager'
import { useUserJoinLeaveToasts } from '~/hooks/useUserJoinLeaveToasts'
import { dashboardLogsLink } from '~/utils/dashboardLogsLink'
import getUsername from '~/utils/getUsername.server'
import isNonNullable from '~/utils/isNonNullable'

export const loader = async ({ request, context }: LoaderFunctionArgs) => {
	const username = await getUsername(request, context.env)

	return json({
		username,
		bugReportsEnabled: Boolean(
			context.env.FEEDBACK_URL &&
				context.env.FEEDBACK_QUEUE &&
				context.env.FEEDBACK_STORAGE
		),
		disableLobbyEnforcement: context.env.DISABLE_LOBBY_ENFORCEMENT === 'true',
		mode: context.mode,
		hasDb: Boolean(context.env.DB),
		dashboardDebugLogsBaseUrl: context.env.DASHBOARD_WORKER_URL,
	})
}

export default function Room() {
	const { joined } = useRoomContext()
	const navigate = useNavigate()
	const { roomName } = useParams()
	const { mode, disableLobbyEnforcement } = useLoaderData<typeof loader>()
	const [search] = useSearchParams()

	useEffect(() => {
		if (!joined && mode !== 'development' && !disableLobbyEnforcement)
			navigate(`/${roomName}${search.size > 0 ? '?' + search.toString() : ''}`)
	}, [joined, mode, navigate, roomName, search, disableLobbyEnforcement])

	if (!joined && mode !== 'development' && !disableLobbyEnforcement) return null

	return (
		<Toast.Provider>
			<JoinedRoom />
		</Toast.Provider>
	)
}

function JoinedRoom() {
	const { hasDb, dashboardDebugLogsBaseUrl } = useLoaderData<typeof loader>()
	const {
		userMedia,
		partyTracks,
		pushedTracks,
		showDebugInfo,
		pinnedTileIds,
		room,
		e2eeSafetyNumber,
		e2eeOnJoin,
		layoutMode,
		// ADDITIONS: Get E2EE recovery state
		e2eeStatus,
		e2eeRecoveryAttempts,
		resetE2EESession,
	} = useRoomContext()
	const {
		otherUsers,
		websocket,
		identity,
		roomState: { meetingId },
	} = room

	// only want this evaluated once upon mounting
	const [firstUser] = useState(otherUsers.length === 0)

	useEffect(() => {
		e2eeOnJoin(firstUser)
	}, [e2eeOnJoin, firstUser])

	useShowDebugInfoShortcut()

	const [raisedHand, setRaisedHand] = useState(false)
	const speaking = useIsSpeaking(userMedia.audioStreamTrack)

	useMount(() => {
		if (otherUsers.length > 5) {
			userMedia.turnMicOff()
		}
	})

	useBroadcastStatus({
		userMedia,
		partyTracks,
		websocket,
		identity,
		pushedTracks,
		raisedHand,
		speaking,
	})

	useSounds(otherUsers)
	useUserJoinLeaveToasts(otherUsers)

	// Auto-pin remote participant in 2-person rooms
	useAutoPinForTwoParticipants()

	const { width } = useWindowSize()
	const orientation = useOrientation()

	// Mobile detection based on width
	// Why width check: iPhone portrait ~390px, landscape ~850px
	// Threshold 600px reliably distinguishes phone from tablet/desktop
	const isMobile = width < 600

	// Portrait-specific mobile logic
	// Why: In portrait mode on mobile, screen is narrow and tall.
	// We want to maximize remote participant visibility by hiding self-view.
	const isPortraitMobile = isMobile && orientation === 'portrait'

	const someScreenshare =
		otherUsers.some((u) => u.tracks.screenShareEnabled) ||
		Boolean(identity?.tracks.screenShareEnabled)

	// Stage limit calculation:
	// - Mobile (width < 600): Always limit to 4 participants
	//   - Self will be shown as floating PiP overlay, not in main grid
	//   - 4 slots = 4 remote participants in main grid
	//   - Why 4: Fits 2×2 grid on small screens without being too crowded
	// - Desktop (width >= 600): Use existing logic
	//   - With screenshare: 5 participants (screenshare gets more space)
	//   - Without screenshare: 9 participants (can fit more in larger viewport)
	const stageLimit = isMobile ? 4 : someScreenshare ? 5 : 9

	const { recordActivity, actorsOnStage } = useStageManager(
		otherUsers,
		stageLimit,
		identity
	)

	useEffect(() => {
		otherUsers.forEach((u) => {
			if (u.speaking || u.raisedHand) recordActivity(u)
		})
	}, [otherUsers, recordActivity])

	// On mobile, filter out self from main grid (will show as floating PiP instead)
	// Why: Maximizes screen space for remote participants while keeping self visible
	// Self's screenshare is NOT filtered (different ID: self.id_screenshare)
	const actorsForGrid = isMobile
		? actorsOnStage.filter((u) => u.id !== identity?.id)
		: actorsOnStage

	const pinnedActors = actorsForGrid.filter((u) => pinnedTileIds.includes(u.id))
	const unpinnedActors = actorsForGrid.filter(
		(u) => !pinnedTileIds.includes(u.id)
	)

	const screenshareParticipants = actorsForGrid.filter((p) =>
		p.id.endsWith(screenshareSuffix)
	)

	const primaryScreenshare = screenshareParticipants[0]

	const participantsWithoutScreenshare = actorsForGrid.filter(
		(p) => !p.id.endsWith(screenshareSuffix)
	)

	// Check if self exists for floating PiP on mobile
	const hasSelf = identity && actorsOnStage.some((u) => u.id === identity.id)

	const gridGap = 12
	const dispatchToast = useDispatchToast()

	useEffect(() => {
		if (e2eeSafetyNumber) {
			dispatchToast(
				<SafetyNumberToast safetyNumber={e2eeSafetyNumber.slice(0, 8)} />,
				{ duration: Infinity, id: 'e2ee-safety-number' }
			)
		}
	}, [e2eeSafetyNumber, dispatchToast])

	return (
		<PullAudioTracks
			audioTracks={otherUsers.map((u) => u.tracks.audio).filter(isNonNullable)}
		>
			<div className="flex flex-col h-full bg-white dark:bg-zinc-800">
				<div className="relative flex-grow bg-black isolate">
					{layoutMode === 'presentation' && primaryScreenshare ? (
						<PresentationLayout
							screenshareParticipant={primaryScreenshare}
							otherParticipants={participantsWithoutScreenshare}
							isMobile={isMobile}
							gridGap={gridGap}
						/>
					) : (
						<div
							style={{ '--gap': gridGap + 'px' } as any}
							className="absolute inset-0 flex isolate p-[--gap] gap-[--gap]"
						>
							{pinnedActors.length > 0 && (
								<div className="flex-grow-[5] overflow-hidden relative">
									<ParticipantLayout
										users={pinnedActors.filter(isNonNullable)}
										gap={gridGap}
										aspectRatio={isPortraitMobile ? '3:4' : '16:9'}
									/>
								</div>
							)}
							<div className="flex-grow overflow-hidden relative">
								<ParticipantLayout
									users={unpinnedActors.filter(isNonNullable)}
									gap={gridGap}
									aspectRatio={isPortraitMobile ? '3:4' : '4:3'}
								/>
							</div>
						</div>
					)}
					{/* Floating self-view PiP on mobile */}
					{isMobile &&
						hasSelf &&
						userMedia.videoStreamTrack &&
						layoutMode !== 'presentation' && (
							<div
								className="absolute bottom-4 right-4 z-10 rounded-xl overflow-hidden shadow-2xl bg-zinc-900"
								style={{
									width: '20vw',
									minWidth: '100px',
									maxWidth: '150px',
									aspectRatio: '3/4',
								}}
							>
								<VideoSrcObject
									className="absolute inset-0 h-full w-full object-cover -scale-x-100"
									videoTrack={userMedia.videoStreamTrack}
								/>
							</div>
						)}
					<Toast.Viewport className="absolute bottom-0 right-0" />
				</div>
				<div className="flex flex-wrap items-center justify-center gap-2 p-2 text-sm md:gap-4 md:p-5 md:text-base">
					<MicButton warnWhenSpeakingWhileMuted />
					<CameraButton />
					<ScreenshareButton />
					<RaiseHandButton
						raisedHand={raisedHand}
						onClick={() => setRaisedHand(!raisedHand)}
					/>
					{e2eeStatus === 'failed' && resetE2EESession && (
						<E2EERecoveryButton
							onResetE2EE={resetE2EESession}
							recoveryAttempts={e2eeRecoveryAttempts}
							isRecovering={false}
						/>
					)}
					<ParticipantsButton
						identity={identity}
						otherUsers={otherUsers}
						className="hidden md:block"
					></ParticipantsButton>
					<SettingsButton />
					<LeaveRoomButton
						navigateToFeedbackPage={hasDb}
						meetingId={meetingId}
					/>
					{showDebugInfo && meetingId && (
						<CopyButton contentValue={meetingId}>Meeting Id</CopyButton>
					)}
					{showDebugInfo && meetingId && dashboardDebugLogsBaseUrl && (
						<ButtonLink
							className="text-xs"
							displayType="secondary"
							to={dashboardLogsLink(dashboardDebugLogsBaseUrl, [
								{
									id: '2',
									key: 'meetingId',
									type: 'string',
									value: meetingId,
									operation: 'eq',
								},
							])}
							target="_blank"
							rel="noreferrer"
						>
							Meeting Logs
						</ButtonLink>
					)}
				</div>
			</div>
			<HighPacketLossWarningsToast />
			<IceDisconnectedToast />
		</PullAudioTracks>
	)
}
