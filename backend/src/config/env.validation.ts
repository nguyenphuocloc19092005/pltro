const REQUIRED_KEYS = [
  'DB_HOST',
  'DB_PORT',
  'DB_USERNAME',
  'DB_NAME',
  'JWT_ACCESS_SECRET',
  'JWT_REFRESH_SECRET',
  'JWT_ACCESS_TTL_SECONDS',
  'JWT_REFRESH_TTL_SECONDS',
  'FRONTEND_URL',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_CALLBACK_URL',
] as const;

const NUMERIC_KEYS = ['DB_PORT', 'JWT_ACCESS_TTL_SECONDS', 'JWT_REFRESH_TTL_SECONDS'] as const;
const SECRET_KEYS = ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const;

/** Fails fast at startup with a readable list of configuration problems. */
export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const problems: string[] = [];

  for (const key of REQUIRED_KEYS) {
    const value = config[key];
    if (typeof value !== 'string' || value.trim() === '') {
      problems.push(`${key} is required`);
    }
  }
  for (const key of NUMERIC_KEYS) {
    const value = config[key];
    if (typeof value === 'string' && value !== '' && !/^\d+$/.test(value)) {
      problems.push(`${key} must be a positive integer`);
    }
  }
  for (const key of SECRET_KEYS) {
    const value = config[key];
    if (typeof value === 'string' && value !== '' && value.length < 32) {
      problems.push(`${key} must be at least 32 characters`);
    }
  }
  if (config['JWT_ACCESS_SECRET'] !== undefined && config['JWT_ACCESS_SECRET'] === config['JWT_REFRESH_SECRET']) {
    problems.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different');
  }

  if (config['STORAGE_DRIVER'] === 'cloudinary') {
    for (const key of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET']) {
      const value = config[key];
      if (typeof value !== 'string' || value.trim() === '') {
        problems.push(`${key} is required when STORAGE_DRIVER=cloudinary`);
      }
    }
  }
  const dataKey = config['DATA_ENCRYPTION_KEY'];
  if (config['NODE_ENV'] === 'production' && (typeof dataKey !== 'string' || dataKey.length < 32)) {
    problems.push('DATA_ENCRYPTION_KEY (at least 32 characters) is required in production to encrypt CCCD numbers');
  }
  if (config['NODE_ENV'] === 'production' && config['COOKIE_SECURE'] !== 'true') {
    problems.push('COOKIE_SECURE must be true in production (HTTPS)');
  }

  if (problems.length > 0) {
    throw new Error(`Invalid environment configuration:\n - ${problems.join('\n - ')}`);
  }
  return config;
}
