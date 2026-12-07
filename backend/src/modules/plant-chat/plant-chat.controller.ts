import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { AuthedRequest } from '../../common/auth/authed-request';
import { Idempotent } from '../../common/http/idempotent.decorator';
import { RateLimit } from '../../common/rate-limit';
import { AcceptPlantChatProposalDto } from './dto/accept-proposal.dto';
import { SendPlantChatMessageDto } from './dto/send-message.dto';
import { PlantChatProposalsService } from './plant-chat-proposals.service';
import { PlantChatService } from './plant-chat.service';

@Controller()
@UseGuards(AuthGuard('jwt'))
export class PlantChatController {
  constructor(
    private readonly chats: PlantChatService,
    private readonly cards: PlantChatProposalsService,
  ) {}

  /** A gardener message about one plant; starts a chat when chat_id is omitted. */
  @Post('plants/:plantId/chats/messages')
  @RateLimit('chat')
  @Idempotent()
  send(
    @Request() req: AuthedRequest,
    @Param('plantId', ParseUUIDPipe) plantId: string,
    @Body() dto: SendPlantChatMessageDto,
  ) {
    return this.chats.send(req.user.id, plantId, {
      chatId: dto.chat_id,
      text: dto.text,
      photoKeys: dto.photo_keys ?? [],
    });
  }

  /** Saves what a card suggests (a reminder may carry the gardener's edits). */
  @Post('plant-chats/:chatId/proposals/:proposalId/accept')
  @Idempotent()
  @HttpCode(HttpStatus.OK)
  accept(
    @Request() req: AuthedRequest,
    @Param('chatId', ParseUUIDPipe) chatId: string,
    @Param('proposalId', ParseUUIDPipe) proposalId: string,
    @Body() dto: AcceptPlantChatProposalDto,
  ) {
    return this.cards.accept(req.user.id, chatId, proposalId, dto);
  }

  @Post('plant-chats/:chatId/proposals/:proposalId/dismiss')
  @Idempotent()
  @HttpCode(HttpStatus.OK)
  dismiss(
    @Request() req: AuthedRequest,
    @Param('chatId', ParseUUIDPipe) chatId: string,
    @Param('proposalId', ParseUUIDPipe) proposalId: string,
  ) {
    return this.cards.dismiss(req.user.id, chatId, proposalId);
  }
}
