import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Configuración común al arranque real y a las pruebas, para probar lo mismo que se despliega. */
export function setupApp<T extends INestApplication>(app: T): T {
  app.setGlobalPrefix('api');
  app.enableShutdownHooks();
  const config = new DocumentBuilder()
    .setTitle('EnComún API')
    .setVersion('0.1')
    .build();
  SwaggerModule.setup('api/docs', app, () =>
    SwaggerModule.createDocument(app, config),
  );
  return app;
}
