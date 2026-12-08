import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GoogleGenerativeAI,
  type Content,
  type FunctionDeclaration,
  type Part,
  type UsageMetadata as SdkUsageMetadata,
} from '@google/generative-ai';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { AppError, UpstreamError } from '../../common/errors';
import { Metrics, withSpan } from '../../common/observability';
import type { AiFeature } from '../../common/observability';
import {
  AiChatReply,
  AiChatRequest,
  AiChatTurn,
  AiJsonRequest,
  AiProvider,
  AiToolCall,
} from './ai-provider';
import { AiCallLog, type AiCallEntry } from './ai-call-log';
import { extractJsonObject } from './json-response';

export type GeminiClientFactory = (
  apiKey: string,
) => Pick<GoogleGenerativeAI, 'getGenerativeModel'>;
/** A hung AI call must not hold a request (and its memory) open indefinitely. */
const AI_TIMEOUT_MS = 30_000;
/** A chat reply reads history and photos; it gets longer before giving up. */
/**
 * The chat's two calls (the reply, then words after tool-only replies) end
 * within 55 s together: inside the 60 s idempotency slot, so a retry waits for
 * the first send instead of running the AI again, and inside the app's 90 s.
 */
const CHAT_TIMEOUT_MS = 40_000;
const CHAT_FOLLOW_UP_TIMEOUT_MS = 15_000;
/** What a tool call returns to the model: the server only shows it as a card. */
const TOOL_RESULT = { shown_to_gardener_as_card: true };

export const GEMINI_CLIENT_FACTORY = Symbol('GEMINI_CLIENT_FACTORY');

/** Gemini 2.5 also reports thinking tokens, which this SDK version doesn't type. */
type UsageMetadata = SdkUsageMetadata & { thoughtsTokenCount?: number };

@Injectable()
export class GeminiProvider extends AiProvider {
  constructor(
    private readonly config: ConfigService,
    private readonly metrics: Metrics,
    @Inject(GEMINI_CLIENT_FACTORY)
    private readonly createClient: GeminiClientFactory,
    @InjectPinoLogger(GeminiProvider.name) private readonly logger: PinoLogger,
    private readonly log: AiCallLog,
  ) {
    super();
  }

  /** Records one request, best-effort: a failed write is logged, never thrown. */
  private track(
    call: { feature: AiFeature; model: string; startedAt: number },
    outcome: AiCallEntry['outcome'],
    usage?: UsageMetadata,
  ): void {
    void this.log
      .record({
        feature: call.feature,
        model: call.model,
        input_tokens: usage?.promptTokenCount ?? 0,
        output_tokens: usage?.candidatesTokenCount ?? 0,
        thinking_tokens: usage?.thoughtsTokenCount ?? 0,
        outcome,
        duration_ms: Date.now() - call.startedAt,
      })
      .catch((err: unknown) =>
        this.logger.warn(
          { err, feature: call.feature },
          'AI call not recorded',
        ),
      );
  }

  private settings(feature: AiFeature): { apiKey: string; model: string } {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    const model = this.config.get<string>('GEMINI_MODEL');
    if (!apiKey || !model) {
      this.metrics.aiCall(feature, 'not_configured');
      throw new UpstreamError(
        'AI_NOT_CONFIGURED',
        'AI features are not configured on this server',
      );
    }
    return { apiKey, model };
  }

