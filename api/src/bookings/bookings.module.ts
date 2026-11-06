import { Module } from '@nestjs/common';
import { BookingsService } from './bookings.service';
import { BookingsController } from './bookings.controller';
import { EventsController } from './events.controller';

@Module({
  controllers: [BookingsController, EventsController],
  providers: [BookingsService],
  exports: [BookingsService],
})
export class BookingsModule { }