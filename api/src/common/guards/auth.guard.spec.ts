jest.mock('@nestjs/common', () => {
  class UnauthorizedException extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'UnauthorizedException';
    }
  }

  return {
    Injectable: () => (target: any) => target,
    UnauthorizedException,
  };
});

import { AuthGuard } from './auth.guard';
import { UnauthorizedException } from '@nestjs/common';

describe('AuthGuard', () => {
  let guard: AuthGuard;
  let mockPrismaService: any;

  beforeEach(() => {
    mockPrismaService = {
      user: {
        findUnique: jest.fn(),
      },
    };
    guard = new AuthGuard(mockPrismaService);
  });

  const createMockContext = (headers: Record<string, any>) => {
    const request = { headers, user: null };
    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
      request,
    };
  };

  it('1. Ném UnauthorizedException nếu không có header x-user-id', async () => {
    const { request, ...context } = createMockContext({});

    await expect(guard.canActivate(context as any)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('2. Ném UnauthorizedException nếu x-user-id không tồn tại trong database', async () => {
    mockPrismaService.user.findUnique.mockResolvedValue(null);
    const { request, ...context } = createMockContext({ 'x-user-id': 'invalid-user' });

    await expect(guard.canActivate(context as any)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(mockPrismaService.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'invalid-user' },
    });
  });

  it('3. Gán user vào request và trả về true nếu x-user-id hợp lệ', async () => {
    const fakeUser = { id: 'u1', email: 'u1@example.com' };
    mockPrismaService.user.findUnique.mockResolvedValue(fakeUser);
    const { request, ...context } = createMockContext({ 'x-user-id': 'u1' });

    const result = await guard.canActivate(context as any);
    expect(result).toBe(true);
    expect(request.user).toEqual(fakeUser);
  });
});

