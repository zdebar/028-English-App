import { TEXTS } from '@/locales/cs';
import type { JSX, ReactNode } from 'react';
import Card from './Card';
import { CardHeader } from './CardHeader';
import CardHeaderTitle from './CardHeaderTitle';

type OverviewCardProps = Readonly<{
  title?: string;
  loading?: boolean;
  onClose?: () => void;
  className?: string;
  children?: ReactNode;
  titleAlignment?: 'left' | 'center';
  headingLevel?: 1 | 2;
}>;

const DEFAULT_OVERVIEW_CARD_PROPS = {
  loading: false,
  className: '',
} as const;

/**
 * Displays a card whose title is the page-level heading.
 *
 * @param title Text displayed as the page heading.
 * @param loading Whether the title data is loading.
 * @param onClose Function to call when closing the card.
 * @param className Additional CSS classes for custom styling.
 * @param children Content to be displayed inside the content area.
 * @param titleAlignment Alignment of the page heading.
 * @param headingLevel Heading level for a nested card view.
 * @returns The rendered OverviewCard component.
 */
export default function OverviewCard(props: OverviewCardProps): JSX.Element {
  const {
    title,
    loading,
    onClose,
    className,
    children,
    titleAlignment = 'left',
    headingLevel = 1,
  } = { ...DEFAULT_OVERVIEW_CARD_PROPS, ...props };

  return (
    <Card className={className}>
      <CardHeader onClose={onClose}>
        <CardHeaderTitle alignment={titleAlignment} level={headingLevel}>
          {getOverviewCardTitle(title, loading)}
        </CardHeaderTitle>
      </CardHeader>
      {children}
    </Card>
  );
}

function getOverviewCardTitle(title: string | undefined, loading: boolean): string {
  if (title !== undefined) return title;
  return loading ? TEXTS.loadingMessage : TEXTS.notAvailable;
}
