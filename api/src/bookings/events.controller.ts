import { Controller, Get, Param } from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { SeatWithStatusResponse } from './dto/seat-response.dto';


@Controller('events')
export class EventsController {
    constructor(private readonly bookingsService: BookingsService) { }

    @Get(':id/seats')
    async getSeats(@Param('id') eventId: string): Promise<SeatWithStatusResponse[]> {
        return this.bookingsService.getEventSeats(eventId);
    }
}