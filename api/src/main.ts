import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Tự động loại bỏ các field không khai báo trong DTO
      transform: true, // Tự động convert kiểu dữ liệu theo DTO
    }),
  );

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();