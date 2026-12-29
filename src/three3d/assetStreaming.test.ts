import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createNewGame } from '../sim/engine';
import type { GameState, Trainset } from '../sim/types';
import { RollingStockTemplateCache } from './glbTemplateCache';
import { collectScene3DRollingStock, getConsistSpecIds } from './liveTrainSync';

const TEXTURE_BYTES = 64 * 64 * 4 * (4 / 3);

function makeTemplate(): { group: THREE.Group; texture: THREE.Texture; onDispose: () => void } {
  const texture = new THREE.Texture({ width: 64, height: 64 } as unknown as HTMLImageElement);
  const onDispose = vi.fn();
  texture.addEventListener('dispose', onDispose);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ map: texture })));
  return { group, texture, onDispose };
}

describe('RollingStockTemplateCache', () => {
  it('evicts the least recently used model and frees its GPU resources', () => {
    const cache = new RollingStockTemplateCache(TEXTURE_BYTES * 2.5);
    const first = makeTemplate();
    const second = makeTemplate();
    cache.store('CC201', 0, first.group);
    cache.store('CC203', 0, second.group);
    cache.get('CC201');
    cache.store('CC206', 0, makeTemplate().group);

    expect(cache.has('CC201')).toBe(true);
    expect(cache.has('CC203')).toBe(false);
    expect(second.onDispose).toHaveBeenCalledOnce();
    expect(first.onDispose).not.toHaveBeenCalled();
    expect(cache.bytes).toBeLessThanOrEqual(cache.budget);
  });

  it('never evicts a model that a consist still renders or that is pinned', () => {
    const cache = new RollingStockTemplateCache(TEXTURE_BYTES * 1.5);
    const shown = makeTemplate();
    cache.store('K1_EXEC', 0, shown.group);
    const release = cache.retain('K1_EXEC');
    cache.setPinned(['K3_STD']);
    cache.store('K3_STD', 0, makeTemplate().group);
    cache.store('P_POWER', 0, makeTemplate().group);
    expect(cache.has('K1_EXEC')).toBe(true);
    expect(cache.has('K3_STD')).toBe(true);
    expect(shown.onDispose).not.toHaveBeenCalled();

    cache.setPinned(['K3_STD', 'P_POWER']);
    release();
    release();
    expect(cache.has('K1_EXEC')).toBe(false);
    expect(shown.onDispose).toHaveBeenCalledOnce();
  });

  it('keeps all LODs of a spec together and drops LODs that arrive after eviction', () => {
    const cache = new RollingStockTemplateCache(TEXTURE_BYTES * 10);
    const lod1 = makeTemplate();
    cache.store('BB304', 0, makeTemplate().group);
    expect(cache.store('BB304', 1, lod1.group)).toBe(true);
    cache.setBudget(0);
    expect(lod1.onDispose).toHaveBeenCalledOnce();
    expect(cache.bytes).toBe(0);

    const orphan = makeTemplate();
    expect(cache.store('BB304', 2, orphan.group)).toBe(false);
    expect(orphan.onDispose).toHaveBeenCalledOnce();
  });
});

describe('collectScene3DRollingStock', () => {
  function makeGame(): GameState {
    const company = {
      name: 'Uji',
      code: 'UJ',
      primaryColor: '#005a9c',
      accentColor: '#ec7d00',
      tempoMode: 'easy' as const,
      startingHub: 'west' as const,
      createdAtRealMs: 0,
    };
    return createNewGame(company, 0, 42);
  }

  function withTrains(
    game: GameState,
    trains: Array<Partial<Trainset> & Pick<Trainset, 'id' | 'locoSpecId' | 'carriageSpecIds'>>
  ): GameState {
    return {
      ...game,
      trainsets: Object.fromEntries(
        trains.map((train) => [
          train.id,
          {
            code: train.id,
            name: train.id,
            livery: 'modern',
            status: 'parked',
            direction: 1,
            currentSegmentIndex: 0,
            segmentProgress: 0,
            lastStationId: 'CKP',
            ...train,
          } as Trainset,
        ])
      ),
    };
  }

  it('lists trains at the station first and scheduled trains by distance, without the rest', () => {
    const base = makeGame();
    const route = {
      id: 'R1',
      name: 'Uji',
      stationIds: ['CKP', 'PWK', 'GMR'],
      segmentIds: ['A', 'B'],
    } as unknown as GameState['routes'][string];
    const game = withTrains({ ...base, routes: { R1: route } }, [
      { id: 'far', locoSpecId: 'CC201', carriageSpecIds: ['K3_STD'], routeId: 'R1' },
      {
        id: 'near',
        locoSpecId: 'CC203',
        carriageSpecIds: ['K1_EXEC'],
        routeId: 'R1',
        currentSegmentIndex: 1,
      },
      {
        id: 'here',
        locoSpecId: 'CC206',
        carriageSpecIds: ['K1_LUXURY'],
        lastStationId: 'GMR',
        status: 'boarding',
      },
      { id: 'elsewhere', locoSpecId: 'BB304', carriageSpecIds: ['KKW_TANK'] },
    ]);
    const before = JSON.stringify(game.trainsets);

    const needs = collectScene3DRollingStock(game, { mode: 'station', stationId: 'GMR' });
    expect(needs.visible).toEqual(['CC206', 'K1_LUXURY']);
    expect(needs.upcoming).toEqual(['CC203', 'K1_EXEC', 'CC201', 'K3_STD']);
    expect(JSON.stringify(game.trainsets)).toBe(before);
  });

  it('applies the same model substitutions as the consist builder', () => {
    expect(
      getConsistSpecIds({
        locoSpecId: 'KRL_CLI_TC',
        carriageSpecIds: ['KRL_CLI_M', 'KRL_CLI_M', 'KRL_CLI_M'],
      })
    ).toEqual(['KRL_CLI_TC', 'KRL_CLI_M']);
    expect(getConsistSpecIds({ locoSpecId: 'UNKNOWN', carriageSpecIds: ['UNKNOWN'] })).toEqual([
      'CC201',
      'K3_STD',
    ]);
  });
});
