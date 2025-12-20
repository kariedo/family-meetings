/* eslint-env worker */
/* eslint-disable no-undef */
// The worker has its own scope and no direct access to functions/objects of the global scope. We
// import the generated JS file to make `wasm_bindgen` available which we need to initialize our
// Wasm code.
importScripts('/e2ee/wasm-pkg/orange_mls_worker.js')

// Filter out known harmless MLS errors from SFU loopback (your own frames reflected back)
// WHY: OpenMLS internally calls console.error via wasm-bindgen before returning errors
// WHAT: These errors happen when trying to decrypt your own encrypted frames, which is expected
// IMPACT: Prevents console spam during screen sharing while keeping real errors visible
const originalConsoleError = console.error
console.error = (...args) => {
	const msg = args[0]?.toString?.() || ''
	// Filter out expected SFU loopback decryption errors
	if (
		msg.includes('wrong ratchet type') ||
		msg.includes('Ciphertext generation out of bounds') ||
		msg.includes('RatchetTypeError') ||
		msg.includes('own sender ratchet')
	) {
		return // Silently ignore - these are expected from SFU loopback
	}
	originalConsoleError.apply(console, args)
}

// NOTE: wasm_bindgen exports (processEvent, decryptFrame, etc.) are only available
// AFTER calling await wasm_bindgen(...). Do NOT destructure at top level!

// Load the Wasm file by awaiting the Promise returned by `wasm_bindgen`.
async function initWasmInWorker() {
	await wasm_bindgen('/e2ee/wasm-pkg/orange_mls_worker_bg.wasm')
	wasm_bindgen.initLogging()
}
const wasmIsReady = initWasmInWorker()

// Temporary in-memory state storage for reconnection handling
// This will be replaced by proper Rust state serialization
let temporaryMLSState = null

// Decryption pause flag for reconnection handling
// When true, decryption streams will silently drop frames instead of processing them
let decryptionPaused = false

// Health tracking state for detecting epoch mismatch (robotic voice issue)
// WHY: When DC commits group change, their epoch advances before others receive the commit
// WHAT: Track consecutive decryption failures to detect sustained epoch mismatch
// IMPACT: Triggers auto-recovery after ~2 seconds of failures (100 frames at 50fps)
let consecutiveDecryptFailures = 0
const DECRYPT_FAILURE_THRESHOLD = 100 // ~2 seconds at 50fps video
let healthDegradedNotified = false

// Frame-by-frame decrypt with health tracking
// WHY: Process frames in JS loop so we can detect failures and emit events
// WHAT: Calls Rust decryptFrame() per frame, tracks consecutive failures
// IMPACT: Enables auto-recovery when epoch mismatch causes sustained failures
async function processDecryptStreamWithHealth(readable, writable) {
	const reader = readable.getReader()
	const writer = writable.getWriter()

	try {
		while (true) {
			const { value: frame, done } = await reader.read()
			if (done) break

			// Skip processing if paused (during reconnection reset)
			// WHY: Prevents "SecretReuseError" when old encrypted frames arrive after re-keying
			if (decryptionPaused) {
				await writer.write(frame)
				continue
			}

			try {
				// Get frame data as Uint8Array and decrypt via Rust
				const inputData = new Uint8Array(frame.data)
				const outputData = wasm_bindgen.decryptFrame(inputData)

				// Track decryption health - empty output indicates failure
				// WHY: Video/audio frames are never truly empty, so empty = decryption failed
				if (outputData.length === 0) {
					consecutiveDecryptFailures++
					if (
						consecutiveDecryptFailures >= DECRYPT_FAILURE_THRESHOLD &&
						!healthDegradedNotified
					) {
						healthDegradedNotified = true
						console.warn(
							`Worker: Decryption health degraded - ${consecutiveDecryptFailures} consecutive failures`
						)
						postMessage({
							type: 'decryptionHealthDegraded',
							consecutiveFailures: consecutiveDecryptFailures,
						})
					}
				} else {
					// Reset on success
					// Only log for significant failures (>5) - single failures expected from SFU loopback
					if (consecutiveDecryptFailures > 5) {
						console.log(
							`Worker: Decryption recovered after ${consecutiveDecryptFailures} failures`
						)
					}
					consecutiveDecryptFailures = 0
					healthDegradedNotified = false
				}

				// Update frame data and write to output stream
				frame.data = outputData.buffer
				await writer.write(frame)
			} catch (frameError) {
				// Log but continue processing - don't break the loop
				console.error('Worker: Error processing decrypt frame:', frameError)
				// Pass original frame through on error
				await writer.write(frame)
			}
		}
	} catch (streamError) {
		console.error('Worker: Decrypt stream error:', streamError)
	} finally {
		reader.releaseLock()
		writer.releaseLock()
	}
}

