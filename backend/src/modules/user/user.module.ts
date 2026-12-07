import { Module } from '@nestjs/common';
import { UserController } from './user.controller';
import { UserRepository } from './user.repository';
import { UserService } from './user.service';
import { AccountDeletionService } from './account-deletion.service';
import { UserViews } from './user-views';

@Module({
  controllers: [UserController],
  providers: [UserRepository, UserService, AccountDeletionService, UserViews],
  exports: [UserRepository, UserViews],
})
export class UserModule {}
