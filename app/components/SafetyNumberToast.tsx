import { VisuallyHidden } from '@radix-ui/react-visually-hidden'
import { useTranslation } from 'react-i18next'
import Toast from '~/components/Toast'
import { Icon } from './Icon/Icon'

export function SafetyNumberToast(props: { safetyNumber: string }) {
	const { t } = useTranslation('components')
	return (
		<div className="flex items-center justify-center gap-2 text-sm">
			<Toast.Title className="flex items-center gap-1 ">
				<Icon type="lockClosed" /> {t('e2ee.safetyNumber')}:{' '}
				<span className="tabular-nums tracking-wider font-semibold">
					{props.safetyNumber}
				</span>
			</Toast.Title>
			<Toast.Close className="flex items-center justify-center w-5 h-5 px-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-600">
				<span aria-hidden>×</span>
				<VisuallyHidden>
					{t('common:actions.dismiss', { ns: 'common' })}
				</VisuallyHidden>
			</Toast.Close>
		</div>
	)
}
