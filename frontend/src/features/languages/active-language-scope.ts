const activeLanguageByUser = new Map<string, number | null>();

export function setActiveLanguageScope(userId: string, languageId: number | null): void {
  activeLanguageByUser.set(userId, languageId);
}

export function getActiveLanguageScope(userId: string): number | null {
  return activeLanguageByUser.get(userId) ?? null;
}
