import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { env } from "./config/env";
import { HttpExceptionFilter } from "./common/http-exception.filter";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api/v1");
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableCors({ origin: true, credentials: true });

  await app.listen(env.API_PORT);
  // eslint-disable-next-line no-console
  console.log(
    `[wisense-api] listening on :${env.API_PORT} ` +
      `(data=${env.DATA_MODE}, queue=${env.QUEUE_MODE}, ai=${env.AI_MODE}, sim=${env.SENSOR_SIM})`,
  );
}

bootstrap();
