import { useEffect, useMemo, useState } from 'react'
import { useE2EESessionPersistence } from './useE2EESessionPersistence'

interface ConnectionState {
	currentId: string
	previousId?: string
	reconnectionCount: number
	lastConnectedAt: number
	isReconnection: boolean
	isPageRefresh: boolean
	sessionType:
		| 'fresh-session'
		| 'page-refresh'
		| 'network-reconnection'
		| 'loading'
}

/**
 * Tracks WebSocket connection state changes to detect reconnections and page refreshes
 * This is critical for E2EE because websocket ID changes trigger different recovery flows
 */
export function useConnectionStateTracking(
	websocketId: string,
	roomName: string
): ConnectionState {
	const { sessionData, sessionType, isHydrated, recordWebSocketId } =
		useE2EESessionPersistence(roomName)

	const [connectionState, setConnectionState] = useState<ConnectionState>(
		() => ({
			currentId: websocketId,
			previousId: undefined,
			reconnectionCount: 0,
			lastConnectedAt: Date.now(),
			isReconnection: false,
			isPageRefresh: false,
			sessionType: 'loading',
		})
	)

	// Enhanced reconnection detection that distinguishes page refresh from network reconnection
	const detectedState = useMemo(() => {
		if (!isHydrated) {
			return {
				isReconnection: false,
				isPageRefresh: false,
				sessionType: 'loading' as const,
			}
		}

		// Network reconnection: WebSocket ID changed within same React session
		const isNetworkReconnection =
			connectionState.previousId !== undefined &&
			connectionState.previousId !== websocketId

		// Page refresh: New React session but sessionStorage persists
		// Trust sessionType even if e2eeGroupActive is false (might be from old build)
		// The E2EE recovery logic will check IndexedDB for actual group state
		if (sessionType === 'page-refresh') {
			return {
				isReconnection: false,
				isPageRefresh: true,
				sessionType: 'page-refresh' as const,
			}
		}

		if (isNetworkReconnection) {
			return {
				isReconnection: true,
				isPageRefresh: false,
				sessionType: 'network-reconnection' as const,
			}
		}

		return {
			isReconnection: false,
			isPageRefresh: false,
			sessionType: sessionType as 'fresh-session' | 'loading',
		}
	}, [isHydrated, sessionType, connectionState.previousId, websocketId])

	// Record WebSocket ID on initial mount (for page refresh detection)
	// IMPORTANT: Wait for isHydrated before recording to ensure sessionStorage is ready
	useEffect(() => {
		if (!isHydrated) {
			console.log(
				'[E2EE Debug] Waiting for hydration before recording WebSocket ID'
			)
			return
		}
		console.log(
			'[E2EE Debug] Recording WebSocket ID on mount:',
			websocketId,
			'isHydrated:',
			isHydrated
		)
		recordWebSocketId(websocketId)
	}, [isHydrated, websocketId, recordWebSocketId])

	useEffect(() => {
		if (websocketId !== connectionState.currentId) {
			// WebSocket ID changed - update state and record for session tracking
			console.log('Connection ID changed:', {
				previousId: connectionState.currentId,
				newId: websocketId,
				sessionType: detectedState.sessionType,
				reconnectionCount:
					connectionState.reconnectionCount +
					(detectedState.isReconnection ? 1 : 0),
			})

			// Record the new WebSocket ID for session persistence
			console.log('[E2EE Debug] Recording WebSocket ID on change:', websocketId)
			recordWebSocketId(websocketId)

			setConnectionState((prev) => ({
				currentId: websocketId,
				previousId: prev.currentId,
				reconnectionCount:
					prev.reconnectionCount + (detectedState.isReconnection ? 1 : 0),
				lastConnectedAt: Date.now(),
				isReconnection: detectedState.isReconnection,
				isPageRefresh: detectedState.isPageRefresh,
				sessionType: detectedState.sessionType,
			}))
		} else {
			// Update state flags without changing IDs
			setConnectionState((prev) => ({
				...prev,
				isReconnection: detectedState.isReconnection,
				isPageRefresh: detectedState.isPageRefresh,
				sessionType: detectedState.sessionType,
			}))
		}
	}, [
		websocketId,
		connectionState.currentId,
		detectedState.isReconnection,
		detectedState.isPageRefresh,
		detectedState.sessionType,
		recordWebSocketId,
	])

	return connectionState
}

/**
 * Creates a stable identifier for E2EE operations that persists across reconnections
 * Uses the initial connection ID to maintain consistency
 */
export function useStableE2EEIdentifier(
	connectionState: ConnectionState
): string {
	const [stableId] = useState(() => {
		// Use the first connection ID as our stable identifier
		// This ensures E2EE state can be preserved across reconnections
		return connectionState.currentId
	})

	return stableId
}
