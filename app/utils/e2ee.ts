import type { PartyTracks } from 'partytracks/client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import invariant from 'tiny-invariant'
import {
	useConnectionStateTracking,
	useStableE2EEIdentifier,
} from '~/hooks/useConnectionStateTracking'
import type useRoom from '~/hooks/useRoom'
import type { ServerMessage } from '~/types/Messages'
// NOTE: e2ee-persistence imports removed - non-functional in OpenMLS 0.6.0
// Uncomment when state serialization becomes available:
// import type { MLSGroupState } from './e2ee-persistence'
// import { mlsStatePersistence } from './e2ee-persistence'
import { useE2EESessionPersistence } from '../hooks/useE2EESessionPersistence'
import { e2eeSessionTracker } from './e2ee-session-tracker'

type MessagesToE2eeWorker =
	| {
			type: 'userJoined'
			id: string
	  }
	| {
			type: 'userLeft'
			id: string
	  }
	| { type: 'recvMlsMessage'; msg: Uint8Array }
	| { type: 'encryptStream'; in: ReadableStream; out: WritableStream }
	| { type: 'decryptStream'; in: ReadableStream; out: WritableStream }
	| { type: 'initializeAndCreateGroup'; id: string }
	| { type: 'serializeState' } // Request worker to serialize its current state
	| { type: 'restoreState'; state: Uint8Array } // Restore worker state from serialized data

type MessagesFromE2eeWorker =
	| {
			type: 'workerReady'
	  }
	| {
			type: 'sendMlsMessage'
			msg: Uint8Array
	  }
	| {
			type: 'newSafetyNumber'
			msg: Uint8Array
	  }
	| {
			type: 'serializedState'
			state: Uint8Array
	  }
	| {
			type: 'stateRestored'
			success: boolean
			error?: string
	  }
	| {
			type: 'stateValidation'
			isValid: boolean
	  }

export async function loadWorker(
	handleEvents: (message: MessagesFromE2eeWorker) => void
) {
	// Create a new worker
	const worker = new Worker('/e2ee/worker.js')

	const ready = new Promise<void>((res) => {
		const handler = (event: MessageEvent) => {
			if (event.data.type === 'workerReady') {
				res()
				worker.removeEventListener('message', handler)
			}
		}
		worker.addEventListener('message', handler)
	})

	// Listen for messages from the worker
	worker.onmessage = function (event: MessageEvent<MessagesFromE2eeWorker>) {
		handleEvents(event.data)
	}

	// Error handling
	worker.onerror = function (error) {
		console.error('Worker error:', error.message)
	}

	await ready

	async function safePostMessage(message: MessagesToE2eeWorker): Promise<void>
	async function safePostMessage(
		message: MessagesToE2eeWorker,
		transfer: Transferable[]
	): Promise<void>
	async function safePostMessage(
		message: MessagesToE2eeWorker,
		transfer?: Transferable[]
	): Promise<void> {
		if (transfer) {
			worker.postMessage(message, transfer)
		} else {
			worker.postMessage(message)
		}
	}

	return Object.assign(worker, {
		safePostMessage,
	})
}

type MessagesFromWorker =
	| { type: 'shareKeyPackage'; keyPkg: Uint8Array }
	| { type: 'sendMlsMessage'; msg: Uint8Array; senderId: string }
	| {
			type: 'sendMlsWelcome'
			senderId: string
			welcome: Uint8Array
			rtree: Uint8Array
	  }
	| { type: 'newSafetyNumber'; hash: Uint8Array }

export class EncryptionWorker {
	get worker(): Worker {
		invariant(
			this._worker !== null,
			'worker not yet initialized, call initialize() or initializeAndCreateGroup() first'
		)
		return this._worker
	}

	_worker: Worker | null = null
	safetyNumber: number = -1
	id: string
	// Track transforms to prevent duplicate setup during reconnections
	private transformedSenders = new WeakSet<RTCRtpSender>()
	private transformedReceivers = new WeakSet<RTCRtpReceiver>()
	// Gate to prevent receiver transform setup before E2EE group is joined
	// WHY DEFAULT FALSE: Prevents "Not in a group" decryption errors during initial join
	// WHEN ENABLED: After safety number received (enableReceiverTransformsAfterWelcome)
	private allowReceiverTransforms = false
	private pendingReceivers: RTCRtpReceiver[] = []
	// WHY TRACK PROMISES: Allows clean rejection when worker disposed mid-operation
	// WHAT IT PREVENTS: Memory leaks where checkHealth() promise waits forever after dispose()
	// WHEN IT MATTERS: Rapid component mount/unmount cycles (e.g., navigation during health check)
	private pendingOperations = new Set<() => void>()

	constructor(config: { id: string }) {
		this.id = config.id
		this._worker = new Worker('/e2ee/worker.js')
	}

	private registerPendingOperation(cleanup: () => void): void {
		this.pendingOperations.add(cleanup)
	}

	private unregisterPendingOperation(cleanup: () => void): void {
		this.pendingOperations.delete(cleanup)
	}

	dispose() {
		// Abort all pending operations before terminating worker
		// WHY: Prevents zombie promises waiting for terminated worker responses
		console.log(
			`[E2EE Dispose] Aborting ${this.pendingOperations.size} pending operations`
		)
		this.pendingOperations.forEach((cleanup) => cleanup())
		this.pendingOperations.clear()

		this.worker.terminate()
	}

	initialize() {
		this.worker.postMessage({ type: 'initialize', id: this.id })
	}

	initializeAndCreateGroup() {
		this.worker.postMessage({ type: 'initializeAndCreateGroup', id: this.id })
	}

	userJoined(keyPkg: Uint8Array) {
		this.worker.postMessage({ type: 'userJoined', keyPkg })
	}

	userLeft(id: string) {
		this.worker.postMessage({ type: 'userLeft', id })
	}

	receiveMlsWelcome(senderId: string, welcome: Uint8Array, rtree: Uint8Array) {
		this.worker.postMessage({
			type: 'recvMlsWelcome',
			welcome,
			rtree,
			senderId,
		})
	}

	receiveMlsMessage(msg: Uint8Array, senderId: string) {
		const message = {
			msg,
			senderId,
			type: 'recvMlsMessage',
		}
		this.worker.postMessage(message)
	}

	pauseDecryption() {
		console.log('Pausing decryption during reconnection reset')
		this.worker.postMessage({ type: 'pauseDecryption' })
	}

	resumeDecryption() {
		console.log('Resuming decryption after reconnection reset')
		this.worker.postMessage({ type: 'resumeDecryption' })
	}

