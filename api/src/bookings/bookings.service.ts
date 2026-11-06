import {
  Injectable, NotFoundException, BadRequestException,
  ConflictException, ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookingStatus, EventStatus } from '@prisma/client';
import { SeatWithStatusResponse, SeatComputedStatus } from './dto/seat-response.dto';

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) { }

  async getEventSeats(eventId: string): Promise<SeatWithStatusResponse[]> {
    // 1. Kiểm tra sự kiện có tồn tại không
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException(`Event with id ${eventId} not found`);
    }

    // 2. Lấy tất cả ghế của sự kiện kèm các booking gần nhất
    const seats = await this.prisma.seat.findMany({
      where: { eventId },
      include: {
        bookings: {
          where: {
            status: { in: [BookingStatus.CONFIRMED, BookingStatus.PENDING] },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { seatNumber: 'asc' },
    });

    const now = new Date();

    // 3. Tính toán trạng thái động cho từng ghế
    return seats.map((seat) => {
      let status: SeatComputedStatus = 'AVAILABLE';

      // Tìm booking đang có hiệu lực
      const activeBooking = seat.bookings.find((b) => {
        if (b.status === BookingStatus.CONFIRMED) return true;
        // PENDING và chưa hết hạn
        if (b.status === BookingStatus.PENDING && new Date(b.expiresAt) > now) {
          return true;
        }
        return false;
      });

      if (activeBooking) {
        status = activeBooking.status === BookingStatus.CONFIRMED ? 'SOLD' : 'HELD';
      }

      return {
        id: seat.id,
        seatNumber: seat.seatNumber,
        price: seat.price,
        status,
      };
    });

  }
  async holdSeat(userId: string, seatId: string) {
    // 1. Đọc thời gian giữ chỗ từ biến môi trường (mặc định 5 phút)
    const holdMinutes = parseInt(process.env.HOLD_MINUTES || '5', 10);

    // 2. Sử dụng Prisma Transaction để đảm bảo tính toàn vẹn (ACID)
    return await this.prisma.$transaction(async (tx) => {
      // 2.1 Khóa hàng của ghế trong DB (Pessimistic Lock)
      // Bất kỳ request nào khác muốn đụng vào ghế này sẽ phải chờ
      const lockedSeats = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM "seats" WHERE id = ${seatId} FOR UPDATE
      `;

      if (!lockedSeats || lockedSeats.length === 0) {
        throw new NotFoundException(`Seat with id ${seatId} not found`);
      }

      // 2.2 Lấy thông tin chi tiết của Ghế kèm Sự kiện
      const seat = await tx.seat.findUnique({
        where: { id: seatId },
        include: { event: true },
      });

      if (!seat) {
        throw new NotFoundException(`Seat with id ${seatId} not found`);
      }

      // 2.3 Kiểm tra trạng thái Sự kiện
      const now = new Date();
      if (seat.event.status !== EventStatus.UPCOMING) {
        throw new BadRequestException('Event is not available for booking');
      }

      if (new Date(seat.event.startTime) <= now) {
        throw new BadRequestException('Event has already started');
      }

      // 2.4 Kiểm tra xem ghế đã có ai giữ/mua chưa
      const activeBooking = await tx.booking.findFirst({
        where: {
          seatId,
          OR: [
            { status: BookingStatus.CONFIRMED },
            {
              status: BookingStatus.PENDING,
              expiresAt: { gt: now }, // Vẫn còn trong thời gian giữ chỗ
            },
          ],
        },
      });

      if (activeBooking) {
        throw new ConflictException('Seat is already held or booked by another user');
      }

      // 2.5 Tính thời điểm hết hạn giữ chỗ (now + HOLD_MINUTES)
      const expiresAt = new Date(now.getTime() + holdMinutes * 60 * 1000);

      // 2.6 Tạo bản ghi Booking với trạng thái PENDING
      return await tx.booking.create({
        data: {
          userId,
          seatId,
          eventId: seat.eventId,
          status: BookingStatus.PENDING,
          expiresAt,
        },
        include: {
          seat: true,
          event: true,
        },
      });
    });
  }
  // 1. Xác nhận thanh toán
  async confirmBooking(userId: string, bookingId: string) {
    return await this.prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: { seat: true, event: true },
      });

      if (!booking) {
        throw new NotFoundException(`Booking with id ${bookingId} not found`);
      }

      // Kiểm tra quyền sở hữu (chỉ người đặt mới được xác nhận)
      if (booking.userId !== userId) {
        throw new ForbiddenException('You do not have permission to confirm this booking');
      }

      // Đã xác nhận trước đó rồi
      if (booking.status === BookingStatus.CONFIRMED) {
        throw new BadRequestException('Booking is already confirmed');
      }

      // Đã bị hủy trước đó
      if (booking.status === BookingStatus.CANCELLED) {
        throw new BadRequestException('Cannot confirm a cancelled booking');
      }

      // Kiểm tra xem đã hết thời gian giữ chỗ chưa
      const now = new Date();
      if (new Date(booking.expiresAt) <= now) {
        // Cập nhật trạng thái thành EXPIRED nếu đã quá hạn
        await tx.booking.update({
          where: { id: bookingId },
          data: { status: BookingStatus.EXPIRED },
        });
        throw new ConflictException('Booking hold time has expired. Please select seat again');
      }

      // Hợp lệ -> Chuyển trạng thái sang CONFIRMED
      return await tx.booking.update({
        where: { id: bookingId },
        data: { status: BookingStatus.CONFIRMED },
        include: { seat: true, event: true },
      });
    });
  }

  // 2. Hủy giữ chỗ
  async cancelBooking(userId: string, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with id ${bookingId} not found`);
    }

    if (booking.userId !== userId) {
      throw new ForbiddenException('You do not have permission to cancel this booking');
    }

    if (booking.status === BookingStatus.CONFIRMED) {
      throw new BadRequestException('Cannot cancel a confirmed booking');
    }

    if (booking.status === BookingStatus.CANCELLED) {
      throw new BadRequestException('Booking is already cancelled');
    }

    return await this.prisma.booking.update({
      where: { id: bookingId },
      data: { status: BookingStatus.CANCELLED },
      include: { seat: true, event: true },
    });
  }

  // 3. Lấy danh sách booking của user hiện tại
  async getMyBookings(userId: string) {
    return await this.prisma.booking.findMany({
      where: { userId },
      include: {
        seat: true,
        event: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}