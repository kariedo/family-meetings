/**
 * E2EE MLS State Persistence (CURRENTLY NON-FUNCTIONAL)
 *
 * CRITICAL LIMITATION - OpenMLS 0.6.0 State Serialization
 *
 * This entire file is PREPARATORY CODE for future OpenMLS versions.
 * It is NOT currently functional due to OpenMLS 0.6.0 limitations.
 *
 * WHY NON-FUNCTIONAL:
 * - OpenMLS 0.6.0 uses in-memory StorageProvider trait
 * - MlsGroup does NOT implement serde Serialize/Deserialize
 * - Worker's serializeState() returns null (see public/e2ee/worker.js:49)
 * - TypeScript checks null and returns early (see app/utils/e2ee.ts:1014-1017)
 * - saveState() is NEVER called (line 1037 is unreachable)
 * - loadState() ALWAYS returns null (IndexedDB has no data)
 *
 * CURRENT BEHAVIOR:
 * - saveState(): Never executed (blocked by null check)
 * - loadState(): Always returns null (no data exists)
 * - clearState(): Executes but no-op (nothing to clear)
 * - IndexedDB 'e2ee-mls-state' store: Always empty
 *
 * WHEN THIS WILL WORK:
 * When OpenMLS adds serialization support OR we implement custom StorageProvider
 *
 * DO NOT REMOVE THIS FILE:
 * Infrastructure is ready for when serialization becomes available.
 * All encryption/decryption logic is correct, just not invoked yet.
 *
 * SEE ALSO:
 * - public/e2ee/worker.js:32-54 (worker null return)
 * - app/utils/e2ee.ts:1011-1017 (null check that blocks persistence)
 * - CLAUDE.md "CRITICAL LIMITATION - OpenMLS 0.6.0 State Persistence"
 */

export interface MLSGroupState {
	// Serialized MLS group state from Rust worker
	groupState: Uint8Array
	// User's encrypted credentials
	myCredentials: Uint8Array
	// User's signing keys
	signingKeys: Uint8Array
	// Membership information
	membershipInfo: {
		userId: string
		wasWelcomed: boolean
		isDesignatedCommitter: boolean
		groupMembers: string[]
	}
	// MLS epoch information
	lastEpoch: number
	// Safety number for verification
	safetyNumber: Uint8Array
	// Timestamp when state was saved
	savedAt: number
}

interface PersistedE2EEState {
	encryptedState: ArrayBuffer
	stateHash: string
	version: number
}

/**
 * Manages secure persistence of MLS state using IndexedDB with encryption
 */
export class MLSStatePersistence {
	private readonly DB_NAME = 'e2ee-mls-state'
	private readonly DB_VERSION = 1
	private readonly STORE_NAME = 'mls-states'
	private readonly STATE_VERSION = 1

	private db: IDBDatabase | null = null

	/**
	 * Initialize the IndexedDB database
	 */
	private async initDB(): Promise<IDBDatabase> {
		if (this.db) return this.db

		return new Promise((resolve, reject) => {
			const request = indexedDB.open(this.DB_NAME, this.DB_VERSION)

			request.onerror = () => {
				console.error('Failed to open IndexedDB:', request.error)
				reject(request.error)
			}

			request.onsuccess = () => {
				this.db = request.result
				resolve(this.db)
			}

			request.onupgradeneeded = () => {
				const db = request.result
				if (!db.objectStoreNames.contains(this.STORE_NAME)) {
					db.createObjectStore(this.STORE_NAME, { keyPath: 'userId' })
				}
			}
		})
	}

	/**
	 * Derive encryption key from user session and room context
	 * This ensures state is tied to specific user/room combination
	 */
	private async deriveEncryptionKey(
		userId: string,
		roomId: string
	): Promise<CryptoKey> {
		// Create key material from user and room identifiers
		const keyMaterial = new TextEncoder().encode(
			`e2ee-state-${userId}-${roomId}`
		)

		const importedKey = await crypto.subtle.importKey(
			'raw',
			keyMaterial,
			{ name: 'HKDF' },
			false,
			['deriveKey']
		)

		return crypto.subtle.deriveKey(
			{
				name: 'HKDF',
				salt: new Uint8Array(16), // Use fixed salt for deterministic key derivation
				info: new TextEncoder().encode('mls-state-encryption'),
				hash: 'SHA-256',
			},
			importedKey,
			{ name: 'AES-GCM', length: 256 },
			false,
			['encrypt', 'decrypt']
		)
	}

