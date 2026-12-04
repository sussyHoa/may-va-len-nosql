import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { createClient, type RedisClientType } from 'redis';
import { loadEnvironment } from '../../config/environment.js';

export const REDIS_KV_STORE = Symbol('REDIS_KV_STORE');

export interface RedisKeyValueStorePort {
  getJson<T>(key: string): Promise<{ data: T; ttlSeconds: number } | null>;
  setJson(key: string, value: unknown, ttlSeconds: number): Promise<void>;
  del(key: string): Promise<void>;
  listKeys(prefix: string): Promise<Array<{ key: string; ttlSeconds: number }>>;
}

@Injectable()
export class RedisKeyValueService implements RedisKeyValueStorePort, OnModuleDestroy {
  private client: RedisClientType | null = null;
  private readonly fallbackMap = new Map<
    string,
    { raw: string; expiresAtMs: number; ttlSeconds: number }
  >();

  private async getClient(): Promise<RedisClientType | null> {
    const { redisUrl } = loadEnvironment();
    const url = redisUrl ?? 'redis://127.0.0.1:6379';

    if (this.client?.isOpen) {
      return this.client;
    }

    try {
      const nextClient = createClient({
        url,
        socket: { connectTimeout: 1500, reconnectStrategy: false },
      }) as RedisClientType;
      nextClient.on('error', () => undefined);
      await nextClient.connect();
      this.client = nextClient;
      return this.client;
    } catch {
      this.client = null;
      return null;
    }
  }

  async getJson<T>(key: string): Promise<{ data: T; ttlSeconds: number } | null> {
    const client = await this.getClient();
    if (client) {
      try {
        const [raw, ttl] = await Promise.all([client.get(key), client.ttl(key)]);
        if (!raw) return null;
        return {
          data: JSON.parse(raw) as T,
          ttlSeconds: ttl > 0 ? ttl : 0,
        };
      } catch {
        // fallback below
      }
    }

    const entry = this.fallbackMap.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAtMs) {
      this.fallbackMap.delete(key);
      return null;
    }
    const remaining = Math.max(1, Math.ceil((entry.expiresAtMs - Date.now()) / 1000));
    return { data: JSON.parse(entry.raw) as T, ttlSeconds: remaining };
  }

  async setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
    const raw = JSON.stringify(value);
    const client = await this.getClient();
    if (client) {
      try {
        await client.set(key, raw, { EX: ttlSeconds });
        return;
      } catch {
        // fallback below
      }
    }

    this.fallbackMap.set(key, {
      raw,
      ttlSeconds,
      expiresAtMs: Date.now() + ttlSeconds * 1000,
    });
  }

  async del(key: string): Promise<void> {
    const client = await this.getClient();
    if (client) {
      try {
        await client.del(key);
      } catch {
        // ignore
      }
    }
    this.fallbackMap.delete(key);
  }

  async listKeys(prefix: string): Promise<Array<{ key: string; ttlSeconds: number }>> {
    const client = await this.getClient();
    if (client) {
      try {
        const keys = await client.keys(`${prefix}*`);
        const entries = await Promise.all(
          keys.map(async (key) => ({
            key,
            ttlSeconds: Math.max(0, await client.ttl(key)),
          })),
        );
        return entries;
      } catch {
        // fallback below
      }
    }

    return Array.from(this.fallbackMap.entries())
      .filter(([key, entry]) => key.startsWith(prefix) && Date.now() <= entry.expiresAtMs)
      .map(([key, entry]) => ({
        key,
        ttlSeconds: Math.max(1, Math.ceil((entry.expiresAtMs - Date.now()) / 1000)),
      }));
  }

  async onModuleDestroy(): Promise<void> {
    if (this.client?.isOpen) {
      await this.client.disconnect().catch(() => undefined);
    }
  }
}
