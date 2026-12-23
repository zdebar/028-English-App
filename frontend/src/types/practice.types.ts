export type ReviewKind = 'grammar' | 'vocabulary';
export type ReviewDirection = 'source_to_target' | 'target_to_source';
export type ReviewDueCounts = Readonly<Record<ReviewKind, Readonly<Record<ReviewDirection, number>>>>;
