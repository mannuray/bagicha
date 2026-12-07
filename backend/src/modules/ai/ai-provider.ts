import { AiFeature } from '../../common/observability';

export interface AiImage {
  data: string;
  mimeType: string;
}

export interface AiJsonRequest {
  feature: Exclude<AiFeature, 'plant_chat'>;
  prompt: string;
  image?: AiImage;
}

/** One turn of a chat: the gardener ('user') or the AI ('model'). */
export interface AiChatTurn {
  role: 'user' | 'model';
  text: string;
  images?: AiImage[];
}

/** A function the model may call; `parameters` is an OpenAPI-style object schema. */
export interface AiTool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface AiToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface AiChatRequest {
  feature: 'plant_chat';
  system: string;
  turns: AiChatTurn[];
  tools: AiTool[];
}

export interface AiChatReply {
  text: string;
  toolCalls: AiToolCall[];
}

/** The AI model behind plant identification, diagnosis, ask-AI and plant chat. */
export abstract class AiProvider {
  /**
   * Returns the JSON object the model answered with. Throws UpstreamError with
   * AI_NOT_CONFIGURED, AI_PROVIDER_ERROR or AI_RESPONSE_INVALID.
   */
  abstract generateJson(
    request: AiJsonRequest,
  ): Promise<Record<string, unknown>>;

  /**
   * One chat reply: the model's words and any tools it called. Throws
   * UpstreamError with AI_NOT_CONFIGURED or AI_PROVIDER_ERROR.
   */
  abstract chat(request: AiChatRequest): Promise<AiChatReply>;
}
