import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'

export interface EnsurePermissionsProps {
	children?: ReactNode
}

type PermissionState = 'denied' | 'granted' | 'prompt' | 'unable-to-determine'

async function getExistingPermissionState(): Promise<PermissionState> {
	try {
		const query = await navigator.permissions.query({
			name: 'microphone' as any,
		})
		return query.state
	} catch (error) {
		return 'unable-to-determine'
	}
}

export function EnsurePermissions(props: EnsurePermissionsProps) {
	const { t } = useTranslation(['components', 'common'])
	const [permissionState, setPermissionState] =
		useState<PermissionState | null>(null)

	const mountedRef = useRef(true)

	useEffect(() => {
		getExistingPermissionState().then((result) => {
			if (mountedRef.current) setPermissionState(result)
		})
		return () => {
			mountedRef.current = false
		}
	}, [])

	if (permissionState === null) return null

	if (permissionState === 'denied') {
		return (
			<div className="grid items-center h-full">
				<div className="mx-auto space-y-2 max-w-80">
					<h1 className="text-2xl font-bold">
						{t('permissions.permissionDenied')}
					</h1>
					<p>{t('permissions.reEnablePermission')}</p>
				</div>
			</div>
		)
	}

	if (permissionState === 'prompt') {
		return (
			<div className="grid items-center h-full">
				<div className="mx-auto max-w-80">
					<p className="mb-8">{t('permissions.grantPermissionText')}</p>
					<Button
						onClick={() => {
							navigator.mediaDevices
								.getUserMedia({
									video: true,
									audio: true,
								})
								.then((ms) => {
									if (mountedRef.current) setPermissionState('granted')
									ms.getTracks().forEach((t) => t.stop())
								})
								.catch(() => {
									if (mountedRef.current) setPermissionState('denied')
								})
						}}
					>
						{t('common:actions.allowAccess', { ns: 'common' })}
					</Button>
				</div>
			</div>
		)
	}

	return props.children
}
