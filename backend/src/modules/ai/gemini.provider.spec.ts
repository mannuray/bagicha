import { ConfigService } from '@nestjs/config';
import { PinoLogger } from 'nestjs-pino';
import { UpstreamError } from '../../common/errors';
import { Metrics } from '../../common/observability';
import type { AiCallEntry } from './ai-call-log';
import { GeminiClientFactory, GeminiProvider } from './gemini.provider';

function build(
  env: Record<string, string | undefined>,
  responseText: string | Error = '{"ok":true}',
  usageMetadata?: object,
) {
  const text = () => {
    if (responseText instanceof Error) throw responseText;
    return responseText;
  };
  const generateContent = jest.fn(() =>
    Promise.resolve({ response: { text, usageMetadata } }),
  );
  const getGenerativeModel = jest.fn(() => ({ generateContent }));
  const factory: GeminiClientFactory = jest.fn(
    () => ({ getGenerativeModel }) as any,
  );
  const metrics = { aiCall: jest.fn() };
  const config = { get: (k: string) => env[k] } as unknown as ConfigService;
  const logger = { warn: jest.fn(), error: jest.fn() } as unknown as PinoLogger;
  const log = fakeLog();
  const provider = new GeminiProvider(
    config,
    metrics as unknown as Metrics,
    factory,
    logger,
    log,
  );
  return {
    provider,
    factory,
    generateContent,
    getGenerativeModel,
    metrics,
    log,
    logger,
  };
}

function fakeLog() {
  return {
    record: jest.fn((_entry: AiCallEntry) => Promise.resolve()),
    deleteBefore: jest.fn(() => Promise.resolve(0)),
  };
}

