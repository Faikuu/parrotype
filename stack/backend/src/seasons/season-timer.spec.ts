import type { SeasonsService } from './seasons.service';
import { SeasonTimer, TICK_MS } from './season-timer';

describe('SeasonTimer', () => {
  afterEach(() => {
    jest.useRealTimers();
    delete process.env.SEASON_TIMER;
  });

  function setup(tick: jest.Mock = jest.fn().mockResolvedValue(undefined)) {
    const seasons = { tick } as unknown as SeasonsService;
    return { timer: new SeasonTimer(seasons), tick };
  }

  it('runs one pass a minute, with the current time', async () => {
    jest.useFakeTimers({ now: new Date('2027-01-15T12:00:00Z') });
    const { timer, tick } = setup();
    timer.onModuleInit();
    await jest.advanceTimersByTimeAsync(TICK_MS);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(tick.mock.calls[0][0]).toBeInstanceOf(Date);
    timer.onModuleDestroy();
  });

  it('stops when the module is destroyed', async () => {
    jest.useFakeTimers();
    const { timer, tick } = setup();
    timer.onModuleInit();
    timer.onModuleDestroy();
    await jest.advanceTimersByTimeAsync(TICK_MS * 5);
    expect(tick).not.toHaveBeenCalled();
  });

  it('keeps running after a pass fails', async () => {
    jest.useFakeTimers();
    const tick = jest.fn().mockRejectedValueOnce(new Error('database busy')).mockResolvedValue(undefined);
    const { timer } = setup(tick);
    timer.onModuleInit();
    await jest.advanceTimersByTimeAsync(TICK_MS * 2);
    expect(tick).toHaveBeenCalledTimes(2);
    timer.onModuleDestroy();
  });

  it('does not run at all when SEASON_TIMER is off, so tests keep their own clock', async () => {
    jest.useFakeTimers();
    process.env.SEASON_TIMER = 'off';
    const { timer, tick } = setup();
    timer.onModuleInit();
    await jest.advanceTimersByTimeAsync(TICK_MS * 3);
    expect(tick).not.toHaveBeenCalled();
  });
});
