// 1. Mock trực tiếp @nestjs/common để cô lập hoàn toàn Unit Test (tránh lỗi ESM của Nest 12)
jest.mock('@nestjs/common', () => {
    class BadRequestException extends Error {
        constructor(message: string) {
            super(message);
            this.name = 'BadRequestException';
        }
    }

    class NotFoundException extends Error {
        constructor(message: string) {
            super(message);
            this.name = 'NotFoundException';
        }
    }

    return {
        Injectable: () => (target: any) => target,
        BadRequestException,
        NotFoundException,
    };
});

import { TasksService } from './tasks.service';
import { PrismaService } from '../prisma/prisma.service';
import { BadRequestException } from '@nestjs/common';
import { TaskStatus } from '@prisma/client';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateTaskDto } from './dto/create-task.dto';

describe('TasksService & DTO Validation (Bài 1)', () => {
    let service: TasksService;
    let mockPrismaService: any;

    beforeEach(() => {
        mockPrismaService = {
            task: {
                create: jest.fn(),
                findUnique: jest.fn(),
                findMany: jest.fn(),
                count: jest.fn(),
                update: jest.fn(),
                delete: jest.fn(),
            },
        };

        service = new TasksService(mockPrismaService as PrismaService);
    });

    describe('updateStatus - State Transitions (Mục 1.7 đề bài)', () => {
        it('1. TODO -> IN_PROGRESS thành công', async () => {
            mockPrismaService.task.findUnique.mockResolvedValue({
                id: '1',
                status: TaskStatus.TODO,
            });
            mockPrismaService.task.update.mockResolvedValue({
                id: '1',
                status: TaskStatus.IN_PROGRESS,
            });

            const result = await service.updateStatus('1', { status: TaskStatus.IN_PROGRESS });
            expect(result.status).toBe(TaskStatus.IN_PROGRESS);
            expect(mockPrismaService.task.update).toHaveBeenCalledWith({
                where: { id: '1' },
                data: { status: TaskStatus.IN_PROGRESS },
            });
        });

        it('2. TODO -> DONE bị từ chối (Bad Request)', async () => {
            mockPrismaService.task.findUnique.mockResolvedValue({
                id: '1',
                status: TaskStatus.TODO,
            });

            await expect(
                service.updateStatus('1', { status: TaskStatus.DONE }),
            ).rejects.toThrow(BadRequestException);
        });

        it('3. IN_PROGRESS -> DONE thành công', async () => {
            mockPrismaService.task.findUnique.mockResolvedValue({
                id: '1',
                status: TaskStatus.IN_PROGRESS,
            });
            mockPrismaService.task.update.mockResolvedValue({
                id: '1',
                status: TaskStatus.DONE,
            });

            const result = await service.updateStatus('1', { status: TaskStatus.DONE });
            expect(result.status).toBe(TaskStatus.DONE);
        });

        it('4. DONE -> IN_PROGRESS bị từ chối (Bad Request)', async () => {
            mockPrismaService.task.findUnique.mockResolvedValue({
                id: '1',
                status: TaskStatus.DONE,
            });

            await expect(
                service.updateStatus('1', { status: TaskStatus.IN_PROGRESS }),
            ).rejects.toThrow(BadRequestException);
        });
    });

    describe('Validation title - CreateTaskDto (Mục 1.7 đề bài)', () => {
        it('1. Title rỗng ("") phải bị từ chối', async () => {
            const dto = plainToInstance(CreateTaskDto, { title: '' });
            const errors = await validate(dto);
            expect(errors.length).toBeGreaterThan(0);
            expect(errors[0].property).toBe('title');
        });

        it('2. Title chỉ có khoảng trắng ("   ") sau khi trim phải bị từ chối', async () => {
            const dto = plainToInstance(CreateTaskDto, { title: '   ' });
            const errors = await validate(dto);
            expect(errors.length).toBeGreaterThan(0);
            expect(errors[0].property).toBe('title');
        });

        it('3. Title dài 101 ký tự phải bị từ chối', async () => {
            const longTitle = 'a'.repeat(101);
            const dto = plainToInstance(CreateTaskDto, { title: longTitle });
            const errors = await validate(dto);
            expect(errors.length).toBeGreaterThan(0);
            expect(errors[0].property).toBe('title');
        });

        it('4. Title hợp lệ (1-100 ký tự) phải thành công', async () => {
            const dto = plainToInstance(CreateTaskDto, { title: 'Làm bài test tuyển dụng' });
            const errors = await validate(dto);
            expect(errors.length).toBe(0);
        });
    });
});