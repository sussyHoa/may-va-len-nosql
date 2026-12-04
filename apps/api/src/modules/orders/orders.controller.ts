import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Inject,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(
    @Inject(OrdersService)
    private readonly ordersService: OrdersService,
    @Optional()
    @Inject(AuthService)
    private readonly authService?: AuthService,
  ) {}

  @Get()
  async listOrders(@Query('userId') userId?: string) {
    return this.ordersService.listOrders(userId);
  }

  @Get('analytics')
  async getAnalytics() {
    return this.ordersService.getAnalytics();
  }

  @Get(':codeOrId/tracking')
  async getOrderTracking(@Param('codeOrId') codeOrId: string) {
    return this.ordersService.getOrderTracking(codeOrId);
  }

  @Get(':codeOrId')
  async getOrder(@Param('codeOrId') codeOrId: string) {
    return this.ordersService.getOrder(codeOrId);
  }

  @Post()
  async placeOrder(@Body() body: unknown) {
    return this.ordersService.placeOrder(body);
  }

  @Post(':codeOrId/cancel')
  async cancelOrder(@Param('codeOrId') codeOrId: string) {
    return this.ordersService.cancelOrder(codeOrId);
  }

  @Patch(':codeOrId/status')
  async updateOrderStatus(
    @Param('codeOrId') codeOrId: string,
    @Body() body: unknown,
    @Headers('authorization') authorization?: string,
  ) {
    let actor: string | undefined;

    if (authorization?.startsWith('Bearer ')) {
      if (!this.authService) {
        throw new UnauthorizedException('Dịch vụ xác thực chưa sẵn sàng');
      }
      const claims = this.authService.verifyAccessToken(authorization.slice(7).trim());
      if (claims.role !== 'admin' && claims.role !== 'artisan') {
        throw new ForbiddenException(
          'Chỉ Quản trị viên (admin) hoặc Thợ thủ công (artisan) mới được cập nhật trạng thái đơn hàng',
        );
      }
      actor = `${claims.role}:${claims.email}`;
    } else if (process.env.ENFORCE_RBAC === 'true') {
      throw new UnauthorizedException('Thiếu Bearer token để cập nhật trạng thái đơn hàng');
    }

    return this.ordersService.updateOrderStatus(codeOrId, body, actor);
  }
}