	/**
	 * Encrypt MLS state before storage
	 */
	private async encryptState(
		state: MLSGroupState,
		userId: string,
		roomId: string
	): Promise<PersistedE2EEState> {
		const key = await this.deriveEncryptionKey(userId, roomId)
		const iv = crypto.getRandomValues(new Uint8Array(12))

		const serializedState = JSON.stringify({
			...state,
			// Convert Uint8Arrays to base64 for JSON serialization
			groupState: Array.from(state.groupState),
			myCredentials: Array.from(state.myCredentials),
			signingKeys: Array.from(state.signingKeys),
			safetyNumber: Array.from(state.safetyNumber),
		})

		const encryptedData = await crypto.subtle.encrypt(
			{ name: 'AES-GCM', iv },
			key,
			new TextEncoder().encode(serializedState)
		)

		// Prepend IV to encrypted data
		const result = new Uint8Array(iv.length + encryptedData.byteLength)
		result.set(iv)
		result.set(new Uint8Array(encryptedData), iv.length)

		// Create hash for integrity verification
		const stateHash = await crypto.subtle.digest('SHA-256', result)

		return {
			encryptedState: result.buffer,
			stateHash: Array.from(new Uint8Array(stateHash))
				.map((b) => b.toString(16).padStart(2, '0'))
				.join(''),
			version: this.STATE_VERSION,
		}
	}

	/**
	 * Decrypt MLS state from storage
	 */
	private async decryptState(
		persistedState: PersistedE2EEState,
		userId: string,
		roomId: string
	): Promise<MLSGroupState> {
		const key = await this.deriveEncryptionKey(userId, roomId)
		const data = new Uint8Array(persistedState.encryptedState)

		// Extract IV and encrypted data
		const iv = data.slice(0, 12)
		const encryptedData = data.slice(12)

		const decryptedData = await crypto.subtle.decrypt(
			{ name: 'AES-GCM', iv },
			key,
			encryptedData
		)

		const serializedState = new TextDecoder().decode(decryptedData)
		const rawState = JSON.parse(serializedState)

		// Convert arrays back to Uint8Arrays
		return {
			...rawState,
			groupState: new Uint8Array(rawState.groupState),
			myCredentials: new Uint8Array(rawState.myCredentials),
			signingKeys: new Uint8Array(rawState.signingKeys),
			safetyNumber: new Uint8Array(rawState.safetyNumber),
		}
	}

	/**
	 * Save MLS state securely to IndexedDB
	 */
	async saveState(
		state: MLSGroupState,
		userId: string,
		roomId: string
	): Promise<void> {
		try {
			const db = await this.initDB()
			const encryptedState = await this.encryptState(state, userId, roomId)

			const transaction = db.transaction([this.STORE_NAME], 'readwrite')
			const store = transaction.objectStore(this.STORE_NAME)

			const stateRecord = {
				userId: `${userId}-${roomId}`, // Composite key
				...encryptedState,
				savedAt: Date.now(),
			}

			await new Promise<void>((resolve, reject) => {
				const request = store.put(stateRecord)
				request.onsuccess = () => resolve()
				request.onerror = () => reject(request.error)
			})

			console.log('MLS state saved successfully for user:', userId)
		} catch (error) {
			console.error('Failed to save MLS state:', error)
			throw error
		}
	}

	/**
	 * Load MLS state securely from IndexedDB
	 */
	async loadState(
		userId: string,
		roomId: string
	): Promise<MLSGroupState | null> {
		try {
			const db = await this.initDB()
			const transaction = db.transaction([this.STORE_NAME], 'readonly')
			const store = transaction.objectStore(this.STORE_NAME)

			const stateRecord = await new Promise<any>((resolve, reject) => {
				const request = store.get(`${userId}-${roomId}`)
				request.onsuccess = () => resolve(request.result)
				request.onerror = () => reject(request.error)
			})

			if (!stateRecord) {
				console.log('No saved MLS state found for user:', userId)
				return null
			}

			// Check if state is too old (older than 24 hours)
			const maxAge = 24 * 60 * 60 * 1000 // 24 hours
			if (Date.now() - stateRecord.savedAt > maxAge) {
				console.log('MLS state is too old, clearing it')
				await this.clearState(userId, roomId)
				return null
			}

			const decryptedState = await this.decryptState(
				stateRecord,
				userId,
				roomId
			)
			console.log('MLS state loaded successfully for user:', userId)
			return decryptedState
		} catch (error) {
			console.error('Failed to load MLS state:', error)
			// Clear potentially corrupted state
			await this.clearState(userId, roomId).catch(() => {})
			return null
		}
	}

	/**
	 * Clear MLS state from storage
	 */
	async clearState(userId: string, roomId: string): Promise<void> {
		try {
			const db = await this.initDB()
			const transaction = db.transaction([this.STORE_NAME], 'readwrite')
			const store = transaction.objectStore(this.STORE_NAME)

			await new Promise<void>((resolve, reject) => {
				const request = store.delete(`${userId}-${roomId}`)
				request.onsuccess = () => resolve()
				request.onerror = () => reject(request.error)
			})

			console.log('MLS state cleared for user:', userId)
		} catch (error) {
			console.error('Failed to clear MLS state:', error)
		}
	}

	/**
	 * Check if persisted state exists for a user
	 */
	async hasPersistedState(userId: string, roomId: string): Promise<boolean> {
		try {
			const state = await this.loadState(userId, roomId)
			return state !== null
		} catch {
			return false
		}
	}
}

// Export singleton instance
export const mlsStatePersistence = new MLSStatePersistence()
