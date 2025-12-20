import { getCamera, getMic, getScreenshare } from 'partytracks/client'
import { useObservable, useObservableAsValue } from 'partytracks/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocalStorage } from 'react-use'
import {
	useAudioBroadcastEnabled,
	useAudioInputDeviceId,
	useAudioInputDeviceLabel,
	useVideoBroadcastEnabled,
	useVideoInputDeviceId,
	useVideoInputDeviceLabel,
} from '~/hooks/globalPersistedState'
import blurVideoTrack from '~/utils/blurVideoTrack'
import noiseSuppression from '~/utils/noiseSuppression'

// FIX: Monkey-patch getUserMedia to force exact device constraints
// WHY: PartyTracks uses {deviceId: "id"} which allows browser to substitute devices
// This forces {deviceId: {exact: "id"}} to fail loudly when device is unavailable
if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
	const originalGetUserMedia = navigator.mediaDevices.getUserMedia.bind(
		navigator.mediaDevices
	)
	navigator.mediaDevices.getUserMedia = function (constraints) {
		console.log(
			'[getUserMedia] Original constraints:',
			JSON.stringify(constraints, null, 2)
		)

		// Create a copy to avoid mutating the original
		const modifiedConstraints = JSON.parse(JSON.stringify(constraints))

		// Force exact constraint for video deviceId
		if (
			modifiedConstraints.video &&
			typeof modifiedConstraints.video === 'object' &&
			'deviceId' in modifiedConstraints.video
		) {
			const deviceId = modifiedConstraints.video.deviceId
			// If deviceId is a plain string, force it to be exact
			if (typeof deviceId === 'string') {
				modifiedConstraints.video.deviceId = { exact: deviceId }
				console.log(
					'[getUserMedia FIX] Forced exact video deviceId constraint:',
					deviceId
				)
			}
		}

		// Force exact constraint for audio deviceId
		if (
			modifiedConstraints.audio &&
			typeof modifiedConstraints.audio === 'object' &&
			'deviceId' in modifiedConstraints.audio
		) {
			const deviceId = modifiedConstraints.audio.deviceId
			// If deviceId is a plain string, force it to be exact
			if (typeof deviceId === 'string') {
				modifiedConstraints.audio.deviceId = { exact: deviceId }
				console.log(
					'[getUserMedia FIX] Forced exact audio deviceId constraint:',
					deviceId
				)
			}
		}

		console.log(
			'[getUserMedia] Modified constraints:',
			JSON.stringify(modifiedConstraints, null, 2)
		)

		return originalGetUserMedia(modifiedConstraints)
			.then((stream) => {
				const videoTracks = stream.getVideoTracks()
				const audioTracks = stream.getAudioTracks()

				if (videoTracks.length > 0) {
					const videoTrack = videoTracks[0]
					const settings = videoTrack.getSettings()
					console.log('[SUCCESS] [getUserMedia] Video track acquired:', {
						label: videoTrack.label,
						deviceId: settings.deviceId,
						width: settings.width,
						height: settings.height,
						facingMode: settings.facingMode,
					})
				}

				if (audioTracks.length > 0) {
					const audioTrack = audioTracks[0]
					const settings = audioTrack.getSettings()
					console.log('[SUCCESS] [getUserMedia] Audio track acquired:', {
						label: audioTrack.label,
						deviceId: settings.deviceId,
					})
				}

				return stream
			})
			.catch((error) => {
				console.error('[FAIL] [getUserMedia]', {
					errorName: error.name,
					errorMessage: error.message,
					constraint: error.constraint,
				})

				// Provide user-friendly error messages
				if (error.name === 'OverconstrainedError') {
					console.error(
						'[ERROR] Device not available! The requested device is in use or unavailable.'
					)
					console.error('[INFO] Possible causes:')
					console.error(
						'   - Device is being used by another application (OBS, Zoom, etc.)'
					)
					console.error('   - Device was unplugged')
					console.error('   - Browser permissions changed')
					console.error('   - Hardware error')
				}

				throw error
			})
	}
	console.log('[SUCCESS] [getUserMedia FIX] Exact constraint enforcement installed')
}

