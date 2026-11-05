import { PrismaClient, EventStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    console.log('🌱 Đang xóa dữ liệu cũ...');
    // Xóa theo thứ tự phụ thuộc để tránh lỗi Foreign Key Constraint
    await prisma.booking.deleteMany();
    await prisma.seat.deleteMany();
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    console.log('👤 Đang tạo 3 Users...');
    const u1 = await prisma.user.create({
        data: { id: 'u1', email: 'u1@example.com' },
    });
    const u2 = await prisma.user.create({
        data: { id: 'u2', email: 'u2@example.com' },
    });
    const u3 = await prisma.user.create({
        data: { id: 'u3', email: 'u3@example.com' },
    });

    console.log('🎭 Đang tạo Event 1 (UPCOMING) kèm 10 ghế (A01 -> A10)...');
    const now = new Date();
    const sevenDaysLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const upcomingEvent = await prisma.event.create({
        data: {
            name: 'Đại nhạc hội YanSoft Music Festival 2026',
            startTime: sevenDaysLater,
            status: EventStatus.UPCOMING,
            seats: {
                create: Array.from({ length: 10 }, (_, i) => {
                    const seatNum = (i + 1).toString().padStart(2, '0');
                    return {
                        seatNumber: `A${seatNum}`,
                        price: 500000,
                    };
                }),
            },
        },
        include: { seats: true },
    });

    console.log('🎭 Đang tạo Event 2 (FINISHED) kèm 3 ghế (F01 -> F03)...');
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const finishedEvent = await prisma.event.create({
        data: {
            name: 'Workshop Backend Architecture 2025',
            startTime: sevenDaysAgo,
            status: EventStatus.FINISHED,
            seats: {
                create: ['F01', 'F02', 'F03'].map((seatNumber) => ({
                    seatNumber,
                    price: 200000,
                })),
            },
        },
        include: { seats: true },
    });

    console.log('✅ Seed thành công dữ liệu mẫu!');
    console.log({
        users: [u1.email, u2.email, u3.email],
        upcomingEvent: `${upcomingEvent.name} (${upcomingEvent.seats.length} ghế)`,
        finishedEvent: `${finishedEvent.name} (${finishedEvent.seats.length} ghế)`,
    });
}

main()
    .catch((e) => {
        console.error('❌ Lỗi khi seed database:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });