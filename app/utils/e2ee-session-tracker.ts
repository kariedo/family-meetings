/**
 * E2EE Session Tracker
 *
 * Tracks E2EE session metadata at JavaScript level to bridge the gap
 * until Rust state serialization is implemented. This provides persistent
 * tracking of group membership, user roles, and recovery status.
 */

interface E2EESessionState {
	roomName: string
	userId: string // Stable user ID (NOT WebSocket ID)
	groupId: string // Persistent group identifier
	isGroupCreator: boolean
	safetyNumber?: string
	joinedAt: number
	lastValidationTime: number
	recoveryAttempts: number
	lastRecoveryAttempt?: number
	sessionStartTime: number
}

interface E2EEGroupMetadata {
	groupId: string
	createdAt: number
	createdBy: string
	participants: string[]
	lastActivity: number
}

const DB_NAME = 'E2EESessionTracker'
const DB_VERSION = 1
const SESSION_STORE = 'sessions'
const GROUP_STORE = 'groups'

export class E2EESessionTracker {
	private db: IDBDatabase | null = null
	private initPromise: Promise<void>

	constructor() {
		this.initPromise = this.initDatabase()
	}

	private async initDatabase(): Promise<void> {
		return new Promise((resolve, reject) => {
			const request = indexedDB.open(DB_NAME, DB_VERSION)

			request.onerror = () => {
				console.error('Failed to open E2EE session database')
				reject(request.error)
			}

			request.onsuccess = () => {
				this.db = request.result
				resolve()
			}

			request.onupgradeneeded = () => {
				const db = request.result

				// Store for individual E2EE session states
				if (!db.objectStoreNames.contains(SESSION_STORE)) {
					const sessionStore = db.createObjectStore(SESSION_STORE, {
						keyPath: ['roomName', 'userId'],
					})
					sessionStore.createIndex('roomName', 'roomName', { unique: false })
					sessionStore.createIndex('groupId', 'groupId', { unique: false })
				}

				// Store for E2EE group metadata
				if (!db.objectStoreNames.contains(GROUP_STORE)) {
					const groupStore = db.createObjectStore(GROUP_STORE, {
						keyPath: 'groupId',
					})
					groupStore.createIndex('roomName', 'roomName', { unique: false })
				}
			}
		})
	}

	private async ensureDatabase(): Promise<IDBDatabase> {
		await this.initPromise
		if (!this.db) {
			throw new Error('Database not initialized')
		}
		return this.db
	}

	/**
	 * Store E2EE session state for a user in a room
	 */
	async storeSessionState(
		roomName: string,
		userId: string,
		state: Omit<E2EESessionState, 'roomName' | 'userId'>
	): Promise<void> {
		try {
			const db = await this.ensureDatabase()
			const transaction = db.transaction([SESSION_STORE], 'readwrite')
			const store = transaction.objectStore(SESSION_STORE)

			const sessionState: E2EESessionState = {
				roomName,
				userId,
				...state,
			}

			await new Promise<void>((resolve, reject) => {
				const request = store.put(sessionState)
				request.onsuccess = () => resolve()
				request.onerror = () => reject(request.error)
			})
		} catch (error) {
			console.error('Failed to store E2EE session state:', error)
			throw error
		}
	}

	/**
	 * Retrieve E2EE session state for a user in a room
	 */
	async getSessionState(
		roomName: string,
		userId: string
	): Promise<E2EESessionState | null> {
		try {
			const db = await this.ensureDatabase()
			const transaction = db.transaction([SESSION_STORE], 'readonly')
			const store = transaction.objectStore(SESSION_STORE)

			return new Promise((resolve, reject) => {
				const request = store.get([roomName, userId])
				request.onsuccess = () => resolve(request.result || null)
				request.onerror = () => reject(request.error)
			})
		} catch (error) {
			console.error('Failed to get E2EE session state:', error)
			return null
		}
	}

	/**
	 * Store E2EE group metadata
	 */
	async storeGroupMetadata(
		roomName: string,
		metadata: E2EEGroupMetadata
	): Promise<void> {
		try {
			const db = await this.ensureDatabase()
			const transaction = db.transaction([GROUP_STORE], 'readwrite')
			const store = transaction.objectStore(GROUP_STORE)

			const groupData = {
				...metadata,
				roomName, // Add roomName for indexing
			}

			await new Promise<void>((resolve, reject) => {
				const request = store.put(groupData)
				request.onsuccess = () => resolve()
				request.onerror = () => reject(request.error)
			})
		} catch (error) {
			console.error('Failed to store E2EE group metadata:', error)
			throw error
		}
	}

