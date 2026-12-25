import { VersionController } from './version.controller';

describe('VersionController', () => {
  const saved = { APP_VERSION: process.env.APP_VERSION, GIT_SHA: process.env.GIT_SHA };

  afterEach(() => {
    process.env.APP_VERSION = saved.APP_VERSION;
    process.env.GIT_SHA = saved.GIT_SHA;
  });

  it('reports unknown when build metadata is not set', () => {
    delete process.env.APP_VERSION;
    delete process.env.GIT_SHA;
    expect(new VersionController().version()).toEqual({ version: 'unknown', commit: 'unknown' });
  });

  it('reports the configured version and commit', () => {
    process.env.APP_VERSION = '2.6.0';
    process.env.GIT_SHA = '65c3b42';
    expect(new VersionController().version()).toEqual({ version: '2.6.0', commit: '65c3b42' });
  });

  it('treats blank values as unknown', () => {
    process.env.APP_VERSION = '  ';
    process.env.GIT_SHA = '';
    expect(new VersionController().version()).toEqual({ version: 'unknown', commit: 'unknown' });
  });
});