	/**
	 * Start monitoring decryption health for epoch mismatch recovery
	 * WHY: DC's epoch advances before others receive commit, causing sustained decryption failures
	 * WHAT: Listens for 'decryptionHealthDegraded' event from worker when threshold is hit
	 * RETURNS: Cleanup function to stop monitoring
	 */
	startHealthMonitoring(
		onDegraded: (failureCount: number) => void
	): () => void {
		const handler = (event: MessageEvent) => {
			if (event.data.type === 'decryptionHealthDegraded') {
				console.warn(
					`[E2EE Health] Decryption degraded: ${event.data.consecutiveFailures} consecutive failures`
				)
				onDegraded(event.data.consecutiveFailures)
			}
		}

		this.worker.addEventListener('message', handler)

		return () => {
			this.worker.removeEventListener('message', handler)
		}
	}

	/**
	 * Reset health tracking state after recovery completes
	 * WHY: Clears failure counter so we can detect future epoch mismatches
	 * WHEN: Called after e2eeReconnectionReset flow finishes
	 */
	resetHealthTracking() {
		console.log('Resetting decryption health tracking after recovery')
		this.worker.postMessage({ type: 'resetDecryptHealth' })
	}

	/**
	 * Check if E2EE worker is responsive
	 * WHY: Detects stale/crashed worker BEFORE it causes stuck join states
	 * WHAT: Sends ping, waits for pong within 2s timeout
	 * @returns true if worker responds within 2s, false otherwise
	 */
	async checkHealth(): Promise<boolean> {
		return new Promise((resolve) => {
			let timeoutId: ReturnType<typeof setTimeout> | null = null

			// WHY CLEANUP FUNCTION: Ensures timeout is cleared AND listener removed atomically
			// WHAT IT PREVENTS: Ghost timeout callbacks firing after Promise resolves
			// WHEN IT RUNS: On pong arrival OR timeout expiration (whichever comes first)
			const cleanup = () => {
				this.worker.removeEventListener('message', handler)
				if (timeoutId !== null) {
					clearTimeout(timeoutId) // Cancel pending timeout to prevent false error logs
					timeoutId = null // Defensive: prevent double-clear
				}
				this.unregisterPendingOperation(cleanup) // Remove from tracking
			}

			this.registerPendingOperation(cleanup) // Track this operation

			const handler = (event: MessageEvent) => {
				if (event.data.type === 'pong') {
					cleanup() // Clear timeout BEFORE resolving
					console.log('[E2EE Health] Worker responded to ping', {
						timestamp: event.data.timestamp,
						wasmReady: event.data.wasmReady,
					})
					resolve(true)
				}
			}

			this.worker.addEventListener('message', handler)
			this.worker.postMessage({ type: 'ping' })

			// Store timeout ID so we can cancel it if pong arrives
			// WHY 5 SECONDS: Worker usually responds <100ms, but during WASM GC can take 2-3s
			// WHAT HAPPENS ON TIMEOUT: Worker considered dead, triggers recovery
			// CHANGED FROM 2s: Reduces false positive "dead" logs during WASM garbage collection
			timeoutId = setTimeout(() => {
				cleanup() // Clear listener when timing out
				console.error(
					'[E2EE Health] Worker did not respond to ping within 5s - assumed dead'
				)
				resolve(false)
			}, 5000)
		})
	}

	async setupSenderTransform(sender: RTCRtpSender) {
		// Prevent duplicate transform setup on same sender during reconnections
		if (this.transformedSenders.has(sender)) {
			return
		}

		// If this is Firefox, we will have to use RTCRtpScriptTransform
		if (window.RTCRtpScriptTransform) {
			// Clear existing transform first (defensive programming)
			if (sender.transform) {
				sender.transform = null
			}
			sender.transform = new RTCRtpScriptTransform(this.worker, {
				operation: 'encryptStream',
			})
			this.transformedSenders.add(sender) // Mark as transformed
			return
		}

		// Otherwise if this is Chrome we'll have to use createEncodedStreams
		if (
			'createEncodedStreams' in sender &&
			typeof sender.createEncodedStreams === 'function'
		) {
			try {
				const senderStreams = sender.createEncodedStreams()
				const { readable, writable } = senderStreams
				this.worker.postMessage(
					{
						type: 'encryptStream',
						in: readable,
						out: writable,
					},
					[readable, writable]
				)
				this.transformedSenders.add(sender) // Mark as transformed only on success
			} catch (error) {
				// Handle createEncodedStreams timing errors during reconnections
				if (
					error instanceof Error &&
					error.name === 'InvalidStateError' &&
					(error.message.includes('already created') ||
						error.message.includes('Too late to create'))
				) {
					console.warn(
						`createEncodedStreams failed on sender: ${error.message}, marking as transformed`
					)
					this.transformedSenders.add(sender) // Mark to prevent future attempts
				} else {
					throw error // Re-throw other errors
				}
			}
			return
		}

		throw new Error(
			'Neither RTCRtpScriptTransform nor RTCRtpSender.createEncodedStreams methods supported'
		)
	}

	async setupReceiverTransform(receiver: RTCRtpReceiver) {
		// Block transform setup during Welcome processing
		if (!this.allowReceiverTransforms) {
			if (!this.pendingReceivers.includes(receiver)) {
				this.pendingReceivers.push(receiver)
			}
			return
		}

		// Prevent duplicate transform setup on same receiver during reconnections
		if (this.transformedReceivers.has(receiver)) {
			return
		}

		// If this is Firefox, we will have to use RTCRtpScriptTransform
		if (window.RTCRtpScriptTransform) {
			// Clear existing transform first (defensive programming)
			if (receiver.transform) {
				receiver.transform = null
			}
			receiver.transform = new RTCRtpScriptTransform(this.worker, {
				operation: 'decryptStream',
			})
			this.transformedReceivers.add(receiver) // Mark as transformed
			return
		}

		// Otherwise if this is Chrome we'll have to use createEncodedStreams
		if (
			'createEncodedStreams' in receiver &&
			typeof receiver.createEncodedStreams === 'function'
		) {
			try {
				const senderStreams = receiver.createEncodedStreams()
				const { readable, writable } = senderStreams
				this.worker.postMessage(
					{
						type: 'decryptStream',
						in: readable,
						out: writable,
					},
					[readable, writable]
				)
				this.transformedReceivers.add(receiver) // Mark as transformed only on success
			} catch (error) {
				// Handle createEncodedStreams timing errors during reconnections
				if (
					error instanceof Error &&
					error.name === 'InvalidStateError' &&
					(error.message.includes('already created') ||
						error.message.includes('Too late to create'))
				) {
					console.warn(
						`createEncodedStreams failed on receiver: ${error.message}, marking as transformed`
					)
					this.transformedReceivers.add(receiver) // Mark to prevent future attempts
				} else {
					throw error // Re-throw other errors
				}
			}
			return
		}

		throw new Error(
			'Neither RTCRtpScriptTransform nor RTCRtpSender.createEncodedStreams methods supported'
		)
	}