	/**
	 * Get E2EE group metadata by room
	 */
	async getGroupMetadata(roomName: string): Promise<E2EEGroupMetadata | null> {
		try {
			const db = await this.ensureDatabase()
			const transaction = db.transaction([GROUP_STORE], 'readonly')
			const store = transaction.objectStore(GROUP_STORE)
			const index = store.index('roomName')

			return new Promise((resolve, reject) => {
				const request = index.get(roomName)
				request.onsuccess = () => resolve(request.result || null)
				request.onerror = () => reject(request.error)
			})
		} catch (error) {
			console.error('Failed to get E2EE group metadata:', error)
			return null
		}
	}

	/**
	 * Clear all E2EE state for a specific room
	 */
	async clearRoomState(roomName: string): Promise<void> {
		try {
			const db = await this.ensureDatabase()
			const transaction = db.transaction(
				[SESSION_STORE, GROUP_STORE],
				'readwrite'
			)

			// Clear session states
			const sessionStore = transaction.objectStore(SESSION_STORE)
			const sessionIndex = sessionStore.index('roomName')
			const sessionRequest = sessionIndex.openCursor(IDBKeyRange.only(roomName))

			sessionRequest.onsuccess = () => {
				const cursor = sessionRequest.result
				if (cursor) {
					cursor.delete()
					cursor.continue()
				}
			}

			// Clear group metadata
			const groupStore = transaction.objectStore(GROUP_STORE)
			const groupIndex = groupStore.index('roomName')
			const groupRequest = groupIndex.openCursor(IDBKeyRange.only(roomName))

			groupRequest.onsuccess = () => {
				const cursor = groupRequest.result
				if (cursor) {
					cursor.delete()
					cursor.continue()
				}
			}

			await new Promise<void>((resolve, reject) => {
				transaction.oncomplete = () => resolve()
				transaction.onerror = () => reject(transaction.error)
			})
		} catch (error) {
			console.error('Failed to clear room E2EE state:', error)
			throw error
		}
	}

	/**
	 * Clear session state for a specific user in a room
	 */
	async clearUserSession(roomName: string, userId: string): Promise<void> {
		try {
			const db = await this.ensureDatabase()
			const transaction = db.transaction([SESSION_STORE], 'readwrite')
			const store = transaction.objectStore(SESSION_STORE)

			await new Promise<void>((resolve, reject) => {
				const request = store.delete([roomName, userId])
				request.onsuccess = () => resolve()
				request.onerror = () => reject(request.error)
			})
		} catch (error) {
			console.error('Failed to clear user E2EE session:', error)
			throw error
		}
	}

	/**
	 * Get all participants in an E2EE group for a room
	 */
	async getGroupParticipants(roomName: string): Promise<string[]> {
		try {
			const groupMetadata = await this.getGroupMetadata(roomName)
			return groupMetadata?.participants || []
		} catch (error) {
			console.error('Failed to get group participants:', error)
			return []
		}
	}

	/**
	 * Record recovery attempt for a user
	 */
	async recordRecoveryAttempt(roomName: string, userId: string): Promise<void> {
		try {
			const currentState = await this.getSessionState(roomName, userId)
			if (currentState) {
				await this.storeSessionState(roomName, userId, {
					...currentState,
					recoveryAttempts: currentState.recoveryAttempts + 1,
					lastRecoveryAttempt: Date.now(),
				})
			}
		} catch (error) {
			console.error('Failed to record recovery attempt:', error)
		}
	}

	/**
	 * Reset recovery attempts for a user (call after successful recovery)
	 */
	async resetRecoveryAttempts(roomName: string, userId: string): Promise<void> {
		try {
			const currentState = await this.getSessionState(roomName, userId)
			if (currentState) {
				await this.storeSessionState(roomName, userId, {
					...currentState,
					recoveryAttempts: 0,
					lastRecoveryAttempt: undefined,
				})
			}
		} catch (error) {
			console.error('Failed to reset recovery attempts:', error)
		}
	}
}

// Singleton instance for app-wide use
export const e2eeSessionTracker = new E2EESessionTracker()
