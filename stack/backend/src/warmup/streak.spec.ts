import { streakFrom } from './streak';

describe('streakFrom', () => {
  const today = '2027-01-15';

  it('is zero with no days', () => {
    expect(streakFrom([], today)).toEqual({ current: 0, longest: 0, today: false });
  });

  it('counts a run that ends today', () => {
    expect(streakFrom(['2027-01-13', '2027-01-14', '2027-01-15'], today)).toEqual({ current: 3, longest: 3, today: true });
  });

  it('keeps a current streak alive through yesterday', () => {
    expect(streakFrom(['2027-01-13', '2027-01-14'], today)).toEqual({ current: 2, longest: 2, today: false });
  });

  it('ends the current streak after a missed day, but keeps the longest run', () => {
    const days = ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-10'];
    expect(streakFrom(days, today)).toEqual({ current: 0, longest: 3, today: false });
  });

  it('crosses a month boundary', () => {
    expect(streakFrom(['2026-12-31', '2027-01-01'], '2027-01-01')).toEqual({ current: 2, longest: 2, today: true });
  });
});
