import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GoogleGenerativeAI,
  type Content,
  type FunctionDeclaration,
  type Part,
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

@Injectable()
export class GeminiProvider extends AiProvider {
  constructor(
    private readonly config: ConfigService,
    private readonly metrics: Metrics,
    @Inject(GEMINI_CLIENT_FACTORY)
    private readonly createClient: GeminiClientFactory,
    @InjectPinoLogger(GeminiProvider.name) private readonly logger: PinoLogger,
  ) {
    super();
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
          const toolCalls: AiToolCall[] = (first.functionCalls() ?? []).map(
            (c) => ({
              name: c.name,
              args: (c.args ?? {}) as Record<string, unknown>,
            }),
          );
          let text = first.text();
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
            text = (
              await generative.generateContent(
                { contents: followUp },
                { timeout: CHAT_FOLLOW_UP_TIMEOUT_MS },
              )
            ).response.text();
          }
          this.metrics.aiCall(request.feature, 'ok');
          return { text: text.trim(), toolCalls };
        } catch (err: unknown) {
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
        let text: string;
        try {
          const parts: Array<
            string | { inlineData: { data: string; mimeType: string } }
          > = [request.prompt];
          if (request.image?.data) parts.push({ inlineData: request.image });
          const result = await this.createClient(apiKey)
            .getGenerativeModel({ model }, { timeout: AI_TIMEOUT_MS })
            .generateContent(parts);
          text = result.response.text();
        } catch (err: unknown) {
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
          this.metrics.aiCall(request.feature, 'ok');
          return json;
        } catch (err: unknown) {
          if (err instanceof AppError) {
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
