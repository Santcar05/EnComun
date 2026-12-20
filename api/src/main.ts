import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { setupApp } from './app.setup.js';
import { loadEnv } from './config/env.js';

const { PORT } = loadEnv();
const app = setupApp(await NestFactory.create(AppModule));
await app.listen(PORT);