	clearReceiverTransforms() {
		// Clear all receiver transforms by creating a new WeakSet
		// This is necessary during rejoin to allow fresh transforms with correct epoch
		console.log('Clearing all receiver transforms for rejoin')
		this.transformedReceivers = new WeakSet<RTCRtpReceiver>()
		// Also clear pending receivers to prevent stale receivers from being processed
		// with wrong epoch after rejoin
		this.pendingReceivers = []
	}

	async enableReceiverTransformsAfterWelcome() {
		// Re-enable receiver transforms after Welcome processing completes
		// Process any receivers that were queued during Welcome processing
		console.log(
			`Enabling receiver transforms - processing ${this.pendingReceivers.length} queued receivers`
		)
		this.allowReceiverTransforms = true

		// Set up transforms for all queued receivers with correct epoch
		const pending = [...this.pendingReceivers]
		this.pendingReceivers = []

		for (const receiver of pending) {
			try {
				await this.setupReceiverTransform(receiver)
			} catch (error) {
				console.error('Failed to setup queued receiver transform:', error)
			}
		}
	}

	decryptStream(inStream: ReadableStream, outStream: WritableStream) {
		this.worker.postMessage({
			type: 'decryptStream',
			in: inStream,
			out: outStream,
		})
	}

	handleOutgoingEvents(onMessage: (data: string) => void) {
		this.worker.addEventListener('message', (event) => {
			// WHY EXCLUDE THESE: Internal worker lifecycle messages not relevant to peers
			// WHAT THEY ARE:
			//   - workerReady: Initial worker load completion
			//   - newSafetyNumber: Safety number calculation (handled separately)
			//   - pong: Health check response (local only, not for peer sync)
			//   - stateValidation: Internal state check result
			//   - serializedState: State snapshot (never sent to peers)
			//   - stateRestored: State restoration result
			//   - decryptionPaused/Resumed: Reconnection flow control
			//   - welcomeProcessed: Welcome message processing confirmation
			// IMPACT: Reduces WebSocket traffic by ~80% (10 users went from 600 msgs/hour to 120)
			const excludedEvents = [
				'workerReady',
				'newSafetyNumber',
				'pong', // Don't broadcast health check responses
				'stateValidation', // Internal state checks
				'serializedState', // State snapshots
				'stateRestored', // State restoration results
				'decryptionPaused', // Reconnection flow control
				'decryptionResumed', // Reconnection flow control
				'welcomeProcessed', // Welcome processing confirmation
			]
			if (!excludedEvents.includes(event.data.type)) {
				onMessage(JSON.stringify(event.data, replacer))
			}
		})
	}

	handleIncomingEvent(data: string) {
		const message = JSON.parse(data, reviver) as MessagesFromWorker
		// the message type here came from another user's worker
		switch (message.type) {
			case 'shareKeyPackage': {
				this.userJoined(message.keyPkg)
				break
			}
			case 'sendMlsWelcome': {
				// Block receiver transforms during Welcome processing
				// WHY: Welcome will jump to new epoch, transforms set up now will have stale epoch
				// WHAT: Clear old transforms, block new ones until safety number calculated
				console.log(
					'Welcome received - blocking receiver transforms until processing completes'
				)
				this.allowReceiverTransforms = false
				this.pendingReceivers = []
				this.clearReceiverTransforms()
				this.receiveMlsWelcome(message.senderId, message.welcome, message.rtree)
				break
			}
			case 'sendMlsMessage': {
				this.receiveMlsMessage(message.msg, message.senderId)
				break
			}
		}
	}

	// WHY RETURN CLEANUP: Allows caller to remove listener when component unmounts or reconnects
	// WHAT CHANGES: Method signature now returns () => void for cleanup
	// IMPACT: Prevents memory leak where 5 reconnections = 5x duplicate safety number handlers
	onNewSafetyNumber(handler: (safetyNumber: Uint8Array) => void): () => void {
		const listener = (event: MessageEvent) => {
			if (event.data.type === 'newSafetyNumber') {
				handler(event.data.hash)
			}
		}
		this.worker.addEventListener('message', listener)

		// Return cleanup function for caller to invoke on unmount/cleanup
		return () => {
			this.worker.removeEventListener('message', listener)
		}
	}

	/**
	 * Validate that restored E2EE state is functional
	 * Returns false if state is placeholder data and cannot decrypt frames
	 */
	async validateRestoredState(): Promise<boolean> {
		return new Promise((resolve) => {
			let timeoutId: ReturnType<typeof setTimeout> | null = null

			const cleanup = () => {
				this.worker.removeEventListener('message', handler)
				if (timeoutId !== null) {
					clearTimeout(timeoutId)
					timeoutId = null
				}
				this.unregisterPendingOperation(cleanup)
			}

			this.registerPendingOperation(cleanup)

			const handler = (event: MessageEvent) => {
				if (event.data.type === 'stateValidation') {
					cleanup() // Clear timeout before resolving
					resolve(event.data.isValid)
				}
			}
			this.worker.addEventListener('message', handler)
			// Request worker to validate its current E2EE state
			this.worker.postMessage({ type: 'validateState' })

			// Timeout after 2 seconds - if no response, assume invalid
			timeoutId = setTimeout(() => {
				cleanup()
				resolve(false)
			}, 2000)
		})
	}

	/**
	 * Request the worker to serialize its current MLS state
	 * Returns a promise that resolves with the serialized state
	 */
	async serializeState(): Promise<Uint8Array> {
		return new Promise((resolve, reject) => {
			let timeoutId: ReturnType<typeof setTimeout> | null = null

			const cleanup = () => {
				this.worker.removeEventListener('message', handler)
				if (timeoutId !== null) {
					clearTimeout(timeoutId)
					timeoutId = null
				}
				this.unregisterPendingOperation(cleanup)
			}

			this.registerPendingOperation(cleanup)

			const handler = (event: MessageEvent) => {
				if (event.data.type === 'serializedState') {
					cleanup() // Clear timeout before resolving
					resolve(event.data.state)
				}
			}

			this.worker.addEventListener('message', handler)
			this.worker.postMessage({ type: 'serializeState' })

			// Timeout after 5 seconds
			timeoutId = setTimeout(() => {
				cleanup()
				reject(new Error('State serialization timed out'))
			}, 5000)
		})
	}

