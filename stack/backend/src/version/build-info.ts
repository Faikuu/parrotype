/** Build metadata from the environment at start (APP_VERSION, GIT_SHA). Unset or blank values are "unknown". */
export interface BuildInfo {
  version: string;
  commit: string;
}

export function buildInfo(env: NodeJS.ProcessEnv = process.env): BuildInfo {
  return {
    version: env.APP_VERSION?.trim() || 'unknown',
    commit: env.GIT_SHA?.trim() || 'unknown',
  };
}
