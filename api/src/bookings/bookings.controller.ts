import {
    Controller,
    Post,
    Get,
    Body,
    Param,
    UseGuards,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { HoldSeatDto } from './dto/hold-seat.dto';
import { AuthGuard } from '../common/guards/auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { User } from '@prisma/client';

@Controller('bookings')
@UseGuards(AuthGuard)
export class BookingsController {
    constructor(private readonly bookingsService: BookingsService) { }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    async holdSeat(
        @CurrentUser() user: User,
        @Body() dto: HoldSeatDto,
    ) {
        return this.bookingsService.holdSeat(user.id, dto.seatId);
    }

    // LƯU Ý: Phải đặt route /me lên TRÊN route /:id để tránh bị NestJS nhầm "me" là một ":id"
    @Get('me')
    async getMyBookings(@CurrentUser() user: User) {
        return this.bookingsService.getMyBookings(user.id);
    }

    @Post(':id/confirm')
    @HttpCode(HttpStatus.OK)
    async confirmBooking(
        @CurrentUser() user: User,
        @Param('id') bookingId: string,
    ) {
        return this.bookingsService.confirmBooking(user.id, bookingId);
    }

    @Post(':id/cancel')
    @HttpCode(HttpStatus.OK)
    async cancelBooking(
        @CurrentUser() user: User,
        @Param('id') bookingId: string,
    ) {
        return this.bookingsService.cancelBooking(user.id, bookingId);
    }
}