import { VisuallyHidden } from '@radix-ui/react-visually-hidden'
import type { FC } from 'react'
import { useTranslation } from 'react-i18next'
import { useKey } from 'react-use'
import { useDeviceErrorMessage } from '~/hooks/useDeviceErrorMessage'
import { useRoomContext } from '~/hooks/useRoomContext'
import { metaKey } from '~/utils/metaKey'
import type { ButtonProps } from './Button'
import { Button } from './Button'
import { Icon } from './Icon/Icon'
import { Tooltip } from './Tooltip'

export const CameraButton: FC<ButtonProps> = ({ onClick, ...rest }) => {
	const { t } = useTranslation('components')
	const {
		audioOnlyMode,
		setAudioOnlyMode,
		userMedia: {
			turnCameraOff,
			turnCameraOn,
			videoEnabled,
			videoUnavailableReason,
		},
	} = useRoomContext()

	const toggle = () => {
		videoEnabled ? turnCameraOff() : turnCameraOn()
	}

	useKey((e) => {
		if (e.key === 'e' && e.metaKey) {
			e.preventDefault()
			return true
		}
		return false
	}, toggle)

	const getErrorMessage = useDeviceErrorMessage()
	const videoUnavailableMessage = videoUnavailableReason
		? getErrorMessage(videoUnavailableReason)
		: null

	return (
		<Tooltip
			content={
				videoUnavailableMessage ??
				t(videoEnabled ? 'controls.turnCameraOff' : 'controls.turnCameraOn', {
					shortcut: `${metaKey}E`,
				})
			}
		>
			<Button
				displayType={videoEnabled ? 'secondary' : 'danger'}
				disabled={!!videoUnavailableMessage}
				onClick={(e) => {
					if (audioOnlyMode) {
						setAudioOnlyMode(false)
					}
					toggle()
					onClick && onClick(e)
				}}
				{...rest}
			>
				<VisuallyHidden>
					{t(
						videoEnabled ? 'controls.turnCameraOff' : 'controls.turnCameraOn',
						{
							shortcut: `${metaKey}E`,
						}
					)}
				</VisuallyHidden>
				<Icon type={videoEnabled ? 'videoOn' : 'videoOff'} />
			</Button>
		</Tooltip>
	)
}
