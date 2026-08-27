import * as migration_20260827_100149_initial from './20260827_100149_initial';

export const migrations = [
  {
    up: migration_20260827_100149_initial.up,
    down: migration_20260827_100149_initial.down,
    name: '20260827_100149_initial'
  },
];
