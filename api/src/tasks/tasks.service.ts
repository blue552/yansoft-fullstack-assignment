import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { GetTasksQueryDto } from './dto/get-tasks-query.dto';
import { Prisma, TaskStatus } from '@prisma/client';

@Injectable()
export class TasksService {
    constructor(private readonly prisma: PrismaService) { }

    // 1. Tạo task mới (luôn có status mặc định là TODO)
    async create(createTaskDto: CreateTaskDto) {
        return this.prisma.task.create({
            data: {
                title: createTaskDto.title,
                description: createTaskDto.description,
                priority: createTaskDto.priority,
                status: TaskStatus.TODO,
            },
        });
    }

    // 2. Danh sách task: lọc, tìm kiếm, phân trang và sắp xếp tại Database
    async findAll(query: GetTasksQueryDto) {
        const { page, limit, status, priority, search } = query;
        const skip = (page - 1) * limit;

        const where: Prisma.TaskWhereInput = {};

        if (status) {
            where.status = status;
        }

        if (priority) {
            where.priority = priority;
        }

        if (search) {
            // Tìm theo title có chứa chuỗi, không phân biệt hoa thường
            where.title = {
                contains: search,
                mode: 'insensitive',
            };
        }

        const [total, data] = await Promise.all([
            this.prisma.task.count({ where }),
            this.prisma.task.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' }, // Mới nhất lên trước
            }),
        ]);

        const totalPages = Math.ceil(total / limit) || 1;

        return {
            data,
            meta: {
                page,
                limit,
                total,
                totalPages,
            },
        };
    }

    // 3. Chi tiết task (404 nếu không tìm thấy)
    async findOne(id: string) {
        const task = await this.prisma.task.findUnique({ where: { id } });
        if (!task) {
            throw new NotFoundException(`Task with ID ${id} not found`);
        }
        return task;
    }

    // 4. Sửa title, description, priority (không được sửa status)
    async update(id: string, updateTaskDto: UpdateTaskDto) {
        await this.findOne(id); // Kiểm tra tồn tại trước (nếu không có sẽ văng 404)

        return this.prisma.task.update({
            where: { id },
            data: {
                title: updateTaskDto.title,
                description: updateTaskDto.description,
                priority: updateTaskDto.priority,
            },
        });
    }

    // 5. Đổi trạng thái theo quy tắc một chiều nghiêm ngặt: TODO -> IN_PROGRESS -> DONE
    async updateStatus(id: string, updateStatusDto: UpdateStatusDto) {
        const task = await this.findOne(id);
        const currentStatus = task.status;
        const nextStatus = updateStatusDto.status;

        const isValidTransition =
            (currentStatus === TaskStatus.TODO && nextStatus === TaskStatus.IN_PROGRESS) ||
            (currentStatus === TaskStatus.IN_PROGRESS && nextStatus === TaskStatus.DONE);

        if (!isValidTransition) {
            throw new BadRequestException(
                `Invalid status transition from ${currentStatus} to ${nextStatus}. Allowed: TODO -> IN_PROGRESS -> DONE`,
            );
        }

        return this.prisma.task.update({
            where: { id },
            data: { status: nextStatus },
        });
    }

    // 6. Xóa task (404 nếu không tồn tại)
    async remove(id: string) {
        await this.findOne(id);
        await this.prisma.task.delete({ where: { id } });
    }
}