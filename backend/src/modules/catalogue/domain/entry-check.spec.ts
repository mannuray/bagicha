import { z } from 'zod';
import { checkEntries } from './entry-check';

const schema = z.object({
  key: z.string(),
  name: z.string(),
  status: z.string(),
});

describe('checkEntries', () => {
  it('checks each row on its own and keeps their order', () => {
    const checked = checkEntries(
      [
        { key: 'a', name: 'Aam', status: 'APPROVED' },
        { key: 'b', status: 'DRAFT' },
        { key: 'c', name: 'Chiku', status: 'RETIRED' },
      ],
      schema,
      (row) => String(row.key),
    );
    expect(checked.map((e) => e.key)).toEqual(['a', 'b', 'c']);
    expect(checked[0]).toEqual({
      key: 'a',
      status: 'APPROVED',
      value: { key: 'a', name: 'Aam', status: 'APPROVED' },
      problems: [],
    });
    expect(checked[1]).toMatchObject({
      key: 'b',
      status: 'DRAFT',
      value: null,
    });
    expect(checked[1].problems).toEqual([expect.stringMatching(/^name: /)]);
    expect(checked[2].status).toBe('RETIRED');
  });

  it('treats a row with no usable status as a draft', () => {
    const [entry] = checkEntries([{ key: 'x', name: 'X' }], schema, (row) =>
      String(row.key),
    );
    expect(entry.status).toBe('DRAFT');
    expect(entry.value).toBeNull();
  });
});
