import { IsEmail, MaxLength } from 'class-validator';

export class FindUsersQueryDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;
}
