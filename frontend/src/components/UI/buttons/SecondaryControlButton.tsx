import type { ButtonHTMLAttributes, JSX, ReactNode } from 'react';

type SecondaryControlButtonProps = Readonly<
  ButtonHTMLAttributes<HTMLButtonElement> & {
    children: ReactNode;
  }
>;

export default function SecondaryControlButton({
  children,
  className = '',
  title,
  type = 'button',
  'aria-label': ariaLabel,
  ...rest
}: SecondaryControlButtonProps): JSX.Element {
  const buttonClassName = [
    'secondary-control-button relative min-h-button min-w-[var(--size-button)] flex cursor-pointer items-center justify-center rounded-full disabled:cursor-default disabled:text-disabled-light dark:disabled:text-disabled-dark enabled:hover:bg-button-light dark:enabled:hover:bg-button-dark enabled:hover:brightness-103 enabled:hover:saturate-98 dark:enabled:hover:brightness-112',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      {...rest}
      type={type}
      className={buttonClassName}
      title={title}
      aria-label={ariaLabel ?? title}
    >
      {children}
    </button>
  );
}
