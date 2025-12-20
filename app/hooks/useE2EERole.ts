import { useEffect, useState } from 'react'
import { e2eeSessionTracker } from '~/utils/e2ee-session-tracker'
import type { useE2EESessionPersistence } from './useE2EESessionPersistence'
import type useRoom from './useRoom'

type E2EERole = 'first-user' | 'joining-user' | 'uncertain'

interface E2EERoleState {
	role: E2EERole
	confidence: 'high' | 'medium' | 'low'
	reason: string
}

/**
 * Smart E2EE role detection that combines multiple data sources
 * to reliably determine if user should create or join E2EE group
 */
export function useE2EERole(
	room: ReturnType<typeof useRoom>,
	sessionData: ReturnType<typeof useE2EESessionPersistence>['sessionData'],
	isPageRefresh: boolean
): E2EERoleState {
	const [roleState, setRoleState] = useState<E2EERoleState>({
		role: 'uncertain',
		confidence: 'low',
		reason: 'Waiting for room state synchronization',
	})

	useEffect(() => {
		const determineRole = async () => {
			try {
				const roomName = window.location.pathname.split('/').pop() || 'unknown'

				// Multi-factor role determination logic
				if (isPageRefresh && sessionData) {
					// Page refresh scenario - use persistent session data
					const storedSessionState = await e2eeSessionTracker.getSessionState(
						roomName,
						room.websocket.id
					)

					if (storedSessionState?.isGroupCreator) {
						setRoleState({
							role: 'first-user',
							confidence: 'high',
							reason: 'User was E2EE group creator in previous session',
						})
						return
					}

					if (storedSessionState?.groupId) {
						setRoleState({
							role: 'joining-user',
							confidence: 'high',
							reason: 'User was E2EE group member in previous session',
						})
						return
					}

					if (sessionData.wasFirstUser) {
						setRoleState({
							role: 'first-user',
							confidence: 'medium',
							reason: 'Session storage indicates user was first user',
						})
						return
					}

					if (sessionData.e2eeGroupActive) {
						setRoleState({
							role: 'joining-user',
							confidence: 'medium',
							reason: 'Session storage indicates E2EE was active',
						})
						return
					}
				}

				// Fresh session or network reconnection - use current room state
				const otherUsers = room.otherUsers
				const hasOtherActiveUsers = otherUsers.length > 0

				if (!hasOtherActiveUsers) {
					setRoleState({
						role: 'first-user',
						confidence: 'high',
						reason: 'No other users in room - create E2EE group',
					})
					return
				}

				// Check if there's already an active E2EE group in the room
				const groupMetadata =
					await e2eeSessionTracker.getGroupMetadata(roomName)

				if (groupMetadata && groupMetadata.participants.length > 0) {
					const groupAge = Date.now() - groupMetadata.lastActivity
					const GROUP_STALE_THRESHOLD = 5 * 60 * 1000 // 5 minutes

					if (groupAge < GROUP_STALE_THRESHOLD) {
						setRoleState({
							role: 'joining-user',
							confidence: 'high',
							reason: 'Active E2EE group found in room metadata',
						})
						return
					} else {
						setRoleState({
							role: 'first-user',
							confidence: 'medium',
							reason: 'E2EE group metadata found but appears stale',
						})
						return
					}
				}

				// Default fallback based on current room state with timeout
				// This handles timing issues where room state hasn't fully synchronized
				setRoleState({
					role: hasOtherActiveUsers ? 'joining-user' : 'first-user',
					confidence: 'low',
					reason: `Based on current room state: ${otherUsers.length} other users`,
				})

				// Add a timeout fallback for uncertain cases
				setTimeout(() => {
					setRoleState((prev) => {
						if (prev.confidence === 'low') {
							return {
								role: 'first-user',
								confidence: 'medium',
								reason: 'Timeout reached - defaulting to group creator role',
							}
						}
						return prev
					})
				}, 3000)
			} catch (error) {
				console.error('Failed to determine E2EE role:', error)
				setRoleState({
					role: 'first-user',
					confidence: 'low',
					reason: 'Error occurred - defaulting to group creator',
				})
			}
		}

		determineRole()
	}, [room.otherUsers, room.websocket.id, sessionData, isPageRefresh])

	return roleState
}

/**
 * Helper hook that provides a boolean firstUser value for backward compatibility
 */
export function useE2EEFirstUserDetection(
	room: ReturnType<typeof useRoom>,
	sessionData: ReturnType<typeof useE2EESessionPersistence>['sessionData'],
	isPageRefresh: boolean
): {
	firstUser: boolean
	roleConfidence: 'high' | 'medium' | 'low'
	roleReason: string
	isRoleUncertain: boolean
} {
	const roleState = useE2EERole(room, sessionData, isPageRefresh)

	return {
		firstUser: roleState.role === 'first-user',
		roleConfidence: roleState.confidence,
		roleReason: roleState.reason,
		isRoleUncertain: roleState.role === 'uncertain',
	}
}
