import { IsBoolean } from 'class-validator';

export class SetPlantChatDto {
  @IsBoolean()
  enabled!: boolean;
}
