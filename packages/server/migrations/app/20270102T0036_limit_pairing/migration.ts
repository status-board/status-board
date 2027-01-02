#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/219befbf2e249352a3db0b3be309733e2431474b43f293181f51bb4949eef9ec/contract';
import endContract from '../../snapshots/219befbf2e249352a3db0b3be309733e2431474b43f293181f51bb4949eef9ec/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/277957ee6c12c6809e97c793ed7a35856d144386c622baf3fa19ee43e7691c90/contract';
import startContract from '../../snapshots/277957ee6c12c6809e97c793ed7a35856d144386c622baf3fa19ee43e7691c90/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'Pairing',
        column: col('address', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
      this.createIndex({
        schema: 'public',
        table: 'Pairing',
        index: 'Pairing_address_idx_2629f7e3',
        columns: ['address'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
