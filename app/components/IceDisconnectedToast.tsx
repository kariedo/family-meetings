import Toast, { Root } from '~/components/Toast'
import { useConditionForAtLeast } from '~/hooks/useConditionForAtLeast'
import { useRoomContext } from '../hooks/useRoomContext'
import { Button } from './Button'
import { Icon } from './Icon/Icon'

export function IceDisconnectedToast() {
	const { iceConnectionState, retryConnection } = useRoomContext()

	const disconnectedForAtLeastTwoSeconds = useConditionForAtLeast(
		iceConnectionState === 'disconnected',
		2000
	)

	// Show retry button after 10 seconds of disconnection
	const disconnectedForRetry = useConditionForAtLeast(
		iceConnectionState === 'disconnected',
		10000
	)

	if (!disconnectedForAtLeastTwoSeconds) {
		return null
	}

	return (
		<Root duration={Infinity}>
			<div className="space-y-2 text-sm">
				<div className="font-bold">
					<Toast.Title className="flex items-center gap-2">
						<Icon type="WifiIcon" />
						ICE disconnected
					</Toast.Title>
				</div>
				{disconnectedForRetry && (
					<Button
						displayType="ghost"
						className="mt-2"
						onClick={retryConnection}
					>
						Reconnect
					</Button>
				)}
			</div>
		</Root>
	)
}
