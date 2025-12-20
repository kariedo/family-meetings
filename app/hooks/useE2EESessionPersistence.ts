import { useCallback, useEffect, useState } from 'react'
import { useSessionStorage } from 'react-use'

interface E2EESessionData {
	previousWebSocketId?: string
	e2eeGroupActive: boolean
	wasFirstUser: boolean
	lastE2EESafetyNumber?: string
	sessionStartTime: number
	lastRecoveryAttempt?: number
	recoveryAttempts: number
}

const SESSION_KEY_PREFIX = 'e2ee-session-'

export function useE2EESessionPersistence(roomName: string) {
	// Use react-use's useSessionStorage with SSR safety like useRecentRooms
	const [sessionData, setSessionData] = useSessionStorage<E2EESessionData>(
		`${SESSION_KEY_PREFIX}${roomName}`,
		{
			e2eeGroupActive: false,
			wasFirstUser: false,
			sessionStartTime: Date.now(),
			recoveryAttempts: 0,
		}
	)

	// Track hydration to prevent SSR mismatches
	const [isHydrated, setIsHydrated] = useState(false)

	useEffect(() => {
		setIsHydrated(true)
	}, [])

	// Detect session type based on sessionStorage vs React state
	const sessionType = isHydrated
		? (() => {
				if (!sessionData?.previousWebSocketId) {
					return 'fresh-session' // No previous WebSocket ID stored
				}
				// If we have sessionData but this is a new React component tree,
				// it indicates a page refresh
				return 'page-refresh'
			})()
		: 'loading'

	const updateSession = useCallback(
		(updates: Partial<E2EESessionData>) => {
			if (!isHydrated) return

			try {
				const currentData = sessionData || {
					e2eeGroupActive: false,
					wasFirstUser: false,
					sessionStartTime: Date.now(),
					recoveryAttempts: 0,
				}
				setSessionData({ ...currentData, ...updates })
			} catch (error) {
				// Privacy mode or storage quota exceeded - silently fail
				console.warn('Failed to update E2EE session data:', error)
			}
		},
		[isHydrated, setSessionData]
	)

	const clearSession = useCallback(() => {
		try {
			setSessionData({
				e2eeGroupActive: false,
				wasFirstUser: false,
				sessionStartTime: Date.now(),
				recoveryAttempts: 0,
			})
		} catch (error) {
			console.warn('Failed to clear E2EE session data:', error)
		}
	}, [setSessionData])

	const recordWebSocketId = useCallback(
		(websocketId: string) => {
			updateSession({
				previousWebSocketId: websocketId,
			})
		},
		[updateSession]
	)

	const recordE2EEGroupJoin = useCallback(
		(isFirstUser: boolean, safetyNumber?: string) => {
			updateSession({
				e2eeGroupActive: true,
				wasFirstUser: isFirstUser,
				lastE2EESafetyNumber: safetyNumber,
			})
		},
		[updateSession, sessionData]
	)

	const recordRecoveryAttempt = useCallback(() => {
		updateSession({
			lastRecoveryAttempt: Date.now(),
			recoveryAttempts: (sessionData?.recoveryAttempts || 0) + 1,
		})
	}, [updateSession, sessionData?.recoveryAttempts])

	const resetRecoveryAttempts = useCallback(() => {
		updateSession({
			recoveryAttempts: 0,
			lastRecoveryAttempt: undefined,
		})
	}, [updateSession])

	// Prevent hydration mismatches by only returning data after client hydration
	const safeSessionData = isHydrated ? sessionData : null

	return {
		sessionData: safeSessionData,
		sessionType,
		isHydrated,
		recordWebSocketId,
		recordE2EEGroupJoin,
		recordRecoveryAttempt,
		resetRecoveryAttempts,
		updateSession,
		clearSession,
	}
}

/**
 * Determine if this appears to be a page refresh vs other session types
 * This is critical for E2EE recovery logic
 */
export function isLikelyPageRefresh(
	sessionType: string,
	sessionData: E2EESessionData | null
): boolean {
	const result = (() => {
		if (sessionType === 'page-refresh' && sessionData) {
			// Additional validation: check if session is recent (within last 5 minutes)
			const sessionAge = Date.now() - sessionData.sessionStartTime
			const RECENT_SESSION_THRESHOLD = 5 * 60 * 1000 // 5 minutes

			return (
				sessionAge < RECENT_SESSION_THRESHOLD &&
				sessionData.e2eeGroupActive === true
			)
		}
		return false
	})()

	return result
}
