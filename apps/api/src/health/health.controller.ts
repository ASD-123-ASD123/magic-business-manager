import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { DatabaseService } from '../database/database.service';
import { Public } from '../common/decorators/access.decorators';

@Controller('health')
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

  @Public()
  @SkipThrottle()
  @Get()
  async check() {
    await this.db.ping();
    return { status: 'ok', service: 'magic-business-manager-api', time: new Date().toISOString() };
  }
}