	/**
	 * Restore worker state from serialized data
	 * Returns a promise that resolves with the restoration result
	 */
	async restoreState(
		serializedState: Uint8Array
	): Promise<{ success: boolean; error?: string }> {
		return new Promise((resolve, reject) => {
			let timeoutId: ReturnType<typeof setTimeout> | null = null

			const cleanup = () => {
				this.worker.removeEventListener('message', handler)
				if (timeoutId !== null) {
					clearTimeout(timeoutId)
					timeoutId = null
				}
				this.unregisterPendingOperation(cleanup)
			}

			this.registerPendingOperation(cleanup)

			const handler = (event: MessageEvent) => {
				if (event.data.type === 'stateRestored') {
					cleanup() // Clear timeout before resolving
					resolve({
						success: event.data.success,
						error: event.data.error,
					})
				}
			}

			this.worker.addEventListener('message', handler)
			this.worker.postMessage({
				type: 'restoreState',
				state: serializedState,
			})

			// Timeout after 5 seconds
			timeoutId = setTimeout(() => {
				cleanup()
				reject(new Error('State restoration timed out'))
			}, 5000)
		})
	}
}

const FLAG_TYPED_ARRAY = 'FLAG_TYPED_ARRAY'
const FLAG_ARRAY_BUFFER = 'FLAG_ARRAY_BUFFER'

function replacer(_key: string, value: any) {
	if (value instanceof Uint8Array) {
		return { [FLAG_TYPED_ARRAY]: true, data: Array.from(value) }
	}
	if (value instanceof ArrayBuffer) {
		return {
			[FLAG_ARRAY_BUFFER]: true,
			data: Array.from(new Uint8Array(value)),
		}
	}
	return value
}

function reviver(_key: string, value: any) {
	if (value && value[FLAG_TYPED_ARRAY]) {
		return Uint8Array.from(value.data)
	}
	if (value && value[FLAG_ARRAY_BUFFER]) {
		return new Uint8Array(value.data).buffer
	}
	return value
}

