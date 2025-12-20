import type { FC } from 'react'
import { useDeviceErrorMessage } from '~/hooks/useDeviceErrorMessage'
import { useRoomContext } from '~/hooks/useRoomContext'
import { Option, Select } from './Select'

export const AudioInputSelector: FC<{ id?: string }> = ({ id }) => {
	const getErrorMessage = useDeviceErrorMessage()
	const {
		userMedia: {
			audioUnavailableReason,
			audioDeviceId,
			setAudioDeviceId,
			audioInputDevices,
		},
	} = useRoomContext()

	if (audioUnavailableReason) {
		return (
			<div className="max-w-[40ch]">
				<Select
					tooltipContent={getErrorMessage(audioUnavailableReason)}
					id={id}
					defaultValue="unavailable"
				>
					<Option value={'unavailable'}>(Unavailable)</Option>
				</Select>
			</div>
		)
	}

	if (!audioDeviceId) return null

	return (
		<div className="max-w-[40ch]">
			<Select id={id} value={audioDeviceId} onValueChange={setAudioDeviceId}>
				{audioInputDevices.map((d) => (
					<Option key={d.deviceId} value={d.deviceId}>
						{d.label}
					</Option>
				))}
			</Select>
		</div>
	)
}
