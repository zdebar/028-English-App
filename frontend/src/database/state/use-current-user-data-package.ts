import type { DataPackageRequest, DataPackageValue } from './data-types';
import { useDataPackage } from './data-store';
import { useLanguageStore } from '@/features/languages/use-language-store';

export type CurrentUserDataPackageResult<Value> = Readonly<{
  data: Value | undefined;
  ready: boolean;
  loading: boolean;
  error: Error | null;
}>;

/** Exposes package data and status only while it belongs to the active user. */
export function useCurrentUserDataPackage<Request extends DataPackageRequest>(
  userId: string | null,
  request: Request,
): CurrentUserDataPackageResult<DataPackageValue<Request>> {
  const packageState = useDataPackage(request);
  const activeLanguageId = useLanguageStore((state) => state.userId === userId ? state.activeLanguageId : null);
  const isCurrentScope = Boolean(userId) &&
    packageState.userId === userId &&
    packageState.languageId === activeLanguageId;
  const ready = isCurrentScope && packageState.status === 'ready';

  return {
    data: ready ? packageState.data : undefined,
    ready,
    loading: Boolean(userId) && (!isCurrentScope || packageState.status === 'loading'),
    error: isCurrentScope && packageState.status === 'error' ? packageState.error : null,
  };
}