describe('GeminiProvider', () => {
  it('fails with AI_NOT_CONFIGURED and never builds a client when the key is missing', async () => {
    const { provider, factory, metrics } = build({ GEMINI_MODEL: 'm' });
    await expect(
      provider.generateJson({ feature: 'diagnose', prompt: 'p' }),
    ).rejects.toMatchObject({ reason: 'AI_NOT_CONFIGURED' });
    expect(factory).not.toHaveBeenCalled();
    expect(metrics.aiCall).toHaveBeenCalledWith('diagnose', 'not_configured');
  });

  it('fails with AI_NOT_CONFIGURED when the model is missing', async () => {
    const { provider } = build({ GEMINI_API_KEY: 'k' });
    await expect(
      provider.generateJson({ feature: 'identify', prompt: 'p' }),
    ).rejects.toBeInstanceOf(UpstreamError);
  });

  it('gives up on a hung AI call after 30 seconds (it would hold the request open)', async () => {
    const { provider, getGenerativeModel } = build({
      GEMINI_API_KEY: 'k',
      GEMINI_MODEL: 'gemini-test',
    });
    await provider.generateJson({ feature: 'diagnose', prompt: 'p' });
    expect(getGenerativeModel).toHaveBeenCalledWith(
      { model: 'gemini-test' },
      { timeout: 30_000 },
    );
  });

  it('does not build the client in the constructor', () => {
    const { factory } = build({ GEMINI_API_KEY: 'k', GEMINI_MODEL: 'm' });
    expect(factory).not.toHaveBeenCalled();
  });

  it('returns the parsed object from a prose-wrapped answer and records ok', async () => {
    const { provider, getGenerativeModel, metrics, generateContent } = build(
      { GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-test' },
      'Sure! {"primary_issue":"PEST"} done',
    );
    const result = await provider.generateJson({
      feature: 'diagnose',
      prompt: 'p',
      image: { data: 'abc', mimeType: 'image/jpeg' },
    });
    expect(result).toEqual({ primary_issue: 'PEST' });
    expect(getGenerativeModel).toHaveBeenCalledWith(
      { model: 'gemini-test' },
      expect.anything(),
    );
    expect(generateContent).toHaveBeenCalledWith([
      'p',
      { inlineData: { data: 'abc', mimeType: 'image/jpeg' } },
    ]);
    expect(metrics.aiCall).toHaveBeenCalledWith('diagnose', 'ok');
  });

  it('records invalid_response and throws AI_RESPONSE_INVALID on unusable output', async () => {
    const { provider, metrics } = build(
      { GEMINI_API_KEY: 'k', GEMINI_MODEL: 'm' },
      'I cannot help with that.',
    );
    await expect(
      provider.generateJson({ feature: 'ask_ai', prompt: 'p' }),
    ).rejects.toMatchObject({ reason: 'AI_RESPONSE_INVALID' });
    expect(metrics.aiCall).toHaveBeenCalledWith('ask_ai', 'invalid_response');
  });

  it('wraps provider failures as AI_PROVIDER_ERROR', async () => {
    const { provider, generateContent, metrics } = build({
      GEMINI_API_KEY: 'k',
      GEMINI_MODEL: 'm',
    });
    generateContent.mockImplementationOnce(() =>
      Promise.reject(new Error('quota exceeded')),
    );
    await expect(
      provider.generateJson({ feature: 'diagnose', prompt: 'p' }),
    ).rejects.toMatchObject({ reason: 'AI_PROVIDER_ERROR' });
    expect(metrics.aiCall).toHaveBeenCalledWith('diagnose', 'error');
  });
});

describe('GeminiProvider.chat', () => {
  const env = { GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-test' };
  const tool = {
    name: 'propose_reminder',
    description: 'Suggest a reminder',
    parameters: { type: 'object', properties: { title: { type: 'string' } } },
  };
  type Reply = {
    text: string;
    calls?: { name: string; args: object }[];
    content?: object;
    /** Gemini blocked the reply: reading it throws, as the SDK does. */
    blocked?: boolean;
    usage?: object;
  };

  function chatBuild(replies: Reply[] | Error) {
    const generateContent = jest.fn(() => {
      if (replies instanceof Error) return Promise.reject(replies);
      const next = replies.shift() ?? { text: '' };
      return Promise.resolve({
        response: {
          usageMetadata: next.usage,
          text: () => {
            if (next.blocked) throw new Error('Response was blocked');
            return next.text;
          },
          functionCalls: () => {
            if (next.blocked) throw new Error('Response was blocked');
            return next.calls;
          },
          candidates: next.content ? [{ content: next.content }] : undefined,
        },
      });
    });
    const getGenerativeModel = jest.fn(() => ({ generateContent }));
    const factory: GeminiClientFactory = jest.fn(
      () => ({ getGenerativeModel }) as any,
    );
    const metrics = { aiCall: jest.fn() };
    const config = { get: (k: string) => (env as any)[k] } as ConfigService;
    const logger = {
      warn: jest.fn(),
      error: jest.fn(),
    } as unknown as PinoLogger;
    const log = fakeLog();
    const provider = new GeminiProvider(
      config,
      metrics as unknown as Metrics,
      factory,
      logger,
      log,
    );
    return { provider, generateContent, getGenerativeModel, metrics, log };
  }

  const request = {
    feature: 'plant_chat' as const,
    system: 'You help with one plant.',
    tools: [tool],
    turns: [
      { role: 'user' as const, text: 'Gum on the trunk' },
      { role: 'model' as const, text: 'Scrape it.' },
      {
        role: 'user' as const,
        text: 'Done, look',
        images: [{ data: 'abc', mimeType: 'image/jpeg' }],
      },
    ],
  };

  it('sends the rules, the tools and the history in order, with a 40 s timeout', async () => {
    const { provider, getGenerativeModel, generateContent } = chatBuild([
      { text: 'Looks clean.' },
    ]);
    await provider.chat(request);
    expect(getGenerativeModel).toHaveBeenCalledWith(
      {
        model: 'gemini-test',
        systemInstruction: 'You help with one plant.',
        tools: [{ functionDeclarations: [tool] }],
      },
      { timeout: 40_000 },
    );
    expect(generateContent).toHaveBeenCalledWith({
      contents: [
        { role: 'user', parts: [{ text: 'Gum on the trunk' }] },
        { role: 'model', parts: [{ text: 'Scrape it.' }] },
        {
          role: 'user',
          parts: [
            { text: 'Done, look' },
            { inlineData: { data: 'abc', mimeType: 'image/jpeg' } },
          ],
        },
      ],
    });
  });

  it('leaves out a blank text part, so a photo-only message is valid', async () => {
    const { provider, generateContent } = chatBuild([{ text: 'A clean cut.' }]);
    await provider.chat({
      ...request,
      turns: [
        {
          role: 'user',
          text: '  ',
          images: [{ data: 'abc', mimeType: 'image/jpeg' }],
        },
      ],
    });
    expect(generateContent).toHaveBeenCalledWith({
      contents: [
        {
          role: 'user',
          parts: [{ inlineData: { data: 'abc', mimeType: 'image/jpeg' } }],
        },
      ],
    });
  });

  it('gives the follow-up only 15 s, so both calls end inside the 60 s retry window', async () => {
    const { provider, generateContent } = chatBuild([
      {
        text: '',
        calls: [{ name: 'propose_reminder', args: { title: 'Check' } }],
      },
      { text: 'Added a reminder.' },
    ]);
    await provider.chat(request);
    expect((generateContent.mock.calls[1] as unknown[])[1]).toEqual({
      timeout: 15_000,
    });
  });

  it('returns the reply text and the tool calls, and records ok', async () => {
    const { provider, generateContent, metrics } = chatBuild([
      {
        text: 'Paint it now.',
        calls: [{ name: 'propose_reminder', args: { title: 'Check' } }],
      },
    ]);
    await expect(provider.chat(request)).resolves.toEqual({
      text: 'Paint it now.',
      toolCalls: [{ name: 'propose_reminder', args: { title: 'Check' } }],
    });
    expect(generateContent).toHaveBeenCalledTimes(1);
    expect(metrics.aiCall).toHaveBeenCalledWith('plant_chat', 'ok');
  });

  it('asks once more for words when the model only called tools', async () => {
    const call = { name: 'propose_reminder', args: { title: 'Check' } };
    const { provider, generateContent } = chatBuild([
      { text: '', calls: [call] },
      { text: 'I added a card for that.' },
    ]);
    await expect(provider.chat(request)).resolves.toEqual({
      text: 'I added a card for that.',
      toolCalls: [call],
    });
    expect(generateContent).toHaveBeenCalledTimes(2);
    const second = (generateContent.mock.calls[1] as any)[0].contents;
    expect(second.slice(-2)).toEqual([
      { role: 'model', parts: [{ functionCall: call }] },
      {
        role: 'function',
        parts: [
          {
            functionResponse: {
              name: 'propose_reminder',
              response: { shown_to_gardener_as_card: true },
            },
          },
        ],
      },
    ]);
  });

  it('records a blocked chat reply once, as an error with its tokens', async () => {
    const { provider, log } = chatBuild([
      {
        text: '',
        blocked: true,
        usage: { promptTokenCount: 40, candidatesTokenCount: 0 },
      },
    ]);
    await expect(provider.chat(request)).rejects.toThrow(UpstreamError);
    await new Promise((r) => setImmediate(r));
    expect(log.record).toHaveBeenCalledTimes(1);
    expect(log.record).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'error', input_tokens: 40 }),
    );
  });

  it('records each request of a chat reply', async () => {
    const call = { name: 'propose_reminder', args: { title: 'Check' } };
    const { provider, log } = chatBuild([
      { text: '', calls: [call] },
      { text: 'I added a card for that.' },
    ]);
    await provider.chat(request);
    await new Promise((r) => setImmediate(r));
    expect(log.record).toHaveBeenCalledTimes(2);
    for (const [entry] of log.record.mock.calls)
      expect(entry).toMatchObject({ feature: 'plant_chat', outcome: 'ok' });
  });

  it('replays the model’s own tool-call turn, keeping its thought signature (Gemini 3 needs it)', async () => {
    const call = { name: 'propose_reminder', args: { title: 'Check' } };
    const modelTurn = {
      role: 'model',
      parts: [{ functionCall: call, thoughtSignature: 'sig-1' }],
    };
    const { provider, generateContent } = chatBuild([
      { text: '', calls: [call], content: modelTurn },
      { text: 'Added.' },
    ]);
    await provider.chat(request);
    const second = (generateContent.mock.calls[1] as any)[0].contents;
    expect(second.at(-2)).toEqual(modelTurn);
  });

  it('maps a failed call to AI_PROVIDER_ERROR and records the error', async () => {
    const { provider, metrics } = chatBuild(new Error('boom'));
    await expect(provider.chat(request)).rejects.toMatchObject({
      reason: 'AI_PROVIDER_ERROR',
    });
    expect(metrics.aiCall).toHaveBeenCalledWith('plant_chat', 'error');
  });
});

