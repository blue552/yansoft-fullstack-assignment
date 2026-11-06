import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) { }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // 1. Lấy đối tượng request từ context
    const request = context.switchToHttp().getRequest();

    // 2. Đọc x-user-id từ header (Express tự động chuyển header về chữ thường)
    const userId = request.headers['x-user-id'];

    if (!userId || typeof userId !== 'string') {
      throw new UnauthorizedException('Missing or invalid x-user-id header');
    }

    // 3. Kiểm tra user có tồn tại trong database không
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException(`User not found with id: ${userId}`);
    }

    // 4. Lưu thông tin user vào request để các bước sau (Service/Controller) sử dụng
    request.user = user;
    return true;
  }
}