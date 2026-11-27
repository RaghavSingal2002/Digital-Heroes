
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { json, urlencoded } from 'express';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
  });

  // Increase request body limits for designs containing images.
  app.use(json({ limit: '15mb' }));

  app.use(
    urlencoded({
      extended: true,
      limit: '15mb',
    }),
  );

  app.setGlobalPrefix('api');

  app.enableCors({
    origin: 'http://localhost:3000',
    credentials: true,
  });

  await app.listen(3001);

  console.log('Backend running at http://localhost:3001');
}

bootstrap();
