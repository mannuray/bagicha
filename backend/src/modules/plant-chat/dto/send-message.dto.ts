import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PLANT_CHAT_MAX_PHOTOS } from '../plant-chat-access';

/** One gardener message: words, photos (their own chat uploads), or both. */
export class SendPlantChatMessageDto {
  /** Omit to start a new chat. */
  @IsOptional()
  @IsUUID()
  chat_id?: string;

  @IsString()
  @MaxLength(2000)
  text: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(PLANT_CHAT_MAX_PHOTOS)
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  photo_keys?: string[];
}
