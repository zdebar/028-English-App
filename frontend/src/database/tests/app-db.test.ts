import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  versions: [] as Array<{ number: number; schema?: Record<string, string> }>,
}));

vi.mock('dexie', () => ({
  default: class DexieMock {
    constructor(_name: string) {}

    version(number: number) {
      const definition: { number: number; schema?: Record<string, string> } = { number };
      mocks.versions.push(definition);
      return {
        stores: (schema: Record<string, string>) => {
          definition.schema = schema;
          return this;
        },
      };
    }
  },
}));

import AppDB from '@/database/models/app-db';

describe('AppDB schema', () => {
  beforeEach(() => {
    mocks.versions.length = 0;
  });

  it('declares one current schema with per-user lesson rows', () => {
    new AppDB();

    expect(mocks.versions).toHaveLength(1);
    expect(mocks.versions[0]).toMatchObject({
      number: 1,
      schema: {
        levels: 'id, sort_order',
        notes: 'id',
        user_items: expect.stringContaining('[user_id+item_id]'),
        user_lessons: '[user_id+id]',
        metadata: '[table_name+user_id]',
      },
    });
    expect(mocks.versions[0]?.schema).not.toHaveProperty('lessons');
  });
});
