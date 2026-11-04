import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { Transform } from 'class-transformer';
import { BadRequestException } from '@nestjs/common';
import { TaskPriority } from '@prisma/client';

export class UpdateTaskDto {
    @IsOptional()
    @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
    @IsString({ message: 'Title must be a string' })
    @IsNotEmpty({ message: 'Title cannot be empty' })
    @MaxLength(100, { message: 'Title must not exceed 100 characters' })
    title?: string;

    @IsOptional()
    @IsString({ message: 'Description must be a string' })
    description?: string;

    @IsOptional()
    @IsEnum(TaskPriority, { message: 'Priority must be LOW, MEDIUM, or HIGH' })
    priority?: TaskPriority;

    // Đề bài yêu cầu: nếu client cố tình truyền `status` vào PATCH /tasks/:id thì phải trả về lỗi 400
    @ValidateIf((o) => {
        if (o.status !== undefined) {
            throw new BadRequestException('Cannot update status via this endpoint. Use PATCH /tasks/:id/status instead.');
        }
        return false;
    })
    status?: never;
}