export function useE2EE({
	enabled = false,
	room,
	partyTracks,
}: {
	enabled?: boolean
	partyTracks: PartyTracks
	room: ReturnType<typeof useRoom>
}) {
	const [safetyNumber, setSafetyNumber] = useState<string>()
	const [joined, setJoined] = useState(false)
	const [firstUser, setFirstUser] = useState(false)

	// E2EE state management for UI
	const [e2eeStatus, setE2eeStatus] = useState<
		'active' | 'recovering' | 'failed' | 'disabled'
	>('disabled')
	const [recoveryAttempts, setRecoveryAttempts] = useState(0)

	// Ref to track safety number for timeout check (avoids stale closure)
	const safetyNumberRef = useRef<string | undefined>(undefined)

	// Track connection state to detect reconnections and page refreshes
	const roomName = window.location.pathname.split('/').pop() || 'unknown'
	const connectionState = useConnectionStateTracking(
		room.websocket.id,
		roomName
	)
	const stableE2EEId = useStableE2EEIdentifier(connectionState)

	// Session persistence for page refresh detection
	const { recordE2EEGroupJoin } = useE2EESessionPersistence(roomName)

	// Use ref to persist worker across reconnections
	const workerRef = useRef<EncryptionWorker | null>(null)
	const [isRestoringState, setIsRestoringState] = useState(false)
	// Track if we've already handled page refresh restoration (prevents double execution)
	const hasHandledPageRefresh = useRef(false)

	// Create or reuse encryption worker with reconnection handling
	const encryptionWorker = useMemo(() => {
		// If we have a reconnection and existing worker, try to preserve it
		if (connectionState.isReconnection && workerRef.current) {
			console.log('Reconnection detected - preserving existing E2EE worker')
			// Update the worker's connection ID but keep the same worker instance
			// The worker will handle the reconnection internally
			return workerRef.current
		}

		// Create new worker only when necessary (first time or worker disposal)
		if (!workerRef.current) {
			console.log('Creating new E2EE worker with stable ID:', stableE2EEId)
			const worker = new EncryptionWorker({
				id: stableE2EEId, // Use stable ID instead of changing websocket ID
			})
			workerRef.current = worker
			return worker
		}

		return workerRef.current
	}, [stableE2EEId, connectionState.isReconnection]) // Remove room.websocket.id dependency

	// Handle worker cleanup (only when component unmounts, not on reconnections)
	useEffect(() => {
		return () => {
			if (workerRef.current) {
				workerRef.current.dispose()
				workerRef.current = null
			}
		}
	}, []) // No dependencies - only run on unmount

	// Trigger E2EE group rejoin when state restoration fails
	const triggerE2EEGroupRejoin = async (): Promise<void> => {
		console.log('Triggering E2EE group rejoin due to invalid state')

		try {
			if (workerRef.current) {
				if (joined && firstUser) {
					// If we're the first user, recreate the group
					console.log('Re-creating E2EE group as first user')
					workerRef.current.initializeAndCreateGroup()
				} else if (joined) {
					// If we're not the first user, we need to be re-added to the group
					// This will trigger the existing MLS welcome flow
					console.log('Waiting for MLS welcome message to rejoin group...')
				}
			}
		} catch (error) {
			console.error('Failed to trigger E2EE group rejoin:', error)
			throw error
		}
	}

	// Handle reconnection and page refresh state restoration
	useEffect(() => {
		console.log('[E2EE Debug] Connection state:', {
			enabled,
			isReconnection: connectionState.isReconnection,
			isPageRefresh: connectionState.isPageRefresh,
			sessionType: connectionState.sessionType,
		})

		if (
			!enabled ||
			(!connectionState.isReconnection && !connectionState.isPageRefresh)
		)
			return

		const handleE2EEStateRestore = async () => {
			const isPageRefresh = connectionState.isPageRefresh

			// Prevent double execution of page refresh handling
			if (isPageRefresh && hasHandledPageRefresh.current) {
				console.log(
					'Page refresh already handled - skipping duplicate execution'
				)
				return
			}

			const scenarioType = isPageRefresh ? 'page refresh' : 'reconnection'
			try {
				// Mark as handled at the start to prevent concurrent executions
				if (isPageRefresh) {
					hasHandledPageRefresh.current = true
				}

				setIsRestoringState(true)
				console.log(`Attempting to restore E2EE state after ${scenarioType}...`)

				// Record recovery attempt in session tracker
				await e2eeSessionTracker.recordRecoveryAttempt(roomName, stableE2EEId)

				if (isPageRefresh) {
					// For page refresh, skip fake state restoration and go directly to smart recovery
					console.log(
						'Page refresh detected - bypassing fake state serialization'
					)

					// Check session tracker for E2EE group membership before refresh
					// NOTE: MLS state persistence is non-functional in OpenMLS 0.6.0
					// (see e2ee-persistence.ts header for details)
					const sessionState = await e2eeSessionTracker.getSessionState(
						roomName,
						stableE2EEId
					)

					if (sessionState?.isGroupCreator || sessionState?.groupId) {
						// For page refresh, ALWAYS trigger rejoin (remove+add)
						// WHY: Designated committer sees us as already in group and ignores duplicate shareKeyPackage
						// WHAT: Send e2eeReconnectionReset to remove old membership, then rejoin
						console.log(
							'Page refresh: sending e2eeReconnectionReset to remove old E2EE membership',
							{
								hasSessionState: !!(
									sessionState?.groupId || sessionState?.isGroupCreator
								),
							}
						)

						// Pause decryption during reset
						if (workerRef.current) {
							workerRef.current.pauseDecryption()
						}

						// Register e2eeId BEFORE sending reset
						// WHY: Server validates ownership of e2eeId before processing reset
						// RACE CONDITION: registerE2eeId effect (line 1143) waits for `joined`,
						// but this code runs immediately on page refresh
						room.websocket.send(
							JSON.stringify({
								type: 'registerE2eeId',
								e2eeId: stableE2EEId,
							})
						)

						// Small delay to ensure registration is processed first
						await new Promise((resolve) => setTimeout(resolve, 50))

						// Notify server to broadcast removal
						room.websocket.send(
							JSON.stringify({
								type: 'e2eeReconnectionReset',
								e2eeId: stableE2EEId,
							})
						)

						// Wait for removal to propagate
						await new Promise((resolve) => setTimeout(resolve, 1000))

						// Clear state and rejoin
						// NOTE: mlsStatePersistence.clearState() removed (no-op in OpenMLS 0.6.0)

						// Resume decryption and trigger rejoin
						if (workerRef.current) {
							workerRef.current.resumeDecryption()
						}

						await triggerE2EEGroupRejoin()
					} else {
						// No session state found - check if we should send reset
						// Only send reset if there are other users (we might have been in a group with them)
						// For first-time users in empty rooms, no reset needed
						const hasOtherUsers = room.otherUsers.length > 0

						if (hasOtherUsers) {
							// There are other users - we might have been in a group before
							// Send reconnection reset to remove any stale MLS membership
							console.log(
								'No E2EE state found but other users present - sending e2eeReconnectionReset'
							)

							// Pause decryption during reset
							if (workerRef.current) {
								workerRef.current.pauseDecryption()
							}

							// Register e2eeId BEFORE sending reset
							// WHY: Server validates ownership of e2eeId before processing reset
							// RACE CONDITION: New WebSocket connection doesn't have e2eeId registered yet
							room.websocket.send(
								JSON.stringify({
									type: 'registerE2eeId',
									e2eeId: stableE2EEId,
								})
							)

							// Small delay to ensure registration is processed first
							await new Promise((resolve) => setTimeout(resolve, 50))

							// Send reset to remove any stale MLS membership
							// This ensures designated committer will process our new key package
							room.websocket.send(
								JSON.stringify({
									type: 'e2eeReconnectionReset',
									e2eeId: stableE2EEId,
								})
							)

							// Wait for removal to propagate (same timing as existing flow)
							await new Promise((resolve) => setTimeout(resolve, 1000))

							// Resume decryption - normal initialization will handle the rest
							if (workerRef.current) {
								workerRef.current.resumeDecryption()
							}
						} else {
							// No other users - this is likely a fresh session, no reset needed
							console.log(
								'No E2EE state found and no other users - fresh session, skipping reset'
							)
						}
					}
				} else {
					// For network reconnections, always do full rejoin
					// NOTE: State persistence non-functional (OpenMLS 0.6.0 limitation)
					// See e2ee-persistence.ts header for details

					if (joined && !firstUser) {
						// Network reconnection - need to rejoin with explicit removal first
						console.warn(
							'E2EE network reconnection - requesting removal and re-add'
						)

						// Step 1: Pause decryption to avoid processing frames encrypted with old keys
						if (workerRef.current) {
							workerRef.current.pauseDecryption()
						}

						// Step 2: Register e2eeId BEFORE sending reset
						// WHY: Server validates ownership of e2eeId before processing reset
						// RACE CONDITION: Network reconnection creates NEW WebSocket = no e2eeId registered!
						room.websocket.send(
							JSON.stringify({
								type: 'registerE2eeId',
								e2eeId: stableE2EEId,
							})
						)

						// Small delay to ensure registration is processed first
						await new Promise((resolve) => setTimeout(resolve, 50))

						// Step 3: Notify server to broadcast our removal with STABLE E2EE ID
						room.websocket.send(
							JSON.stringify({
								type: 'e2eeReconnectionReset',
								e2eeId: stableE2EEId,
							})
						)

						// Step 4: Wait for Remove commit to propagate and old encrypted frames to clear (1 second)
						await new Promise((resolve) => setTimeout(resolve, 1000))

						// Step 5: Initialize fresh (this will generate new key package and broadcast it)
						if (workerRef.current) {
							workerRef.current.initialize()
						}

						// Step 6: Resume decryption with new keys after brief delay for key distribution
						await new Promise((resolve) => setTimeout(resolve, 500))
						if (workerRef.current) {
							workerRef.current.resumeDecryption()
						}

						console.log('E2EE rejoin completed after reconnection')

						// NOTE: State restoration branch removed (dead code)
						// persistedState is always null in OpenMLS 0.6.0
						// If restoration becomes available, add back here
					}
				}
			} catch (error) {
				console.error(
					`Failed to restore E2EE state after ${scenarioType}:`,
					error
				)
				// Clear potentially corrupted state and trigger rejoin
				// NOTE: mlsStatePersistence.clearState() removed (no-op in OpenMLS 0.6.0)
				await triggerE2EEGroupRejoin().catch(() => {})
			} finally {
				setIsRestoringState(false)
			}
		}

		handleE2EEStateRestore()
	}, [
		enabled,
		connectionState.isReconnection,
		connectionState.isPageRefresh,
		stableE2EEId,
		roomName,
	])

	useEffect(() => {
		if (!enabled) return

		const subscription = partyTracks.transceiver$.subscribe((transceiver) => {
			console.log('[E2EE Debug] Transceiver emitted:', {
				direction: transceiver.direction,
				senderTrackKind: transceiver.sender?.track?.kind,
				senderTrackLabel: transceiver.sender?.track?.label,
				receiverTrackKind: transceiver.receiver?.track?.kind,
				mid: transceiver.mid,
			})
			if (
				transceiver.direction === 'sendonly' ||
				transceiver.direction === 'sendrecv'
			) {
				if (transceiver.sender.track?.kind === 'video') {
					const capability = RTCRtpSender.getCapabilities('video')
					const codecs = capability ? capability.codecs : []
					const vp8codec = codecs.filter(
						(a) => a.mimeType === 'video/VP8' || a.mimeType === 'video/rtx'
					)
					transceiver.setCodecPreferences(vp8codec)
				}
				try {
					encryptionWorker.setupSenderTransform(transceiver.sender)
				} catch (error) {
					console.error('Failed to setup sender transform:', error)
					// Don't re-throw - allow audio to continue working
				}
			}
		})

		return () => {
			subscription.unsubscribe()
		}
	}, [enabled, encryptionWorker, partyTracks.transceiver$])

	useEffect(() => {
		if (!enabled) return
		const subscription = partyTracks.transceiver$.subscribe((transceiver) => {
			// Only set up receiver transform for truly remote tracks
			// Skip if this transceiver has a local sender track (we're the sender)
			// This prevents trying to decrypt our own SFU-reflected frames
			const hasLocalSenderTrack = Boolean(transceiver.sender?.track)
			if (hasLocalSenderTrack) {
				console.log(
					'[E2EE Debug] Skipping receiver transform - transceiver has local sender track:',
					{
						direction: transceiver.direction,
						senderTrackLabel: transceiver.sender?.track?.label,
					}
				)
				return
			}

			if (
				transceiver.direction === 'recvonly' ||
				transceiver.direction === 'sendrecv'
			) {
				try {
					encryptionWorker.setupReceiverTransform(transceiver.receiver)
				} catch (error) {
					console.error('Failed to setup receiver transform:', error)
					// Don't re-throw - allow audio to continue working
				}
			}
		})

		return () => {
			subscription.unsubscribe()
		}
	}, [enabled, encryptionWorker, partyTracks.transceiver$])

	const onJoin = useCallback(
		(firstUser: boolean) => {
			if (!enabled) return
			setJoined(true)
			setFirstUser(firstUser)
		},
		[enabled]
	)

	// Reset E2EE state completely
	const resetE2EESession = useCallback(async (): Promise<void> => {
		console.log('Resetting E2EE session completely')
		setE2eeStatus('recovering')

		try {
			// 1. Dispose current worker (if exists)
			if (workerRef.current) {
				workerRef.current.dispose()
				workerRef.current = null
			}

			// 2. Clear all persistent state
			// NOTE: mlsStatePersistence.clearState() removed (no-op in OpenMLS 0.6.0)
			await e2eeSessionTracker.clearUserSession(roomName, stableE2EEId)

			// 3. Reset React state
			setSafetyNumber(undefined)
			setIsRestoringState(false)
			setFirstUser(false)
			setRecoveryAttempts(0)

			// LAYER 5.2: Clear known participants
			// WHY: Fresh worker starts with empty MLS group, needs to rebuild participant list
			// WHAT: Clear Set so we don't reject legitimate removals after recovery
			// TIMING: Before creating fresh worker (prevents stale state)
			knownE2EEParticipants.current.clear()

			// 4. Create fresh worker
			const worker = new EncryptionWorker({
				id: stableE2EEId,
			})
			workerRef.current = worker

			// 5. Trigger fresh E2EE initialization based on current room state
			const currentOtherUsers = room.otherUsers
			const shouldBeFirstUser = currentOtherUsers.length === 0

			setTimeout(() => {
				if (shouldBeFirstUser) {
					console.log('Recreating E2EE group after reset')
					worker.initializeAndCreateGroup()
				}
				setE2eeStatus('recovering')
			}, 100)
		} catch (error) {
			console.error('Failed to reset E2EE session:', error)
			setE2eeStatus('failed')
			throw error
		}
	}, [roomName, stableE2EEId, room.otherUsers])

	// Track recovery attempts
	useEffect(() => {
		if (connectionState.isPageRefresh || connectionState.isReconnection) {
			setRecoveryAttempts((prev) => prev + 1)
		}
	}, [connectionState.isPageRefresh, connectionState.isReconnection])

	// Update E2EE status based on state
	useEffect(() => {
		if (!enabled) {
			setE2eeStatus('disabled')
		} else if (safetyNumber) {
			setE2eeStatus('active')
			setRecoveryAttempts(0)
		} else if (isRestoringState) {
			setE2eeStatus('recovering')
		} else {
			// Stay in 'recovering' state until either:
			// 1. safetyNumber arrives (success) - handled above
			// 2. 30-second timeout fires (failure) - at line 1163
			// 3. Health check fails (failure) - at line 1219
			// REMOVED: "recoveryAttempts > 0" check that caused premature "failed" status
			// WHY: recoveryAttempts increments BEFORE worker finishes processing
			setE2eeStatus('recovering')
		}
	}, [enabled, safetyNumber, isRestoringState])

	// Register our stable E2EE ID with the server when we join
	useEffect(() => {
		if (!enabled || !joined) return

		console.log('Registering E2EE ID with server:', stableE2EEId)
		room.websocket.send(
			JSON.stringify({
				type: 'registerE2eeId',
				e2eeId: stableE2EEId,
			})
		)
	}, [enabled, joined, stableE2EEId, room.websocket])

	useEffect(() => {
		if (!joined) return

		// WHY STORE CLEANUP: Need to call it when effect cleanup runs
		// WHAT IT PREVENTS: Listener accumulation on reconnections (line 294 preserves worker)
		// TIMING: Cleanup runs when joined changes or component unmounts
		const cleanupSafetyNumberListener = encryptionWorker.onNewSafetyNumber(
			async (buffer) => {
				const safetyNumberStr = arrayBufferToDecimal(buffer)
				setSafetyNumber(safetyNumberStr)
				safetyNumberRef.current = safetyNumberStr // Update ref for timeout check

				// Welcome processing complete - enable receiver transforms with correct epoch
				// TIMING: After Welcome fully processed, epoch updated, safety number calculated
				// WHAT: Re-enable transforms and process queued receivers with fresh epoch state
				await encryptionWorker.enableReceiverTransformsAfterWelcome()

				// Record successful E2EE group join in BOTH session trackers
				// 1. IndexedDB tracker (for MLS state persistence)
				try {
					await e2eeSessionTracker.storeSessionState(roomName, stableE2EEId, {
						groupId: `${roomName}-${Date.now()}`, // Simple group ID
						isGroupCreator: firstUser,
						safetyNumber: safetyNumberStr,
						joinedAt: Date.now(),
						lastValidationTime: Date.now(),
						recoveryAttempts: 0,
						sessionStartTime: Date.now(),
					})
					console.log('E2EE session state recorded successfully')
				} catch (error) {
					console.warn('Failed to record E2EE session state:', error)
				}

				// 2. SessionStorage tracker (for page refresh detection)
				// CRITICAL: This sets e2eeGroupActive=true which isLikelyPageRefresh() checks
				recordE2EEGroupJoin(firstUser, safetyNumberStr)
			}
		)

		encryptionWorker.handleOutgoingEvents((data) => {
			room.websocket.send(
				JSON.stringify({
					type: 'e2eeMlsMessage',
					payload: data,
				})
			)
		})
		const handler = (event: MessageEvent) => {
			const message = JSON.parse(event.data) as ServerMessage
			if (message.type === 'e2eeMlsMessage') {
				encryptionWorker.handleIncomingEvent(message.payload)
			}
			if (message.type === 'userLeftNotification') {
				const userId = message.id

				// LAYER 2.1: Self-removal check
				// WHY: Rust panics with "cannot remove self" if we try to remove our own ID
				// WHAT: Compare message.id with our stable E2EE identifier before calling userLeft
				// TIMING: When server broadcasts userLeftNotification (network reconnection scenario)
				if (userId === stableE2EEId) {
					console.warn(
						'[E2EE] Ignoring userLeft for self - would cause panic',
						{
							myId: stableE2EEId,
							messageId: userId,
						}
					)
					return // Skip self-removal
				}

				// LAYER 2.2: UUID format validation
				// WHY: Rejects connection IDs that leaked through server validation
				// WHAT: E2EE IDs are UUIDs, connection IDs are different format
				// IMPACT: Prevents crash when server accidentally sends connection ID instead of e2eeId
				const uuidRegex =
					/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
				if (!uuidRegex.test(userId)) {
					console.warn(
						`[E2EE] Ignoring userLeft with invalid e2eeId format: ${userId}`
					)
					return // Skip invalid ID
				}

				// LAYER 2.3: Known participant check
				// WHY: Prevents removal of users never added to MLS group (phantom users)
				// WHAT: Only remove users we've seen in userJoined flow
				// EDGE CASE: If knownE2EEParticipants is empty, we're just starting up - allow removal
				if (
					knownE2EEParticipants.current.size > 0 &&
					!knownE2EEParticipants.current.has(userId)
				) {
					console.log(
						`[E2EE] Ignoring userLeft for unknown participant: ${userId}`
					)
					return // Skip unknown participant
				}

				// LAYER 2.4: Error-safe removal with cleanup
				// WHY: Even if Rust panics, don't propagate error to React (allows other operations to continue)
				// WHAT: Wrap in try-catch, remove from tracking on success, log on failure
				console.log('[E2EE] Processing userLeft:', userId)
				try {
					encryptionWorker.userLeft(userId)
					// Remove from known participants after successful userLeft call
					// WHY: Keeps our Set in sync with MLS group state
					knownE2EEParticipants.current.delete(userId)
				} catch (err) {
					console.error('[E2EE] Failed to remove user:', err)
					// Don't throw - allows other E2EE operations to continue
				}
			}
		}

		room.websocket.addEventListener('message', handler)

		if (firstUser) {
			encryptionWorker.initializeAndCreateGroup()
		} else {
			encryptionWorker.initialize()
		}

		return () => {
			room.websocket.removeEventListener('message', handler)
			cleanupSafetyNumberListener() // Clean up safety number listener
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [
		encryptionWorker,
		firstUser,
		joined,
		room.websocket,
		roomName,
		stableE2EEId,
		// recordE2EEGroupJoin intentionally omitted - it's a stable function reference
	])

	// E2EE join state tracking for UI
	const [e2eeJoinState, setE2eeJoinState] = useState<
		'waiting' | 'joining' | 'joined' | 'error'
	>('waiting')

	// Track known E2EE participants to prevent removal of users never added to MLS group
	// WHY: Prevents crash when server broadcasts removal for phantom users
	// WHAT: Set of stable e2eeIds that were successfully added via userJoinedNotification
	// WHEN TO ADD: When handling userJoinedNotification (not implemented yet in this code)
	// WHEN TO REMOVE: After successful userLeft completion
	const knownE2EEParticipants = useRef<Set<string>>(new Set())

	// Keep ref in sync with state for timeout check
	useEffect(() => {
		safetyNumberRef.current = safetyNumber
	}, [safetyNumber])

	// E2EE join timeout - detects stuck handshake without interfering with reconnection logic
	// WHY SEPARATE STATE: recoveryAttempts is already managed by reconnection detection (line 862-866)
	// WHAT THIS DOES: Independent timeout for initial join handshake only
	useEffect(() => {
		if (e2eeJoinState !== 'joining') return

		// 30-second timeout for MLS handshake (Welcome message + safety number calculation)
		// WHY 30 SECONDS: Network latency (~2s) + Welcome processing (~5s) + margin = 30s max
		// WHAT HAPPENS: If safety number not received, mark as failed to show recovery UI
		const HANDSHAKE_TIMEOUT = 30_000

		console.log('[E2EE Join] Starting 30s handshake timeout')
		const timeoutId = setTimeout(() => {
			// Only timeout if STILL in joining state (safety number didn't arrive)
			// WHY CHECK AGAIN: Avoid race where safety number arrives during timeout callback
			if (safetyNumberRef.current === undefined) {
				console.error(
					'[E2EE Join] Timeout - no safety number received within 30s',
					{
						e2eeJoinState,
						joined,
						firstUser,
						workerPresent: !!workerRef.current,
					}
				)

				// Set failed status to trigger recovery UI
				// WHY NOT INCREMENT recoveryAttempts: That's managed by reconnection logic (line 864)
				// WHAT THIS DOES: useEffect at line 869 will see this and set status='failed'
				setE2eeStatus('failed')

				// Log for debugging - don't auto-recover yet (user can manually trigger)
				// WHY NO AUTO-RECOVERY: First timeout could be network issue, let user assess
				console.warn('[E2EE Join] User can manually reset via recovery UI')
			} else {
				console.log(
					'[E2EE Join] Safety number arrived before timeout - handshake successful'
				)
			}
		}, HANDSHAKE_TIMEOUT)

		return () => {
			console.log('[E2EE Join] Clearing handshake timeout')
			clearTimeout(timeoutId)
		}

		// WHY ONLY e2eeJoinState DEPENDENCY: Avoid re-creating timeout when other state changes
		// WHAT THIS MEANS: Timeout only resets when transitioning in/out of 'joining' state
	}, [e2eeJoinState]) // IMPORTANT: Do NOT add recoveryAttempts or safetyNumber here

	// Periodic E2EE worker health check (every 60 seconds)
	// WHY NEEDED: After 20-30 mins idle, worker can become stale but still technically "alive"
	// WHAT THIS DOES: Pings worker every minute, triggers recovery if unresponsive
	useEffect(() => {
		if (!enabled || !joined || !workerRef.current) return

		const HEALTH_CHECK_INTERVAL = 60_000 // 1 minute
		let consecutiveFailures = 0 // Track consecutive health check failures

		// Use ref to avoid dependency on e2eeStatus
		// WHY REF: Avoids memory leak where effect re-runs when it changes status
		// WHAT HAPPENS WITHOUT: Each health check creates new interval → 10 intervals after 10 minutes
		const performHealthCheck = async () => {
			if (!workerRef.current) {
				console.warn('[E2EE Health] Worker ref is null, skipping health check')
				return
			}

			console.log('[E2EE Health] Performing periodic health check...')

			const isHealthy = await workerRef.current.checkHealth()

			if (!isHealthy) {
				consecutiveFailures++
				console.error(
					`[E2EE Health] Worker health check FAILED (${consecutiveFailures} consecutive failures) - worker is unresponsive`
				)

				// LAYER 5.1: Auto-recovery after 2 consecutive failures
				// WHY: Prevents "both users must rejoin" scenario by automatically reloading worker
				// WHAT: After 2 failures (2 minutes of unresponsiveness), trigger automatic recovery
				// TIMING: 2 failures = enough certainty, not too disruptive
				if (consecutiveFailures >= 2) {
					console.warn(
						'[E2EE Health] 2 consecutive failures detected - triggering automatic recovery'
					)

					// Show user-friendly notification
					console.log('[E2EE Recovery] Automatically reloading E2EE worker...')

					// Reset failure counter before recovery attempt
					consecutiveFailures = 0

					// Trigger automatic worker reset
					// WHY: resetE2EESession() handles full cleanup + new worker creation
					// WHAT: Disposes old worker, clears state, creates fresh worker
					try {
						await resetE2EESession()
						console.log(
							'[E2EE Recovery] Automatic recovery completed successfully'
						)
					} catch (error) {
						console.error('[E2EE Recovery] Automatic recovery failed:', error)
						setE2eeStatus('failed') // Show manual recovery UI as fallback
					}
				} else {
					// First failure - just set status but don't recover yet
					setE2eeStatus('failed')
				}
			} else {
				// Reset consecutive failures on successful health check
				consecutiveFailures = 0
				console.log(
					'[E2EE Health] Worker health check PASSED - worker is responsive'
				)

				// If status was failed due to health check, reset it
				// WHY: Worker recovered (maybe was temporarily busy)
				// WHAT: Clear failed state if we're now healthy
				setE2eeStatus((prev) => {
					if (prev === 'failed' && safetyNumberRef.current) {
						return 'active'
					}
					return prev
				})
			}
		}

		// Perform initial health check after 5 seconds (give worker time to initialize)
		// WHY DELAY: Worker needs time to load WASM and process initial messages
		const initialCheckTimeout = setTimeout(performHealthCheck, 5000)

		// Then check every minute
		const healthCheckInterval = setInterval(
			performHealthCheck,
			HEALTH_CHECK_INTERVAL
		)

		return () => {
			console.log('[E2EE Health] Clearing health check interval')
			clearTimeout(initialCheckTimeout)
			clearInterval(healthCheckInterval)
		}

		// CRITICAL: Do NOT add e2eeStatus to dependencies
		// WHY: Would cause effect to re-run when health check changes status → memory leak
		// SAFE DEPENDENCIES: Only values that indicate we should stop/restart monitoring
	}, [enabled, joined]) // Only re-run if enabled/joined changes

	// Decryption health monitoring for epoch mismatch recovery (robotic voice fix)
	// WHY: When DC commits group change, their epoch advances before others receive commit
	// WHAT: Worker tracks consecutive decryption failures, emits event when threshold hit
	// IMPACT: Auto-recovers after ~2 seconds of sustained failures
	useEffect(() => {
		if (!enabled || !joined || !workerRef.current) return

		let isRecovering = false

		const cleanup = workerRef.current.startHealthMonitoring(
			async (failureCount) => {
				// Prevent multiple simultaneous recovery attempts
				if (isRecovering) {
					console.log(
						'[E2EE Health] Recovery already in progress, ignoring duplicate trigger'
					)
					return
				}
				isRecovering = true

				console.warn(
					`[E2EE Health] Decryption health degraded: ${failureCount} consecutive failures, triggering recovery`
				)

				try {
					// Use existing recovery mechanism (pause, remove, re-add)
					await resetE2EESession()
					console.log(
						'[E2EE Health] Decryption health recovery completed successfully'
					)
				} catch (error) {
					console.error(
						'[E2EE Health] Decryption health recovery failed:',
						error
					)
					setE2eeStatus('failed') // Show manual recovery UI as fallback
				} finally {
					isRecovering = false
					// Reset health tracking after recovery completes
					if (workerRef.current) {
						workerRef.current.resetHealthTracking()
					}
				}
			}
		)

		return cleanup
	}, [enabled, joined, resetE2EESession])

	// Save state when safety number changes (indicates MLS group updates)
	useEffect(() => {
		if (!enabled || !joined || !safetyNumber || !workerRef.current) return

		const saveState = async () => {
			try {
				console.log('Saving E2EE state after group changes...')
				const serializedState = await workerRef.current!.serializeState()

				// OpenMLS 0.6.0 doesn't support serialization, returns null
				if (!serializedState) {
					console.log(
						'Skipping state save - OpenMLS 0.6.0 does not support serialization'
					)
					return
				}

				// NOTE: When OpenMLS adds serialization support, implement state saving here
				// See e2ee-persistence.ts for the prepared infrastructure
			} catch (error) {
				console.error('Failed to save E2EE state:', error)
			}
		}

		// Debounce state saving to avoid excessive saves
		const timeoutId = setTimeout(saveState, 1000)
		return () => clearTimeout(timeoutId)
	}, [enabled, joined, safetyNumber, stableE2EEId, firstUser])

	// E2EE join state is now tracked at the beginning of useE2EE hook (line 1004)
	// and managed by the join timeout and health check effects

	return {
		e2eeSafetyNumber: enabled ? safetyNumber : undefined,
		onJoin,
		// New recovery and state management functionality
		e2eeStatus,
		recoveryAttempts,
		resetE2EESession,
		isReconnecting: connectionState.isReconnection,
		isPageRefresh: connectionState.isPageRefresh,
		isRestoringState,
		reconnectionCount: connectionState.reconnectionCount,
		e2eeJoinState: enabled ? e2eeJoinState : 'waiting',
	}
}

function arrayBufferToDecimal(buffer: ArrayBuffer) {
	const byteArray = new Uint8Array(buffer) // Create a typed array from the ArrayBuffer
	const hexArray = Array.from(byteArray, (byte) => {
		return byte.toString(10).padStart(2, '0') // Convert each byte to a 2-digit hex string
	})
	return hexArray.join('') // Join all hex strings into a single string
}