  /**
   * One reply. When the model answers only with tool calls, it is told each
   * call became a card and asked once more, for the words to go with them.
   */
  async chat(request: AiChatRequest): Promise<AiChatReply> {
    const { apiKey, model } = this.settings(request.feature);
    return withSpan(
      'ai.chat',
      { feature: request.feature, model },
      async () => {
        // The request in flight: recorded once, as ok when its reply reads, else as error.
        let call = { feature: request.feature, model, startedAt: Date.now() };
        let usage: UsageMetadata | undefined;
        let pending = true;
        try {
          const generative = this.createClient(apiKey).getGenerativeModel(
            {
              model,
              systemInstruction: request.system,
              tools: [
                {
                  functionDeclarations:
                    request.tools as unknown as FunctionDeclaration[],
                },
              ],
            },
            { timeout: CHAT_TIMEOUT_MS },
          );
          const contents = request.turns.map(toContent);
          const first = (await generative.generateContent({ contents }))
            .response;
          usage = first.usageMetadata;
          const toolCalls: AiToolCall[] = (first.functionCalls() ?? []).map(
            (c) => ({
              name: c.name,
              args: (c.args ?? {}) as Record<string, unknown>,
            }),
          );
          let text = first.text();
          this.track(call, 'ok', usage);
          pending = false;
          if (!text.trim() && toolCalls.length > 0) {
            const followUp: Content[] = [
              ...contents,
              // The model's own turn, as sent: Gemini 3 refuses tool calls
              // replayed without their thought signatures.
              first.candidates?.[0]?.content ?? {
                role: 'model',
                parts: toolCalls.map((c) => ({ functionCall: c })),
              },
              {
                role: 'function',
                parts: toolCalls.map((c) => ({
                  functionResponse: { name: c.name, response: TOOL_RESULT },
                })),
              },
            ];
            call = { ...call, startedAt: Date.now() };
            usage = undefined;
            pending = true;
            const second = (
              await generative.generateContent(
                { contents: followUp },
                { timeout: CHAT_FOLLOW_UP_TIMEOUT_MS },
              )
            ).response;
            usage = second.usageMetadata;
            text = second.text();
            this.track(call, 'ok', usage);
            pending = false;
          }
          this.metrics.aiCall(request.feature, 'ok');
          return { text: text.trim(), toolCalls };
        } catch (err: unknown) {
          if (pending) this.track(call, 'error', usage);
          this.metrics.aiCall(request.feature, 'error');
          this.logger.error(
            { err, feature: request.feature },
            'AI provider call failed',
          );
          throw new UpstreamError(
            'AI_PROVIDER_ERROR',
            'The AI provider failed',
          );
        }
      },
    );
  }

  async generateJson(request: AiJsonRequest): Promise<Record<string, unknown>> {
    const { apiKey, model } = this.settings(request.feature);

    return withSpan(
      'ai.generate',
      { feature: request.feature, model },
      async () => {
        const call = { feature: request.feature, model, startedAt: Date.now() };
        let text: string;
        let usage: UsageMetadata | undefined;
        try {
          const parts: Array<
            string | { inlineData: { data: string; mimeType: string } }
          > = [request.prompt];
          if (request.image?.data) parts.push({ inlineData: request.image });
          const result = await this.createClient(apiKey)
            .getGenerativeModel({ model }, { timeout: AI_TIMEOUT_MS })
            .generateContent(parts);
          // Read before text(): a blocked answer throws there, but was still billed.
          usage = result.response.usageMetadata;
          text = result.response.text();
        } catch (err: unknown) {
          this.track(call, 'error', usage);
          this.metrics.aiCall(request.feature, 'error');
          this.logger.error(
            { err, feature: request.feature },
            'AI provider call failed',
          );
          throw new UpstreamError(
            'AI_PROVIDER_ERROR',
            'The AI provider failed',
          );
        }

        try {
          const json = extractJsonObject(text);
          this.track(call, 'ok', usage);
          this.metrics.aiCall(request.feature, 'ok');
          return json;
        } catch (err: unknown) {
          if (err instanceof AppError) {
            this.track(call, 'invalid_response', usage);
            this.metrics.aiCall(request.feature, 'invalid_response');
            this.logger.warn(
              { feature: request.feature, responseLength: text.length },
              'AI returned an unusable response',
            );
          }
          throw err;
        }
      },
    );
  }
}

/** One turn as Gemini parts; a blank text part is left out (Gemini rejects empty parts). */
function toContent(turn: AiChatTurn): Content {
  const parts: Part[] = turn.text.trim() ? [{ text: turn.text }] : [];
  for (const image of turn.images ?? []) parts.push({ inlineData: image });
  return { role: turn.role, parts };
}
