import { Module } from '@nestjs/common';
import { AiModule } from '../ai';
import { DiagnosisModule } from '../diagnosis';
import { MediaModule } from '../media';
import { PlantLedgerModule } from '../plant-ledger';
import { UserModule } from '../user';
import { PlantChatAccess } from './plant-chat.access.service';
import { PlantChatController } from './plant-chat.controller';
import { PlantChatRepository } from './plant-chat.repository';
import { PlantChatService } from './plant-chat.service';
import { PlantChatProposalsService } from './plant-chat-proposals.service';

@Module({
  imports: [
    AiModule,
    DiagnosisModule,
    MediaModule,
    PlantLedgerModule,
    UserModule,
  ],
  controllers: [PlantChatController],
  providers: [
    PlantChatRepository,
    PlantChatAccess,
    PlantChatService,
    PlantChatProposalsService,
  ],
})
export class PlantChatModule {}
