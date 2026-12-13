import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { loadEnv } from './config/env';

async function main() {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule.forRoot(env), { bufferLogs: false });
  configureApp(app, env);
  await app.listen(env.PORT);
  Logger.log(`MAGIC Business Manager API listening on :${env.PORT}`, 'Bootstrap');
}

void main();
