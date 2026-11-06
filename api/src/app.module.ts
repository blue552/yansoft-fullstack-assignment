import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { TasksModule } from './tasks/tasks.module';
import { BookingsModule } from './bookings/bookings.module';

@Module({
  imports: [PrismaModule, TasksModule, BookingsModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
