import { type FC } from 'react'
import { useDeviceErrorMessage } from '~/hooks/useDeviceErrorMessage'
import { useRoomContext } from '~/hooks/useRoomContext'
import { Option, Select } from './Select'

export const VideoInputSelector: FC<{ id?: string }> = ({ id }) => {
	const getErrorMessage = useDeviceErrorMessage()
	const {
		userMedia: {
			videoUnavailableReason,
			videoDeviceId,
			setVideoDeviceId,
			videoInputDevices,
		},
	} = useRoomContext()

	if (videoUnavailableReason) {
		return (
			<div className="max-w-[40ch]">
				<Select
					tooltipContent={getErrorMessage(videoUnavailableReason)}
					id={id}
					defaultValue="unavailable"
				>
					<Option value={'unavailable'}>(Unavailable)</Option>
				</Select>
			</div>
		)
	}

	return (
		<div className="max-w-[40ch]">
			<Select value={videoDeviceId} onValueChange={setVideoDeviceId} id={id}>
				{videoInputDevices.map((d) => (
					<Option key={d.deviceId} value={d.deviceId}>
						{d.label}
					</Option>
				))}
			</Select>
		</div>
	)
}
