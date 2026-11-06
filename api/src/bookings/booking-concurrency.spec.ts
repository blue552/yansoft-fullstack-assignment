// 1. Mock trực tiếp @nestjs/common ở đầu file để tránh lỗi ESM của NestJS 12
jest.mock('@nestjs/common', () => {
    class HttpException extends Error {
        status: number;
        constructor(message: string, status: number) {
            super(message);
            this.status = status;
        }
    }

    class NotFoundException extends HttpException {
        constructor(message: string) {
            super(message, 404);
            this.name = 'NotFoundException';
        }
    }

    class BadRequestException extends HttpException {
        constructor(message: string) {
            super(message, 400);
            this.name = 'BadRequestException';
        }
    }

    class ConflictException extends HttpException {
        constructor(message: string) {
            super(message, 409);
            this.name = 'ConflictException';
        }
    }

    class ForbiddenException extends HttpException {
        constructor(message: string) {
            super(message, 403);
            this.name = 'ForbiddenException';
        }
    }

    return {
        Injectable: () => (target: any) => target,
        NotFoundException,
        BadRequestException,
        ConflictException,
        ForbiddenException,
    };
});

import { BookingsService } from './bookings.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConflictException } from '@nestjs/common';
import { EventStatus, BookingStatus } from '@prisma/client';

describe('Booking Concurrency & Expiry Integration Tests (Bài 2)', () => {
    let service: BookingsService;
    let prisma: PrismaService;
    let testSeatId: string;

    beforeAll(async () => {
        prisma = new PrismaService();
        await prisma.$connect();
        service = new BookingsService(prisma);

        // Dọn dẹp dữ liệu cũ trước khi test
        await prisma.booking.deleteMany();
        await prisma.seat.deleteMany();
        await prisma.event.deleteMany();
        await prisma.user.deleteMany();

        // Tạo 2 user để test tranh chấp
        await prisma.user.createMany({
            data: [
                { id: 'test-u1', email: 'test-u1@example.com' },
                { id: 'test-u2', email: 'test-u2@example.com' },
            ],
        });

        // Tạo 1 sự kiện kèm 1 ghế C01
        const event = await prisma.event.create({
            data: {
                name: 'Concurrency Live Concert',
                startTime: new Date(Date.now() + 86400000), // Diễn ra vào ngày mai
                status: EventStatus.UPCOMING,
                seats: {
                    create: [{ seatNumber: 'C01', price: 150000 }],
                },
            },
            include: { seats: true },
        });

        testSeatId = event.seats[0].id;
    });

    afterAll(async () => {
        // Dọn dẹp sau khi test xong
        await prisma.booking.deleteMany();
        await prisma.seat.deleteMany();
        await prisma.event.deleteMany();
        await prisma.user.deleteMany();
        await prisma.$disconnect();
    });

    it('1. Tranh chấp giữ chỗ đồng thời: 2 user cùng giữ 1 ghế tại cùng 1 mili-giây -> đúng 1 người thành công, 1 người bị Conflict (409)', async () => {
        // Gửi 2 lời gọi giữ chỗ cùng lúc bằng Promise.allSettled
        const results = await Promise.allSettled([
            service.holdSeat('test-u1', testSeatId),
            service.holdSeat('test-u2', testSeatId),
        ]);

        const fulfilled = results.filter((r) => r.status === 'fulfilled');
        const rejected = results.filter((r) => r.status === 'rejected');

        // Chính xác 1 người thành công (fulfilled) và 1 người bị từ chối (rejected)
        expect(fulfilled.length).toBe(1);
        expect(rejected.length).toBe(1);

        // Người thất bại phải nhận đúng ConflictException (HTTP 409)
        const error = (rejected[0] as PromiseRejectedResult).reason;
        expect(error).toBeInstanceOf(ConflictException);
        expect(error.message).toContain('Seat is already held or booked');

        // Kiểm tra trong DB: đảm bảo chỉ có đúng 1 booking được tạo cho ghế này
        const bookingsInDb = await prisma.booking.findMany({
            where: { seatId: testSeatId },
        });
        expect(bookingsInDb.length).toBe(1);
        expect(bookingsInDb[0].status).toBe(BookingStatus.PENDING);
    });

    it('2. Giữ chỗ quá hạn (Expired) -> Không thể confirm và người khác có thể giữ lại ghế', async () => {
        // Lấy booking đang có và ép thời gian expiresAt về quá khứ (đã hết hạn)
        const activeBooking = await prisma.booking.findFirst({
            where: { seatId: testSeatId },
        });

        await prisma.booking.update({
            where: { id: activeBooking!.id },
            data: {
                expiresAt: new Date(Date.now() - 5000), // Đã hết hạn 5 giây trước
            },
        });

        // Cố tình xác nhận thanh toán vé đã hết hạn -> Phải bị ném ConflictException
        await expect(
            service.confirmBooking(activeBooking!.userId, activeBooking!.id),
        ).rejects.toThrow(ConflictException);

        // Ghế đó bây giờ phải mở lại cho User 2 giữ chỗ thành công!
        const newBooking = await service.holdSeat('test-u2', testSeatId);
        expect(newBooking).toBeDefined();
        expect(newBooking.userId).toBe('test-u2');
        expect(newBooking.status).toBe(BookingStatus.PENDING);
    });
});