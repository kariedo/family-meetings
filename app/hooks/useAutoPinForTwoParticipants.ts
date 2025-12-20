import { useEffect, useMemo, useRef } from 'react'
import { useRoomContext } from './useRoomContext'

/**
 * Automatically pins the remote participant when exactly 2 people are in room.
 * Works with existing pinnedTileIds state and stage manager.
 *
 * Why: Leverages existing pin infrastructure without breaking changes.
 * What: Monitors participant count and auto-manages pins accordingly.
 */
export function useAutoPinForTwoParticipants() {
	const { pinnedTileIds, setPinnedTileIds, room } = useRoomContext()
	const { otherUsers } = room

	// Only count users who have actually joined (not just connected)
	const joinedOtherUsers = useMemo(
		() => otherUsers.filter((u) => u.joined),
		[otherUsers]
	)

	// Track which pins were created by auto-pin (store in ref to persist)
	const autoPinRef = useRef<string | null>(null)

	useEffect(() => {
		if (joinedOtherUsers.length === 1) {
			// Exactly 2 participants: auto-pin the remote user if not already pinned
			const remoteUserId = joinedOtherUsers[0].id

			// Don't auto-pin screenshares (stage manager handles those)
			if (
				!remoteUserId.endsWith('_screenshare') &&
				!pinnedTileIds.includes(remoteUserId)
			) {
				setPinnedTileIds((prev) => [...prev, remoteUserId])
				autoPinRef.current = remoteUserId // Track this as auto-created
			}
		} else if (joinedOtherUsers.length !== 1 && autoPinRef.current) {
			// 3+ participants: remove auto-pin but preserve manual pins and screenshare pins
			const autoPinId = autoPinRef.current
			setPinnedTileIds((prev) =>
				prev.filter(
					(id) => id !== autoPinId || id.endsWith('_screenshare') // Keep screenshare pins
				)
			)
			autoPinRef.current = null
		}
	}, [
		joinedOtherUsers.length,
		joinedOtherUsers[0]?.id,
		pinnedTileIds,
		setPinnedTileIds,
	])

	// Return whether auto-pin is currently active for UI feedback
	return {
		isAutoPinActive:
			joinedOtherUsers.length === 1 && autoPinRef.current !== null,
	}
}
