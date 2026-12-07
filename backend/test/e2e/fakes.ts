import { UpstreamError } from '../../src/common/errors';
import {
  AiChatReply,
  AiChatRequest,
  AiJsonRequest,
  AiProvider,
} from '../../src/modules/ai';
import { FakeAiProvider } from '../../src/modules/ai/fake-ai.provider';
import { ModuleOverrides } from './app';

export const FAKE_DIAGNOSIS = {
  primary_issue: 'PEST',
  secondary_issues: [],
  symptoms: ['curled leaves'],
  confidence: 'high',
  severity: 'MEDIUM',
  affected_part: 'leaves',
  reasoning_summary: 'Aphid colony on new flush.',
  recommended_actions: ['Spray neem oil in the evening'],
  needs_follow_up: true,
  follow_up_days: 4,
  related_event_type: 'PEST_DIAGNOSIS',
};

/** Stands in for the AI provider so e2e tests never reach the network. */
export class FakeAi extends AiProvider {
  generateJson(request: AiJsonRequest): Promise<Record<string, unknown>> {
    if (request.feature === 'ask_ai') {
      return Promise.resolve({ answer: 'ok', citations: [] });
    }
    return Promise.resolve({ ...FAKE_DIAGNOSIS });
  }

  /** The app's fake chat, plus test-only words: "fail" (the AI errors), "badtool" (a malformed card). */
  chat(request: AiChatRequest): Promise<AiChatReply> {
    const last = request.turns.at(-1)?.text.toLowerCase() ?? '';
    if (last.includes('fail')) {
      return Promise.reject(
        new UpstreamError('AI_PROVIDER_ERROR', 'The AI provider failed'),
      );
    }
    if (last.includes('badtool')) {
      return Promise.resolve({
        text: 'Here is a card.',
        toolCalls: [
          { name: 'propose_reminder', args: { title: '', due_in_days: -3 } },
        ],
      });
    }
    return new FakeAiProvider().chat(request);
  }
}

export const withFakeAi: ModuleOverrides = (builder) =>
  builder.overrideProvider(AiProvider).useValue(new FakeAi());