// Frame-by-frame encrypt (no health tracking needed - encrypt failures are different)
// WHY: Consistency with decrypt path and allows future health tracking if needed
async function processEncryptStream(readable, writable) {
	const reader = readable.getReader()
	const writer = writable.getWriter()

	try {
		while (true) {
			const { value: frame, done } = await reader.read()
			if (done) break

			try {
				const inputData = new Uint8Array(frame.data)
				const outputData = wasm_bindgen.encryptFrame(inputData)
				frame.data = outputData.buffer
				await writer.write(frame)
			} catch (frameError) {
				// Log but continue processing - don't break the loop
				console.error('Worker: Error processing encrypt frame:', frameError)
				// Pass original frame through on error
				await writer.write(frame)
			}
		}
	} catch (streamError) {
		console.error('Worker: Encrypt stream error:', streamError)
	} finally {
		reader.releaseLock()
		writer.releaseLock()
	}
}

// This is a thin wrapper around the Rust worker. This forwards all received events to processEvent,
// and returns the value via self.postMessage
onmessage = async (event /* MessageEvent */) => {
	// Health check ping-pong - handle BEFORE waiting for WASM ready
	// WHY: Proves JavaScript worker thread is alive, even if WASM is stuck loading
	// WHAT: Responds immediately with pong to help main thread detect dead workers
	if (event.data.type === 'ping') {
		postMessage({
			type: 'pong',
			timestamp: Date.now(),
			wasmReady: wasmIsReady !== undefined,
		})
		return
	}

	// Need to load WASM before doing anything
	await wasmIsReady

	// Handle new state serialization messages with temporary JavaScript implementation
	// CRITICAL LIMITATION: OpenMLS 0.6.0 does NOT support MLS state serialization
	// WHY: OpenMLS 0.6.0 uses in-memory StorageProvider trait, no serde serialization traits
	// IMPACT: Page refresh requires full rejoin flow (1.5 second delay) instead of instant restoration
	// WHEN CAN THIS BE FIXED: When OpenMLS adds serialization support OR we implement custom StorageProvider
	if (event.data.type === 'serializeState') {
		// Return null to indicate no state available
		// In a future Rust implementation with serialization support, this would:
		// 1. Serialize MlsGroup state
		// 2. Serialize signing keys
		// 3. Serialize credentials
		// 4. Return all as Uint8Array
		postMessage({
			type: 'serializedState',
			state: null,
			canRestore: false,
			reason: 'OpenMLS 0.6.0 in-memory storage cannot be serialized',
		})
		return
	}

	if (event.data.type === 'restoreState') {
		// Cannot restore state due to OpenMLS 0.6.0 limitations
		// WHY: MlsGroup state is managed by in-memory StorageProvider, not serializable
		// IMPACT: User will trigger rejoin flow with 1.5 second delay
		postMessage({
			type: 'stateRestored',
			success: false,
			error:
				'OpenMLS 0.6.0 does not support state restoration - rejoin required',
		})
		return
	}

	if (event.data.type === 'validateState') {
		// Always return false because state serialization is not supported
		// WHY: No MLS state is ever saved (see serializeState handler above)
		// WHAT: This triggers the reconnection reset flow (pause decryption, remove, re-add)
		// IMPACT: Every reconnection takes 1.5 seconds to rejoin E2EE group
		postMessage({
			type: 'stateValidation',
			isValid: false,
			reason: 'OpenMLS 0.6.0 does not support state serialization',
		})
		return
	}

	if (event.data.type === 'pauseDecryption') {
		console.log('Worker: Pausing decryption during reconnection reset')
		decryptionPaused = true
		postMessage({ type: 'decryptionPaused' })
		return
	}

	if (event.data.type === 'resumeDecryption') {
		console.log('Worker: Resuming decryption after reconnection reset')
		decryptionPaused = false
		postMessage({ type: 'decryptionResumed' })
		return
	}

	// Reset health tracking state after recovery completes
	// WHY: Called by main thread after e2eeReconnectionReset flow finishes
	// WHAT: Resets failure counter so we can detect future epoch mismatches
	if (event.data.type === 'resetDecryptHealth') {
		console.log('Worker: Resetting decryption health tracking')
		consecutiveDecryptFailures = 0
		healthDegradedNotified = false
		postMessage({ type: 'decryptHealthReset' })
		return
	}

	// Handle encrypt/decrypt streams with JS-level processing (not Rust loop)
	// WHY: Allows health tracking - we can inspect each frame result
	// WHAT: Process frames in JS, call Rust per-frame, track failures
	if (event.data.type === 'encryptStream') {
		await wasmIsReady
		processEncryptStream(event.data.in, event.data.out)
		return
	}

	if (event.data.type === 'decryptStream') {
		// NOTE: Do NOT return early when paused - the loop handles pause by passing frames through
		// The stream must be connected regardless, otherwise frames never flow
		await wasmIsReady
		processDecryptStreamWithHealth(event.data.in, event.data.out)
		return
	}

	// Process normal events through the Rust worker
	try {
		// Process the event and get a response of the form [objects, buffers]
		// where objects are the values to post to the main thread, and buffers are the lists of of
		// ArrayBuffers that need to be transfered
		const [objects, buffers] = await wasm_bindgen.processEvent(event.data)

		// ADDITION: Emit confirmation after Welcome processing completes
		// WHY: Main thread can detect if Welcome succeeded or failed
		// WHAT: Not changing signature, just adding extra message for observability
		if (event.data.type === 'recvMlsWelcome') {
			const success = objects.length > 0 // Rust returns objects only if processing succeeded
			console.log('[E2EE Worker] Welcome processing completed:', {
				success,
				objectCount: objects.length,
			})

			postMessage({
				type: 'welcomeProcessed',
				success,
				objectCount: objects.length,
				timestamp: Date.now(),
			})
		}

		// Post all the messages back to the main thread
		for (const i in objects) {
			postMessage(objects[i], buffers[i])
		}
	} catch (error) {
		console.error('Worker: Error processing event:', error)

		// ADDITION: Report Welcome processing errors
		// WHY: Surfacing errors helps debugging stuck states
		if (event.data.type === 'recvMlsWelcome') {
			postMessage({
				type: 'welcomeProcessed',
				success: false,
				error: error.message || String(error),
				timestamp: Date.now(),
			})
		}

		// Don't crash the worker, just log the error
	}
}

// Handler for RTCRtpScriptTransforms (Firefox uses bc it doesn't have createEncodedStream).
// This just repackages the event and sends it to onmessage.
self.onrtctransform = async (event /* RTCTransformEvent */) => {
	const transformer = event.transformer
	const repackagedEvent = {
		data: {
			type: transformer.options.operation,
			in: transformer.readable,
			out: transformer.writable,
		},
	}
	// Pass it to handler we defined above
	await self.onmessage(repackagedEvent)
}

postMessage({ type: 'workerReady' })
