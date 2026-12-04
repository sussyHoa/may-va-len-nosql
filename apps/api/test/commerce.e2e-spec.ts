import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApiApp } from '../src/main.js';

describe('Full NoSQL Commerce Pipeline (e2e against live MongoDB, Redis, Cassandra, Neo4j)', () => {
  let app: INestApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = configureApiApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('registers a user, manages Redis guest/user carts with TTL, places and cancels a COD order, logs Cassandra activity, and fetches Neo4j recommendations', async () => {
    const uniqueEmail = `e2e.user.${Date.now()}@mayvalen.vn`;

    // 1. Register user (Stage 6)
    const registerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        fullName: 'E2E Tester',
        email: uniqueEmail,
        password: 'password123',
        phone: '0909888777',
      });

    expect(registerRes.status).toBe(201);
    const userId = registerRes.body.user.id as string;
    const accessToken = registerRes.body.accessToken as string;

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.sub).toBe(userId);

    // 2. Guest cart + Merge into User cart in Redis (Stage 6)
    const guestSessionId = `guest-${Date.now()}`;
    const guestAddRes = await request(app.getHttpServer())
      .post(`/api/v1/carts/guest/${guestSessionId}/items`)
      .send({
        productSlug: 'len-milk-cotton-125g',
        quantity: 2,
      });

    expect(guestAddRes.status).toBe(201);
    expect(guestAddRes.body.redisKey).toBe(`cart:guest:${guestSessionId}`);
    expect(guestAddRes.body.ttlSeconds).toBeGreaterThan(0);

    const mergeRes = await request(app.getHttpServer())
      .post('/api/v1/carts/merge')
      .send({
        guestSessionId,
        userId,
      });
    expect(mergeRes.status).toBe(201);
    expect(mergeRes.body.redisKey).toBe(`cart:user:${userId}`);
    expect(mergeRes.body.itemCount).toBe(2);

    // 3. Place COD Order & Cancel PENDING order (Stage 7)
    const orderRes = await request(app.getHttpServer())
      .post('/api/v1/orders')
      .send({
        userId,
        customerEmail: uniqueEmail,
        shippingAddress: {
          recipientName: 'E2E Tester',
          phone: '0909888777',
          street: '24 Trần Phú',
          district: 'Phường 3',
          city: 'Đà Lạt',
        },
        items: [{ productSlug: 'len-milk-cotton-125g', quantity: 1 }],
      });

    expect(orderRes.status).toBe(201);
    const orderCode = orderRes.body.orderCode as string;
    expect(orderRes.body.status).toBe('PENDING');

    const cancelRes = await request(app.getHttpServer()).post(
      `/api/v1/orders/${orderCode}/cancel`,
    );
    expect(cancelRes.status).toBe(201);
    expect(cancelRes.body.status).toBe('CANCELLED');
    expect(cancelRes.body.inventoryRestored).toBe(true);

    // 4. Cassandra Activity Log (Stage 8)
    const activityRes = await request(app.getHttpServer())
      .post('/api/v1/activity')
      .send({
        actorId: userId,
        actionType: 'VIEW_PRODUCT',
        productSlug: 'len-milk-cotton-125g',
      });
    expect(activityRes.status).toBe(201);

    const historyRes = await request(app.getHttpServer())
      .get('/api/v1/activity')
      .query({ actorId: userId });
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.keyspace).toBe('handmade_activity');
    expect(historyRes.body.table).toBe('hoat_dong_nguoi_dung_theo_ngay');
    expect(historyRes.body.items.length).toBeGreaterThanOrEqual(1);

    // 5. Neo4j Recommendations (Stage 9)
    const recRes = await request(app.getHttpServer()).get(
      '/api/v1/recommendations/len-milk-cotton-125g',
    );
    expect(recRes.status).toBe(200);
    expect(recRes.body.items.length).toBeGreaterThan(0);
  });
});
