import * as RadixCheckbox from '@radix-ui/react-checkbox'
import type { FC } from 'react'
import { cn } from '~/utils/style'
import { Icon } from './Icon/Icon'

export const Checkbox: FC<RadixCheckbox.CheckboxProps> = ({
	className,
	...rest
}) => (
	<RadixCheckbox.Root
		className={cn(
			'bg-zinc-100',
			'dark:bg-zinc-700',
			'border',
			'border-zinc-800',
			'w-6',
			'h-6',
			'flex',
			'items-center',
			'justify-center',
			'shadow',
			'hover:bg-mocha-400',
			'dark:hover:bg-mocha-700',
			'focus:shadow',
			className
		)}
		{...rest}
	>
		<RadixCheckbox.Indicator className="text-mocha-600 dark:text-mocha-400">
			<Icon type="CheckIcon" />
		</RadixCheckbox.Indicator>
	</RadixCheckbox.Root>
)
