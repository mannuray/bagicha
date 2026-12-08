import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { AiCallLog, PrismaAiCallLog } from './ai-call-log';
import {
  AI_CALL_PRUNE_QUEUE,
  AiCallPruneProcessor,
  AiCallPruneSchedule,
  AiCallPruneService,
} from './ai-call-prune';
import { AiProvider } from './ai-provider';
import { FakeAiProvider } from './fake-ai.provider';
import {
  GEMINI_CLIENT_FACTORY,
  GeminiClientFactory,
  GeminiProvider,
} from './gemini.provider';

const geminiClientFactory: GeminiClientFactory = (apiKey) =>
  new GoogleGenerativeAI(apiKey);

@Module({
  imports: [BullModule.registerQueue({ name: AI_CALL_PRUNE_QUEUE })],
  providers: [
    { provide: GEMINI_CLIENT_FACTORY, useValue: geminiClientFactory },
    { provide: AiCallLog, useClass: PrismaAiCallLog },
    AiCallPruneService,
    AiCallPruneSchedule,
    AiCallPruneProcessor,
    GeminiProvider,
    FakeAiProvider,
    {
      // AI_PROVIDER=fake is for end-to-end runs only; env validation refuses it in production.
      provide: AiProvider,
      inject: [ConfigService, GeminiProvider, FakeAiProvider],
      useFactory: (
        config: ConfigService,
        gemini: GeminiProvider,
        fake: FakeAiProvider,
      ) => (config.get<string>('AI_PROVIDER') === 'fake' ? fake : gemini),
    },
  ],
  exports: [AiProvider],
})
export class AiModule {}
