import { Readable } from 'stream';
import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';

const getObject = jest.fn();
jest.mock('minio', () => ({
  Client: jest.fn(() => ({
    bucketExists: jest.fn(() => Promise.resolve(true)),
    setBucketPolicy: jest.fn(() => Promise.resolve()),
    getObject,
  })),
}));

import { MediaService } from './media.service';

const FILE = '3f2c9a1e-7b4d-4c2a-9e1f-0a1b2c3d4e5f.jpg';

function service(): MediaService {
  const config = {
    get: (_k: string, fallback?: unknown) => fallback,
  } as unknown as ConfigService;
  return new MediaService(config, {
    warn: jest.fn(),
    info: jest.fn(),
  } as unknown as PinoLogger);
}

describe('MediaService.readOwnImage', () => {
  beforeEach(() => getObject.mockReset());

  it('returns the owner’s own upload as base64 JPEG', async () => {
    getObject.mockResolvedValue(
      Readable.from([Buffer.from('ab'), Buffer.from('c')]),
    );
    const s = service();
    await s.onModuleInit();
    await expect(
      s.readOwnImage(`chat/u1/${FILE}`, 'u1', 'chat'),
    ).resolves.toEqual({
      data: Buffer.from('abc').toString('base64'),
      mimeType: 'image/jpeg',
    });
  });

  it.each([
    [`chat/u2/${FILE}`, 'another owner'],
    [`journal/u1/${FILE}`, 'another kind'],
    ['chat/u1/../x.jpg', 'a malformed key'],
  ])('refuses %s (%s) without reading storage', async (key) => {
    await expect(
      service().readOwnImage(key, 'u1', 'chat'),
    ).rejects.toMatchObject({ reason: 'MEDIA_NOT_FOUND' });
    expect(getObject).not.toHaveBeenCalled();
  });
});