describe('GeminiProvider call records', () => {
  const env = { GEMINI_API_KEY: 'k', GEMINI_MODEL: 'gemini-test' };
  const flush = () => new Promise((r) => setImmediate(r));

  it('records an answered call with its tokens', async () => {
    const { provider, log } = build(env, '{"ok":true}', {
      promptTokenCount: 120,
      candidatesTokenCount: 30,
      thoughtsTokenCount: 50,
    });
    await provider.generateJson({ feature: 'diagnose', prompt: 'p' });
    await flush();
    expect(log.record).toHaveBeenCalledWith({
      feature: 'diagnose',
      model: 'gemini-test',
      input_tokens: 120,
      output_tokens: 30,
      thinking_tokens: 50,
      outcome: 'ok',
      duration_ms: expect.any(Number),
    });
  });

  it('records a failed call with no tokens', async () => {
    const { provider, log, generateContent } = build(env);
    generateContent.mockImplementationOnce(() =>
      Promise.reject(new Error('boom')),
    );
    await expect(
      provider.generateJson({ feature: 'identify', prompt: 'p' }),
    ).rejects.toMatchObject({ reason: 'AI_PROVIDER_ERROR' });
    await flush();
    expect(log.record).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: 'identify',
        outcome: 'error',
        input_tokens: 0,
        output_tokens: 0,
        thinking_tokens: 0,
      }),
    );
  });

  it('records an unusable answer as invalid_response', async () => {
    const { provider, log } = build(env, 'not json');
    await expect(
      provider.generateJson({ feature: 'ask_ai', prompt: 'p' }),
    ).rejects.toBeDefined();
    await flush();
    expect(log.record).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: 'ask_ai',
        outcome: 'invalid_response',
      }),
    );
  });

  it('still answers when recording fails', async () => {
    const { provider, log, logger } = build(env);
    log.record.mockImplementationOnce(() =>
      Promise.reject(new Error('db down')),
    );
    await expect(
      provider.generateJson({ feature: 'diagnose', prompt: 'p' }),
    ).resolves.toEqual({ ok: true });
    await flush();
    expect(logger.warn).toHaveBeenCalled();
  });

  it('records nothing when AI is not configured', async () => {
    const { provider, log } = build({ GEMINI_MODEL: 'm' });
    await expect(
      provider.generateJson({ feature: 'diagnose', prompt: 'p' }),
    ).rejects.toBeDefined();
    await flush();
    expect(log.record).not.toHaveBeenCalled();
  });
  it('keeps the tokens of a blocked answer', async () => {
    const { provider, log } = build(env, new Error('Response was blocked'), {
      promptTokenCount: 90,
      candidatesTokenCount: 0,
    });
    await expect(
      provider.generateJson({ feature: 'diagnose', prompt: 'p' }),
    ).rejects.toThrow(UpstreamError);
    await flush();
    expect(log.record).toHaveBeenCalledTimes(1);
    expect(log.record).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'error', input_tokens: 90 }),
    );
  });
});
