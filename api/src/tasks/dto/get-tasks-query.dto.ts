import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { TaskPriority, TaskStatus } from '@prisma/client';

export class GetTasksQueryDto {
    @IsOptional()
    @Type(() => Number)
    @IsInt({ message: 'Page must be an integer' })
    @Min(1, { message: 'Page must be greater than or equal to 1' })
    page: number = 1;

    @IsOptional()
    @Type(() => Number)
    @IsInt({ message: 'Limit must be an integer' })
    @Min(1, { message: 'Limit must be between 1 and 100' })
    @Max(100, { message: 'Limit must be between 1 and 100' })
    limit: number = 10;

    @IsOptional()
    @IsEnum(TaskStatus, { message: 'Status must be TODO, IN_PROGRESS, or DONE' })
    status?: TaskStatus;

    @IsOptional()
    @IsEnum(TaskPriority, { message: 'Priority must be LOW, MEDIUM, or HIGH' })
    priority?: TaskPriority;

    @IsOptional()
    @IsString()
    search?: string;
}