import { ARIA_TEXTS } from '@/locales/cs';
import { useToastStore, type ToastType } from './use-toast-store';
import type { JSX } from 'react';

const typeStyles = {
  success:
    'bg-success-light hover:bg-success-hover-light dark:hover:bg-success-hover-dark focus-visible:bg-success-hover-light dark:focus-visible:bg-success-hover-dark',
  error:
    'bg-error-light hover:bg-error-hover-light dark:hover:bg-error-hover-dark focus-visible:bg-error-hover-light dark:focus-visible:bg-error-hover-dark',
  info: 'bg-info-light hover:bg-info-hover-light dark:hover:bg-info-hover-dark focus-visible:bg-info-hover-light dark:focus-visible:bg-info-hover-dark',
};

type ToastProps = Readonly<{
  message: string;
  type?: ToastType;
}>;

/**
 * Toast component for displaying brief notification messages.
 *
 * @param message The notification message.
 * @param type The type of toast ("success", "error", or "info"). Defaults to "info".
 * @returns A styled notification that dismisses when clicked.
 */
export default function Toast({ message, type = 'info' }: ToastProps): JSX.Element {
  const hideToast = useToastStore((state) => state.hideToast);

  return (
    <button
      type="button"
      aria-label={ARIA_TEXTS.dismissNotification}
      onClick={hideToast}
      className={`text-dark min-h-input absolute top-0 right-0 z-300 flex w-fit max-w-full cursor-pointer items-center px-4 text-left focus-visible:outline-none ${typeStyles[type]}`}
    >
      {message}
    </button>
  );
}
