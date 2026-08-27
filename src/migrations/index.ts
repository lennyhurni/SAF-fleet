import * as migration_20260827_100149_initial from './20260827_100149_initial';
import * as migration_20260827_122807_single_operator_schema from './20260827_122807_single_operator_schema';

export const migrations = [
  {
    up: migration_20260827_100149_initial.up,
    down: migration_20260827_100149_initial.down,
    name: '20260827_100149_initial',
  },
  {
    up: migration_20260827_122807_single_operator_schema.up,
    down: migration_20260827_122807_single_operator_schema.down,
    name: '20260827_122807_single_operator_schema',
  },
];
