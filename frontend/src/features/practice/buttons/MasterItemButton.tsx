import SkipIcon from '@/components/UI/icons/SkipIcon';
import { TEXTS } from '@/locales/cs';
import HoldControlButton from './HoldControlButton';

type MasterItemButtonProps = Readonly<{
  onConfirm: () => void | Promise<void>;
  disabled: boolean;
  children?: React.ReactNode;
}>;

export default function MasterItemButton({ onConfirm, disabled, children }: MasterItemButtonProps) {
  return (
    <HoldControlButton
      onConfirm={onConfirm}
      disabled={disabled}
      icon={<SkipIcon />}
      label={TEXTS.complete}
      className="pos-help-top-left"
      holdInfoText={TEXTS.skipHoldInfoToast}
      successText={TEXTS.skipSuccessToast}
      errorText={TEXTS.skipErrorToast}
    >
      {children}
    </HoldControlButton>
  );
}
