import { useCallback, useEffect, useState } from 'react'
import { useLocalStorage } from 'react-use'

interface RecentRoom {
	roomName: string
	joinedAt: number // timestamp when user actually joined room
	displayName?: string // for future custom room names vs auto-generated IDs
}

const RECENT_ROOM_KEY = 'recent-room'
const EXPIRY_HOURS = 24

export function useRecentRooms() {
	// SSR-safe localStorage usage with react-use
	const [storedRoom, setStoredRoom] = useLocalStorage<RecentRoom | null>(
		RECENT_ROOM_KEY,
		null
	)

	// Track hydration to prevent SSR mismatches
	const [isHydrated, setIsHydrated] = useState(false)

	useEffect(() => {
		setIsHydrated(true)
	}, [])

	// Clean expired rooms on load
	useEffect(() => {
		if (!isHydrated || !storedRoom) return

		const isExpired =
			Date.now() - storedRoom.joinedAt > EXPIRY_HOURS * 60 * 60 * 1000
		if (isExpired) {
			setStoredRoom(null)
		}
	}, [isHydrated, storedRoom, setStoredRoom])

	const saveRecentRoom = useCallback(
		(roomName: string) => {
			try {
				// Only save when user actually joins, not just visits lobby
				// Store with current timestamp and detect auto-generated vs custom names
				const recentRoom: RecentRoom = {
					roomName,
					joinedAt: Date.now(),
					displayName:
						roomName.length === 8 && /^[a-zA-Z0-9]{8}$/.test(roomName)
							? undefined // Auto-generated ID - show generic text
							: roomName, // Custom name - show actual name
				}
				setStoredRoom(recentRoom)
			} catch (error) {
				// Privacy mode or storage quota exceeded - silently fail
				// Feature becomes unavailable but app continues working
				console.warn('Failed to save recent room:', error)
			}
		},
		[setStoredRoom]
	)

	const clearRecentRoom = useCallback(() => {
		try {
			setStoredRoom(null)
		} catch (error) {
			console.warn('Failed to clear recent room:', error)
		}
	}, [setStoredRoom])

	// Prevent hydration mismatches by only returning data after client hydration
	const recentRoom = isHydrated ? storedRoom : null

	return {
		recentRoom,
		saveRecentRoom,
		clearRecentRoom,
		isHydrated, // Export for components to handle loading states
	}
}
