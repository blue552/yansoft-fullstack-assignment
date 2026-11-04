import { IsEnum, IsNotEmpty } from 'class-validator';
import { TaskStatus } from '@prisma/client';

export class UpdateStatusDto {
    @IsNotEmpty({ message: 'Status is required' })
    @IsEnum(TaskStatus, { message: 'Status must be TODO, IN_PROGRESS, or DONE' })
    status: TaskStatus;
}