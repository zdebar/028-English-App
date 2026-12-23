import { useCallback, useEffect, useRef } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { useToastStore } from '@/features/toast/use-toast-store';
import config from '@/config/config';
import ControlButton from './ControlButton';

type HoldControlButtonProps = Readonly<{
  onConfirm: () => void | Promise<void>;
  disabled: boolean;
  icon: ReactNode;
  label: string;
  className: string;
  holdInfoText: string;
  successText: string;
  errorText: string;
  dataTestId?: string;
  children?: ReactNode;
}>;

const HOLD_DURATION_MS = config.practice.holdDuration;

export default function HoldControlButton({
  onConfirm,
  disabled,
  icon,
  label,
  className,
  holdInfoText,
  successText,
  errorText,
  dataTestId,
  children,
}: HoldControlButtonProps) {
  const showToast = useToastStore((state) => state.showToast);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef(false);

  const clearHoldTimer = useCallback(() => {
    if (timeoutRef.current !== null) {
      globalThis.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const handlePressStart = useCallback(() => {
    if (disabled) return;

    longPressTriggeredRef.current = false;
    clearHoldTimer();
    timeoutRef.current = globalThis.setTimeout(() => {
      timeoutRef.current = null;
      longPressTriggeredRef.current = true;

      void (async () => {
        try {
          await onConfirm();
          showToast(successText, 'success');
        } catch {
          showToast(errorText, 'error');
        }
      })();
    }, HOLD_DURATION_MS);
  }, [clearHoldTimer, disabled, errorText, onConfirm, showToast, successText]);

  const handlePressEnd = useCallback(() => {
    clearHoldTimer();
  }, [clearHoldTimer]);

  const handleClick = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      if (disabled) return;

      if (longPressTriggeredRef.current) {
        longPressTriggeredRef.current = false;
        return;
      }

      showToast(holdInfoText, 'info');
    },
    [disabled, holdInfoText, showToast],
  );

  useEffect(() => {
    return () => {
      clearHoldTimer();
    };
  }, [clearHoldTimer]);

  return (
    <ControlButton
      data-testid={dataTestId}
      icon={icon}
      label={label}
      className={className}
      onPointerDown={handlePressStart}
      onPointerUp={handlePressEnd}
      onPointerLeave={handlePressEnd}
      onPointerCancel={handlePressEnd}
      onClick={handleClick}
      disabled={disabled}
    >
      {children}
    </ControlButton>
  );
}
