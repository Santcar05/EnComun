import { NotFoundException, ParseUUIDPipe } from '@nestjs/common';

/** Un identificador mal formado se trata como algo que no existe, igual que uno ajeno. */
export const IdValido = new ParseUUIDPipe({
  exceptionFactory: () => new NotFoundException('No lo encontramos'),
});