// Error types for device access
export type UserMediaError =
	| 'NotAllowedError'
	| 'NotFoundError'
	| 'NotReadableError'
	| 'OverconstrainedError'
	| 'DevicesExhaustedError'
	| 'UnknownError'

const errorTypes: UserMediaError[] = [
	'NotAllowedError',
	'NotFoundError',
	'NotReadableError',
	'OverconstrainedError',
	'DevicesExhaustedError',
	'UnknownError',
]

const broadcastByDefault = true // Always start unmuted
export const mic = getMic({ broadcasting: broadcastByDefault })
export const camera = getCamera({
	broadcasting: false, // Don't auto-start - let restoration logic start with correct device
	constraints: { width: { ideal: 1280 }, height: { ideal: 720 } },
})
export const screenshare = getScreenshare({ audio: false })

function useNoiseSuppression() {
	const [suppressNoise, setSuppressNoise] = useLocalStorage(
		'suppress-noise',
		false
	)
	useEffect(() => {
		if (suppressNoise) mic.addTransform(noiseSuppression)
		return () => {
			mic.removeTransform(noiseSuppression)
		}
	}, [suppressNoise])

	return [suppressNoise, setSuppressNoise] as const
}

function useBlurVideo() {
	const [blurVideo, setBlurVideo] = useLocalStorage('blur-video', false)
	useEffect(() => {
		if (blurVideo) camera.addTransform(blurVideoTrack)
		return () => {
			camera.removeTransform(blurVideoTrack)
		}
	}, [blurVideo])

	return [blurVideo, setBlurVideo] as const
}

function useScreenshare() {
	const screenShareIsBroadcasting = useObservableAsValue(
		screenshare.video.isBroadcasting$,
		false
	)
	const startScreenShare = useCallback(() => {
		screenshare.startBroadcasting()
	}, [])
	const endScreenShare = useCallback(() => {
		screenshare.stopBroadcasting()
	}, [])

	return {
		screenShareEnabled: screenShareIsBroadcasting,
		startScreenShare,
		endScreenShare,
		screenShareVideoTrack$: screenshare.video.broadcastTrack$,
		screenShareVideoTrack: useObservableAsValue(
			screenshare.video.broadcastTrack$
		),
	}
}

