#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/219befbf2e249352a3db0b3be309733e2431474b43f293181f51bb4949eef9ec/contract';
import startContract from '../../snapshots/219befbf2e249352a3db0b3be309733e2431474b43f293181f51bb4949eef9ec/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/cceda91f790bed26224508d7e2a9d3b3e32b9f9c51c37492e8ab6cb5cba80117/contract';
import endContract from '../../snapshots/cceda91f790bed26224508d7e2a9d3b3e32b9f9c51c37492e8ab6cb5cba80117/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'PushLimit',
        columns: [
          col('orgId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('usedUntil', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['orgId'])],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
