import { Controller, Get, Param } from '@nestjs/common';
import { SeasonsService, type SeasonBoardEntry, type SeasonDto } from './seasons.service';

/** Public season lists and boards (2.6). */
@Controller('seasons')
export class SeasonsController {
  constructor(private readonly seasons: SeasonsService) {}

  @Get()
  async list(): Promise<{ current: SeasonDto | null; upcoming: SeasonDto[]; past: SeasonDto[] }> {
    const [current, upcoming, past] = await Promise.all([
      this.seasons.current(),
      this.seasons.upcoming(),
      this.seasons.past(20),
    ]);
    return { current, upcoming, past };
  }

  @Get(':slug/leaderboard')
  board(@Param('slug') slug: string): Promise<{ season: SeasonDto; entries: SeasonBoardEntry[] }> {
    return this.seasons.board(slug);
  }
}
