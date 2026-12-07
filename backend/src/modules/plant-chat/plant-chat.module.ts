import { Module } from '@nestjs/common';
import { AiModule } from '../ai';
import { MediaModule } from '../media';
import { PlantLedgerModule } from '../plant-ledger';
import { PlantChatAccess } from './plant-chat.access.service';
import { PlantChatController } from './plant-chat.controller';
import { PlantChatRepository } from './plant-chat.repository';
import { PlantChatService } from './plant-chat.service';

@Module({
  imports: [AiModule, MediaModule, PlantLedgerModule],
  controllers: [PlantChatController],
  providers: [PlantChatRepository, PlantChatAccess, PlantChatService],
})
export class PlantChatModule {}
