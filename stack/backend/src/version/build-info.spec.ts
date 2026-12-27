import { buildInfo } from './build-info';

describe('buildInfo', () => {
  it('reports unknown when unset or blank', () => {
    expect(buildInfo({})).toEqual({ version: 'unknown', commit: 'unknown' });
    expect(buildInfo({ APP_VERSION: ' ', GIT_SHA: '' })).toEqual({ version: 'unknown', commit: 'unknown' });
  });

  it('reads APP_VERSION and GIT_SHA', () => {
    expect(buildInfo({ APP_VERSION: '2.6.1', GIT_SHA: '029b1fa' })).toEqual({ version: '2.6.1', commit: '029b1fa' });
  });
});
