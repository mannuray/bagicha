import { CatalogueReader } from './catalogue-reader';
import { CatalogueRepository } from './catalogue.repository';
import { CATALOGUE_SEED } from './seed';
import type { CatalogueSeed } from './domain/types';

function setup(seed: CatalogueSeed) {
  const repo = {
    version: jest.fn(() => Promise.resolve(14)),
    loadSeed: jest.fn(() => Promise.resolve(seed)),
  };
  return {
    repo,
    reader: new CatalogueReader(repo as unknown as CatalogueRepository),
  };
}

describe('CatalogueReader', () => {
  it('reads every status and gives the version', async () => {
    const { reader, repo } = setup(CATALOGUE_SEED);
    const inventory = await reader.inventory();
    expect(repo.loadSeed).toHaveBeenCalledWith([
      'DRAFT',
      'APPROVED',
      'RETIRED',
    ]);
    expect(inventory.version).toBe(14);
    expect(inventory.crops.length).toBe(CATALOGUE_SEED.crops.length);
    expect(inventory.crops.every((e) => e.problems.length === 0)).toBe(true);
    expect(inventory.treeCare[0].key).toBe(CATALOGUE_SEED.treeCare[0].family);
    expect(inventory.seasonGuide[0].key).toBe(
      CATALOGUE_SEED.seasonGuide[0].region,
    );
    expect(inventory.perennialFlowers[0].key).toBe(
      CATALOGUE_SEED.perennialFlowers[0].family,
    );
  });

  it('marks one broken entry and still reads its neighbours', async () => {
    const [first, second, ...rest] = CATALOGUE_SEED.crops;
    const { windows: _dropped, ...broken } = second;
    const seed = {
      ...CATALOGUE_SEED,
      crops: [first, { ...broken, status: 'DRAFT' }, ...rest],
    } as CatalogueSeed;
    const { crops } = await setup(seed).reader.inventory();
    expect(crops[0].value).not.toBeNull();
    expect(crops[1]).toMatchObject({
      key: second.id,
      status: 'DRAFT',
      value: null,
    });
    expect(crops[1].problems.join(' ')).toContain('windows');
    expect(crops[2].value).not.toBeNull();
  });

  it("keeps each crop row's kind column, even when the row cannot be read", async () => {
    const [first, ...rest] = CATALOGUE_SEED.crops;
    const seed = {
      ...CATALOGUE_SEED,
      crops: [{ id: 'zz', kind: 'FLOWER', status: 'DRAFT' }, first, ...rest],
    } as unknown as CatalogueSeed;
    const { cropKinds } = await setup(seed).reader.inventory();
    expect(cropKinds.zz).toBe('FLOWER');
    expect(cropKinds[first.id]).toBe(first.kind);
  });
});
