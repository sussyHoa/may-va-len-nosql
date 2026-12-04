import { Module, OnModuleInit, Inject } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthController } from './auth.controller.js';
import { AuthService, hashPassword } from './auth.service.js';
import { User, UserSchema } from './user.schema.js';
import {
  MongooseUsersRepository,
  USERS_REPOSITORY,
  type UsersRepositoryPort,
} from './users.repository.js';

@Module({
  imports: [MongooseModule.forFeature([{ name: User.name, schema: UserSchema }])],
  controllers: [AuthController],
  providers: [
    MongooseUsersRepository,
    {
      provide: USERS_REPOSITORY,
      useExisting: MongooseUsersRepository,
    },
    AuthService,
  ],
  exports: [AuthService, USERS_REPOSITORY],
})
export class AuthModule implements OnModuleInit {
  constructor(
    @Inject(USERS_REPOSITORY)
    private readonly usersRepository: UsersRepositoryPort,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_CATALOG_SEED === 'true') return;
    try {
      const existingAdmin = await this.usersRepository.findByEmail('admin@mayvalen.vn');
      if (!existingAdmin) {
        await this.usersRepository.create({
          fullName: 'An Nguyễn (Quản trị viên)',
          email: 'admin@mayvalen.vn',
          passwordHash: hashPassword('handmade_admin_2026'),
          phone: '0901234567',
          role: 'admin',
        });
      }
      const existingCustomer = await this.usersRepository.findByEmail('minhanh@email.com');
      if (!existingCustomer) {
        await this.usersRepository.create({
          fullName: 'Minh Anh',
          email: 'minhanh@email.com',
          passwordHash: hashPassword('handmade_customer_2026'),
          phone: '0902345678',
          role: 'customer',
        });
      }
    } catch {
      // ignore seed errors in isolated tests
    }
  }
}
