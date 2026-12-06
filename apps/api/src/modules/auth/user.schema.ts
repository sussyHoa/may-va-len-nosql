import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { HydratedDocument } from 'mongoose';
import type { SavedAddress, UserRole } from '@handmade/shared-types';

export type UserDocument = HydratedDocument<User>;

@Schema({ timestamps: true, collection: 'nguoi_dung' })
export class User {
  @Prop({ type: String, required: true, trim: true })
  fullName!: string;

  @Prop({ type: String, required: true, unique: true, trim: true, lowercase: true, index: true })
  email!: string;

  @Prop({ type: String, required: true })
  passwordHash!: string;

  @Prop({ type: String, unique: true, sparse: true })
  googleSubject?: string;

  @Prop({ type: String, index: true, sparse: true })
  resetTokenHash?: string;

  @Prop({ type: Date })
  resetExpiresAt?: Date;

  @Prop({ type: String, required: false, trim: true })
  phone?: string;

  @Prop({ type: String, required: true, default: 'customer', index: true })
  role!: UserRole;

  @Prop({ type: String, required: true, default: 'active' })
  status!: 'active' | 'blocked';

  @Prop({ type: [Object], default: [] })
  addresses?: SavedAddress[];

  createdAt?: Date;
  updatedAt?: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);
