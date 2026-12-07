import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectModel, Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { Request, Response } from 'express';
import type { Model } from 'mongoose';

@Schema({ collection: 'lan_thu_xac_thuc', versionKey: false })
export class AuthAttempt {
  @Prop({ type: String, required: true })
  _id!: string;

  @Prop({ type: Number, required: true })
  count!: number;

  @Prop({ type: Date, required: true, index: { expires: 0 } })
  expiresAt!: Date;
}
export const AuthAttemptSchema = SchemaFactory.createForClass(AuthAttempt);

const WINDOW_MS = 10 * 60 * 1000;

export function authClientIp(req: Request): string {
  const secret = process.env.AUTH_PROXY_SECRET;
  const ip = req.get('X-Storefront-IP');
  const timestamp = req.get('X-Storefront-Time');
  const signature = req.get('X-Storefront-Signature');
  if (secret && ip && isIP(ip) && timestamp && Math.abs(Date.now() - Number(timestamp)) < 60_000 &&
    signature && /^[0-9a-f]{64}$/.test(signature)) {
    const expected = createHmac('sha256', secret).update(`${ip}:${timestamp}`).digest();
    if (timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return ip;
  }
  return req.ip ?? req.socket.remoteAddress ?? 'unknown';
}

@Injectable()
export class AuthAttemptsService {
  constructor(@InjectModel(AuthAttempt.name) private readonly attempts: Model<AuthAttempt>) {}

  async reserve(req: Request, res: Response, action: string, maxAttempts: number) {
    const id = createHash('sha256').update(`${action}:${authClientIp(req)}`).digest('hex');
    const now = new Date();
    const expired = { $lte: [{ $ifNull: ['$expiresAt', new Date(0)] }, now] };
    const stages = [{ $set: {
      count: { $cond: [expired, 1, { $min: [maxAttempts + 1, { $add: ['$count', 1] }] }] },
      expiresAt: { $cond: [expired, new Date(now.getTime() + WINDOW_MS), '$expiresAt'] },
    } }];
    const filter = { _id: id };
    const attempt = await this.attempts.findOneAndUpdate(filter, stages, { upsert: true, new: true }).lean()
      .catch((error: { code?: number }) => {
        if (error?.code !== 11000) throw error;
        return this.attempts.findOneAndUpdate(filter, stages, { upsert: true, new: true }).lean();
      });
    if (!attempt || attempt.count > maxAttempts) {
      res.setHeader('Retry-After', Math.max(1, Math.ceil(((attempt?.expiresAt.getTime() ?? now.getTime() + WINDOW_MS) - now.getTime()) / 1000)));
      throw new HttpException('Bạn đã thử quá nhiều lần. Vui lòng chờ rồi thử lại.', HttpStatus.TOO_MANY_REQUESTS);
    }

    return async () => {
      await this.attempts.updateOne({ ...filter, expiresAt: attempt.expiresAt, count: attempt.count }, { $set: { count: 0 } });
    };
  }
}
