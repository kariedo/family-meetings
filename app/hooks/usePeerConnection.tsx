import {
	PartyTracks,
	setLogLevel,
	type PartyTracksConfig,
} from 'partytracks/client'
import { useObservableAsValue } from 'partytracks/react'
import { useEffect, useMemo, useState } from 'react'
import { useStablePojo } from './useStablePojo'

setLogLevel('debug')

export const usePeerConnection = (config: PartyTracksConfig, retryKey = 0) => {
	const stableConfig = useStablePojo({
		...config,
		_retryTimestamp: retryKey, // Forces recreation when retryKey changes
	})
	const partyTracks = useMemo(() => {
		console.log('Creating new PartyTracks instance', { retryKey })
		return new PartyTracks(stableConfig)
	}, [stableConfig, retryKey])
	const peerConnection = useObservableAsValue(partyTracks.peerConnection$)

	const [iceConnectionState, setIceConnectionState] =
		useState<RTCIceConnectionState>('new')

	useEffect(() => {
		if (!peerConnection) return
		setIceConnectionState(peerConnection.iceConnectionState)
		const iceConnectionStateChangeHandler = () => {
			setIceConnectionState(peerConnection.iceConnectionState)
		}
		peerConnection.addEventListener(
			'iceconnectionstatechange',
			iceConnectionStateChangeHandler
		)
		return () => {
			peerConnection.removeEventListener(
				'iceconnectionstatechange',
				iceConnectionStateChangeHandler
			)
		}
	}, [peerConnection])

	return {
		partyTracks,
		iceConnectionState,
	}
}
