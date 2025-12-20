import { useFetcher, useParams } from '@remix-run/react'
import type { FC } from 'react'
import { useTranslation } from 'react-i18next'
import useCopyToClipboard from '~/hooks/useCopyToClipboard'
import { useRoomContext } from '~/hooks/useRoomContext'
import type { BugReportInfo } from '~/routes/api.bugReport'
import { Button } from './Button'
import {
	Description,
	Dialog,
	DialogContent,
	DialogOverlay,
	DialogTitle,
	Portal,
} from './Dialog'
import { Label } from './Label'
import { TextArea } from './TextArea'

interface ReportBugDialogProps {
	onOpenChange?: (open: boolean) => void
}

export const ReportBugDialog: FC<ReportBugDialogProps> = ({ onOpenChange }) => {
	return (
		<Dialog open onOpenChange={onOpenChange}>
			<Portal>
				<DialogOverlay />
				<DialogContent>
					<ReportBugForm />
				</DialogContent>
			</Portal>
		</Dialog>
	)
}

const ReportBugForm: FC<{}> = () => {
	const { t } = useTranslation('components')
	const { Form, data, state } = useFetcher()
	const { room, roomHistory } = useRoomContext()
	const { roomName } = useParams()
	const { identity } = room

	const info: BugReportInfo = {
		roomName,
		identity,
		roomHistory,
		url: typeof location !== 'undefined' ? location.href : undefined,
	}

	const [copied, copy] = useCopyToClipboard()

	const infoString = JSON.stringify(info, null, 2)

	return data ? (
		<div className="space-y-4">
			<DialogTitle>{t('bugReport.thankYou')}</DialogTitle>
			<Description>{t('bugReport.submitted')}</Description>
		</div>
	) : (
		<div className="space-y-4">
			<DialogTitle>{t('bugReport.title')}</DialogTitle>
			<Description>{t('bugReport.description')}</Description>
			<details className="cursor-pointer">
				<summary className="text-sm text-zinc-500 dark:text-zinc-400">
					{t('bugReport.debugInfo')}
				</summary>
				<div className="space-y-4">
					{/* Empty div so the button gets padding top from stack */}
					<div></div>
					<Button
						className="text-sm"
						onClick={() => {
							copy(infoString)
						}}
					>
						{copied ? t('bugReport.copied') : t('bugReport.copy')}
					</Button>
					<TextArea rows={10} readOnly defaultValue={infoString}></TextArea>
				</div>
			</details>

			<Form method="post" action="/api/bugReport">
				<div className="space-y-4">
					<Label className="font-bold">{t('bugReport.descriptionLabel')}</Label>
					<TextArea name="description" rows={8}></TextArea>
				</div>
				<input name="info" type="hidden" value={JSON.stringify(info)} />
				<Button
					className="mt-4 text-sm"
					type="submit"
					disabled={state === 'submitting'}
				>
					{state === 'submitting'
						? t('bugReport.submitting')
						: t('bugReport.submit')}
				</Button>
			</Form>
		</div>
	)
}
