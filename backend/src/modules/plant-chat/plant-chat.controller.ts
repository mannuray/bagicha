import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import type { AuthedRequest } from '../../common/auth/authed-request';
import { Idempotent } from '../../common/http/idempotent.decorator';
import { RateLimit } from '../../common/rate-limit';
import { SendPlantChatMessageDto } from './dto/send-message.dto';
import { PlantChatService } from './plant-chat.service';

@Controller()
@UseGuards(AuthGuard('jwt'))
export class PlantChatController {
  constructor(private readonly chats: PlantChatService) {}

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
}
