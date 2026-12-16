import type { JSX, ReactNode } from 'react';

type CardHeaderTitleProps = Readonly<{
  children: ReactNode;
  alignment?: 'left' | 'center';
  level?: 1 | 2;
}>;

/** Renders a visible heading in a card header. */
export default function CardHeaderTitle({
  children,
  alignment = 'left',
  level = 1,
}: CardHeaderTitleProps): JSX.Element {
  const Heading = level === 1 ? 'h1' : 'h2';

  return (
    <Heading
      className={[
        'bg-inherit border-disabled-light text-light m-0 h-button flex min-w-0 flex-1 cursor-default items-center overflow-hidden border border-dashed px-4 font-body text-base font-normal tracking-wide text-ellipsis whitespace-nowrap dark:border-disabled-dark dark:text-dark',
        alignment === 'center' ? 'justify-center text-center' : 'justify-start',
      ].join(' ')}
    >
      {children}
    </Heading>
  );
}
