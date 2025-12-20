import { useOutletContext } from '@remix-run/react'
import type { PartyTracks } from 'partytracks/client'
import type { Dispatch, SetStateAction } from 'react'
import type { UserMedia } from '~/hooks/useUserMedia'
import type useRoom from './useRoom'
import type { useRoomHistory } from './useRoomHistory'

export type RoomContextType = {
	traceLink?: string
	feedbackEnabled: boolean
	userDirectoryUrl?: string
	joined: boolean
	setJoined: Dispatch<SetStateAction<boolean>>
	layoutMode: 'grid' | 'presentation'
	pinnedTileIds: string[]
	setPinnedTileIds: Dispatch<SetStateAction<string[]>>
	showDebugInfo: boolean
	setShowDebugInfo: Dispatch<SetStateAction<boolean>>
	audioOnlyMode: boolean
	setAudioOnlyMode: Dispatch<SetStateAction<boolean>>
	dataSaverMode: boolean
	setDataSaverMode: Dispatch<SetStateAction<boolean>>
	userMedia: UserMedia
	partyTracks: PartyTracks
	iceConnectionState: RTCIceConnectionState
	room: ReturnType<typeof useRoom>
	roomHistory: ReturnType<typeof useRoomHistory>
	simulcastEnabled: boolean
	e2eeSafetyNumber?: string
	e2eeOnJoin: (firstUser: boolean) => void
	e2eeJoinState?: 'waiting' | 'joining' | 'joined' | 'error'
	// E2EE recovery state and controls
	// WHY NEEDED: Components need access to trigger manual recovery
	// WHAT THEY DO:
	//   - e2eeStatus: Shows current encryption state ('failed' triggers recovery UI)
	//   - e2eeRecoveryAttempts: Shows how many times recovery was attempted
	//   - resetE2EESession: Function to manually reset and rejoin E2EE group
	e2eeStatus?: 'active' | 'recovering' | 'failed' | 'disabled'
	e2eeRecoveryAttempts?: number
	resetE2EESession?: () => Promise<void>
	pushedTracks: {
		video?: string
		audio?: string
		screenshare?: string
	}
	retryConnection: () => void
}

export function useRoomContext() {
	return useOutletContext<RoomContextType>()
}