export default function useUserMedia() {
	const [suppressNoise, setSuppressNoise] = useNoiseSuppression()
	const [blurVideo, setBlurVideo] = useBlurVideo()

	const [videoUnavailableReason, setVideoUnavailableReason] =
		useState<UserMediaError>()
	const [audioUnavailableReason, setAudioUnavailableReason] =
		useState<UserMediaError>()

	// Flags to prevent restoration from interfering with manual selection
	const [isManuallySelectingVideo, setIsManuallySelectingVideo] =
		useState(false)
	const [isManuallySelectingAudio, setIsManuallySelectingAudio] =
		useState(false)

	// Use refs to track selections (doesn't trigger re-renders, avoiding cascading effects)
	const selectedVideoDeviceIdRef = useRef<string | undefined>()
	const selectedAudioDeviceIdRef = useRef<string | undefined>()

	// Track current active devices from observable subscriptions
	// (camera.activeDevice$.value is always undefined - we need to use subscriptions)
	const currentActiveVideoDeviceRef = useRef<MediaDeviceInfo | undefined>()
	const currentActiveAudioDeviceRef = useRef<MediaDeviceInfo | undefined>()

	// Force update mechanism to trigger UI refresh without changing arrays
	const [, forceUpdate] = useState({})

	const {
		endScreenShare,
		startScreenShare,
		screenShareEnabled,
		screenShareVideoTrack,
		screenShareVideoTrack$,
	} = useScreenshare()

	// Get devices from PartyTracks observables
	const allMicDevices = useObservableAsValue(mic.devices$, []) ?? []
	const allCameraDevices = useObservableAsValue(camera.devices$, []) ?? []

	// Force filter by kind as backup to ensure correct device types
	// Use useMemo to prevent recreation and ensure stability in dependency arrays
	const micDevices = useMemo(
		() => (allMicDevices || []).filter((d) => d.kind === 'audioinput'),
		[allMicDevices]
	)
	const cameraDevices = useMemo(
		() => (allCameraDevices || []).filter((d) => d.kind === 'videoinput'),
		[allCameraDevices]
	)

	// Track current active devices from PartyTracks observables
	// (We need subscriptions because activeDevice$.value is always undefined)
	useEffect(() => {
		const subscription = camera.activeDevice$.subscribe((device) => {
			currentActiveVideoDeviceRef.current = device
		})
		return () => subscription.unsubscribe()
	}, [])

	useEffect(() => {
		const subscription = mic.activeDevice$.subscribe((device) => {
			currentActiveAudioDeviceRef.current = device
		})
		return () => subscription.unsubscribe()
	}, [])

	// Persistence: Load saved device preferences from localStorage
	// These hooks return [storedValue, setter] and automatically sync with localStorage
	// If no preference saved, returns undefined (won't interfere with PartyTracks default)
	const [savedVideoDeviceId, setSavedVideoDeviceId] = useVideoInputDeviceId()
	const [savedVideoDeviceLabel, setSavedVideoDeviceLabel] =
		useVideoInputDeviceLabel()
	const [savedAudioDeviceId, setSavedAudioDeviceId] = useAudioInputDeviceId()
	const [savedAudioDeviceLabel, setSavedAudioDeviceLabel] =
		useAudioInputDeviceLabel()

	// Persistence: Load saved broadcasting preferences from localStorage
	// If no preference saved, returns undefined (use default behavior)
	const [savedAudioBroadcasting, setSavedAudioBroadcasting] =
		useAudioBroadcastEnabled()
	const [savedVideoBroadcasting, setSavedVideoBroadcasting] =
		useVideoBroadcastEnabled()

	// RESTORATION LOGIC: Apply saved camera preference when devices are available
	useEffect(() => {
		// Skip if manually selecting to prevent interference with user action
		if (isManuallySelectingVideo) return

		// Skip if devices haven't been enumerated yet (empty array on first render)
		if (!cameraDevices || cameraDevices.length === 0) return

		// If no device preference saved, handle based on broadcasting preference
		if (!savedVideoDeviceId) {
			// Start unless user explicitly turned camera OFF
			// First-time users (undefined) get camera ON by default
			if (savedVideoBroadcasting !== false) {
				camera.startBroadcasting()
			}
			return
		}

		// Try to find the saved device in currently available devices
		const found = cameraDevices.find((d) => d.deviceId === savedVideoDeviceId)

		if (found) {
			// Check if device is already active - skip if so
			const currentActiveDeviceId =
				currentActiveVideoDeviceRef.current?.deviceId

			// Skip if the saved device is already active
			if (currentActiveDeviceId === savedVideoDeviceId) {
				// Start broadcasting unless user explicitly turned camera OFF
				if (
					savedVideoBroadcasting !== false &&
					!(camera.isBroadcasting$ as any).value
				) {
					camera.startBroadcasting()
				}
				return
			}

			// Device exists but NOT active: Apply the saved preference
			selectedVideoDeviceIdRef.current = found.deviceId

			// CRITICAL: PartyTracks can't switch devices while broadcasting
			// ALWAYS stop first to ensure clean device switch, then restart
			camera.stopBroadcasting()
			camera.setPreferredDevice(found)

			// Wait for preference to propagate before starting
			setTimeout(() => {
				// Start unless user explicitly turned camera OFF
				if (savedVideoBroadcasting !== false) {
					camera.startBroadcasting()
				}
			}, 50)
		} else {
			// Device NOT found: Was unplugged or no longer available
			// Clear the saved preference
			selectedVideoDeviceIdRef.current = undefined
			setSavedVideoDeviceId(undefined)
			setSavedVideoDeviceLabel(undefined)
		}

		// Dependencies: Re-run when saved preference changes OR when device list updates
	}, [
		savedVideoDeviceId,
		savedVideoBroadcasting,
		cameraDevices,
		isManuallySelectingVideo,
	])

	// RESTORATION LOGIC: Apply saved microphone preference when devices are available
	useEffect(() => {
		// Skip if manually selecting to prevent interference with user action
		if (isManuallySelectingAudio) return

		// Skip if devices haven't been enumerated yet
		if (!micDevices || micDevices.length === 0) return

		// If no preference saved, select the OS default device (prefixed with "Default -")
		if (!savedAudioDeviceId) {
			const defaultDevice = micDevices.find((d) =>
				d.label.startsWith('Default -')
			)
			if (defaultDevice) {
				mic.setPreferredDevice(defaultDevice)
			}
			return
		}

		// Try to find the saved device in currently available devices
		const found = micDevices.find((d) => d.deviceId === savedAudioDeviceId)

		if (found) {
			// Check if device is already active - skip if so
			const currentActiveDeviceId =
				currentActiveAudioDeviceRef.current?.deviceId

			// Skip if the saved device is already active
			if (currentActiveDeviceId === savedAudioDeviceId) return

			// Device exists but NOT active: Apply the saved preference
			selectedAudioDeviceIdRef.current = found.deviceId

			// CRITICAL: PartyTracks can't switch devices while broadcasting
			// ALWAYS stop first to ensure clean device switch, then restart if needed
			const wasBroadcasting = (mic.isBroadcasting$ as any).value
			mic.stopBroadcasting()
			mic.setPreferredDevice(found)

			// Wait for preference to propagate before starting
			setTimeout(() => {
				// Only restart if it was broadcasting before (respect initial state)
				if (wasBroadcasting) {
					mic.startBroadcasting()
				}
			}, 50)
		} else {
			// Device NOT found: Clear the saved preference
			selectedAudioDeviceIdRef.current = undefined
			setSavedAudioDeviceId(undefined)
			setSavedAudioDeviceLabel(undefined)
		}
	}, [savedAudioDeviceId, micDevices, isManuallySelectingAudio])

	// RESTORATION LOGIC: Apply saved audio broadcasting preference
	// This runs after device restoration to ensure correct device is active first
	useEffect(() => {
		// Skip if manually selecting to prevent interference
		if (isManuallySelectingAudio) return

		// Skip if no preference saved (use default behavior from PartyTracks)
		if (savedAudioBroadcasting === undefined) return

		// Apply the saved preference
		if (savedAudioBroadcasting) {
			mic.startBroadcasting()
		} else {
			mic.stopBroadcasting()
		}
	}, [savedAudioBroadcasting, isManuallySelectingAudio])

	useObservable(mic.error$, (e) => {
		const reason = errorTypes.includes(e.name as UserMediaError)
			? (e.name as UserMediaError)
			: 'UnknownError'
		if (reason === 'UnknownError') {
			console.error('Unknown error getting audio track: ', e)
		}
		setAudioUnavailableReason(reason)
		mic.stopBroadcasting()
	})

	useObservable(camera.error$, (e) => {
		const reason = errorTypes.includes(e.name as UserMediaError)
			? (e.name as UserMediaError)
			: 'UnknownError'
		if (reason === 'UnknownError') {
			console.error('Unknown error getting video track: ', e)
		}
		setVideoUnavailableReason(reason)
		camera.stopBroadcasting()
	})

	// Device Recovery Polling for Audio
	// WHY: After system wake, device becomes available after 2-5 seconds
	// WHAT: Auto-retry getUserMedia when device likely recovered
	// TIMING: Polls every 2s for max 10s (5 attempts) during error state
	useEffect(() => {
		if (!audioUnavailableReason) return // No error, nothing to poll

		console.log(
			'[Device Recovery] Starting polling for audio device recovery...'
		)

		const POLL_INTERVAL = 2000 // 2 seconds
		const MAX_POLLS = 5 // Stop after 10 seconds (5 attempts × 2s)
		let pollCount = 0

		const pollInterval = setInterval(() => {
			pollCount++
			console.log(
				`[Device Recovery] Audio polling attempt ${pollCount}/${MAX_POLLS}`
			)

			// Clear error state and retry
			setAudioUnavailableReason(undefined)
			mic.startBroadcasting()

			// Stop polling after max attempts
			if (pollCount >= MAX_POLLS) {
				console.log(
					'[Device Recovery] Max audio polling attempts reached, stopping'
				)
				clearInterval(pollInterval)
			}
		}, POLL_INTERVAL)

		return () => {
			console.log('[Device Recovery] Cleaning up audio polling interval')
			clearInterval(pollInterval)
		}
	}, [audioUnavailableReason])

	// Device Recovery Polling for Video
	// WHY: After system wake, device becomes available after 2-5 seconds
	// WHAT: Auto-retry getUserMedia when device likely recovered
	// TIMING: Polls every 2s for max 10s (5 attempts) during error state
	useEffect(() => {
		if (!videoUnavailableReason) return // No error, nothing to poll

		console.log(
			'[Device Recovery] Starting polling for video device recovery...'
		)

		const POLL_INTERVAL = 2000 // 2 seconds
		const MAX_POLLS = 5 // Stop after 10 seconds (5 attempts × 2s)
		let pollCount = 0

		const pollInterval = setInterval(() => {
			pollCount++
			console.log(
				`[Device Recovery] Video polling attempt ${pollCount}/${MAX_POLLS}`
			)

			// Clear error state and retry
			setVideoUnavailableReason(undefined)
			camera.startBroadcasting()

			// Stop polling after max attempts
			if (pollCount >= MAX_POLLS) {
				console.log(
					'[Device Recovery] Max video polling attempts reached, stopping'
				)
				clearInterval(pollInterval)
			}
		}, POLL_INTERVAL)

		return () => {
			console.log('[Device Recovery] Cleaning up video polling interval')
			clearInterval(pollInterval)
		}
	}, [videoUnavailableReason])

	// IMPORTANT: All useObservableAsValue calls must be at top level (Rules of Hooks)
	// We store results in variables and use refs to override when manually selected
	const observedAudioDeviceId = useObservableAsValue(
		mic.activeDevice$
	)?.deviceId
	const observedVideoDeviceId = useObservableAsValue(
		camera.activeDevice$
	)?.deviceId
	const audioStreamTrack = useObservableAsValue(mic.broadcastTrack$)
	const audioMonitorStreamTrack = useObservableAsValue(mic.localMonitorTrack$)
	const audioEnabled = useObservableAsValue(
		mic.isBroadcasting$,
		broadcastByDefault
	)
	const videoStreamTrack = useObservableAsValue(camera.broadcastTrack$)
	const videoEnabled = useObservableAsValue(camera.isBroadcasting$, false) // Start disabled, restoration will enable

	return {
		turnMicOn: () => {
			// Clear any previous error state before retry
			// WHY: Permanent error from line 360 blocks getUserMedia attempts after system wake
			// WHAT: Reset error state to allow fresh device access attempt
			// TIMING: Called when user clicks unmute button
			console.log('[Device Recovery] Clearing audio error state before retry')
			setAudioUnavailableReason(undefined)
			mic.startBroadcasting()
			setSavedAudioBroadcasting(true)
		},
		turnMicOff: () => {
			mic.stopBroadcasting()
			setSavedAudioBroadcasting(false)
		},
		audioStreamTrack,
		audioMonitorStreamTrack,
		audioEnabled,
		audioUnavailableReason,
		publicAudioTrack$: mic.broadcastTrack$,
		privateAudioTrack$: mic.localMonitorTrack$,
		audioDeviceId: selectedAudioDeviceIdRef.current ?? observedAudioDeviceId,
		audioInputDevices: micDevices || [],
		setAudioDeviceId: (deviceId: string) => {
			// Set flag to prevent restoration interference
			setIsManuallySelectingAudio(true)

			// Find device by ID in currently available devices
			const found = micDevices.find((d) => d.deviceId === deviceId)

			if (found) {
				// Update ref and force re-render
				selectedAudioDeviceIdRef.current = found.deviceId
				forceUpdate({})

				// Clear PartyTracks' localStorage preferences
				// (PartyTracks stores preferences that can interfere with setPreferredDevice)
				const ptKeys = Object.keys(localStorage).filter(
					(k) =>
						k.includes('partytracks') ||
						k.includes('preferred') ||
						k.includes('device')
				)
				ptKeys.forEach((key) => localStorage.removeItem(key))

				// Capture current broadcasting state BEFORE any changes
				// Use audioEnabled instead of .value to get proper fallback
				const wasBroadcasting = audioEnabled

				// Use disableSource() to force complete device reset
				mic.disableSource()
				mic.setPreferredDevice(found)

				// Wait for setPreferredDevice to take effect
				setTimeout(() => {
					mic.enableSource()

					// Restart only if it was broadcasting (respect user's mute state)
					if (wasBroadcasting) {
						mic.startBroadcasting()
					}

					// Persist both ID and label to localStorage
					setSavedAudioDeviceId(found.deviceId)
					setSavedAudioDeviceLabel(found.label)

					setTimeout(() => {
						setIsManuallySelectingAudio(false)
					}, 200)
				}, 100)
			} else {
				// Guard against unavailable device selection
				setIsManuallySelectingAudio(false)
			}
		},

		setVideoDeviceId: (deviceId: string) => {
			// Set flag to prevent restoration interference
			setIsManuallySelectingVideo(true)

			// Find device by ID in currently available devices
			const found = cameraDevices.find((d) => d.deviceId === deviceId)

			if (found) {
				// Update ref and force re-render
				selectedVideoDeviceIdRef.current = found.deviceId
				forceUpdate({})

				// Clear PartyTracks' localStorage preferences
				// (PartyTracks stores preferences that can interfere with setPreferredDevice)
				const ptKeys = Object.keys(localStorage).filter(
					(k) =>
						k.includes('partytracks') ||
						k.includes('preferred') ||
						k.includes('device')
				)
				ptKeys.forEach((key) => localStorage.removeItem(key))

				// Use disableSource() to force complete device reset
				camera.disableSource()
				camera.setPreferredDevice(found)

				// Wait for setPreferredDevice to take effect
				setTimeout(() => {
					camera.enableSource()
					camera.startBroadcasting()

					// Persist selection to localStorage
					setSavedVideoDeviceId(found.deviceId)
					setSavedVideoDeviceLabel(found.label)

					setTimeout(() => {
						setIsManuallySelectingVideo(false)
					}, 200)
				}, 100)
			} else {
				// Guard against unavailable device selection
				setIsManuallySelectingVideo(false)
			}
		},
		videoDeviceId: selectedVideoDeviceIdRef.current ?? observedVideoDeviceId,
		videoInputDevices: cameraDevices || [],
		turnCameraOn: () => {
			// Clear any previous error state before retry
			// WHY: Permanent error from line 371 blocks getUserMedia attempts after system wake
			// WHAT: Reset error state to allow fresh device access attempt
			// TIMING: Called when user clicks camera enable button
			console.log('[Device Recovery] Clearing video error state before retry')
			setVideoUnavailableReason(undefined)
			camera.startBroadcasting()
			setSavedVideoBroadcasting(true)
		},
		turnCameraOff: () => {
			camera.stopBroadcasting()
			setSavedVideoBroadcasting(false)
		},
		videoEnabled,
		videoUnavailableReason,
		blurVideo,
		setBlurVideo,
		suppressNoise,
		setSuppressNoise,
		videoTrack$: camera.broadcastTrack$,
		videoStreamTrack,

		startScreenShare,
		endScreenShare,
		screenShareVideoTrack,
		screenShareEnabled,
		screenShareVideoTrack$,
	}
}

export type UserMedia = ReturnType<typeof useUserMedia>
