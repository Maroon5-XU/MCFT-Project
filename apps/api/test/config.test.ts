import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config';

const REQUIRED = {
  DATABASE_URL: 'postgres://mcft_api:secret@localhost:54322/mcft_dev',
  SUPABASE_URL: 'https://abcd.supabase.co/',
};

describe('loadConfig', () => {
  it('applies defaults', () => {
    const config = loadConfig(REQUIRED);
    expect(config.API_PORT).toBe(4000);
    expect(config.CORS_ORIGINS).toEqual(['http://localhost:5173']);
    expect(config.DATABASE_POOL_MAX).toBe(10);
    expect(config.SUPABASE_JWT_SECRET).toBeUndefined();
  });

  it('strips the trailing slash from SUPABASE_URL', () => {
    expect(loadConfig(REQUIRED).SUPABASE_URL).toBe('https://abcd.supabase.co');
  });

  it('splits and trims CORS origins', () => {
    const config = loadConfig({
      ...REQUIRED,
      CORS_ORIGINS: 'https://a.example, https://b.example',
    });
    expect(config.CORS_ORIGINS).toEqual(['https://a.example', 'https://b.example']);
  });

  it('fails fast on missing or invalid values', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ ...REQUIRED, DATABASE_URL: 'mysql://x' })).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ ...REQUIRED, CORS_ORIGINS: 'not a url' })).toThrow(/CORS_ORIGINS/);
    expect(() => loadConfig({ ...REQUIRED, API_PORT: '70000' })).toThrow(/API_PORT/);
    expect(() => loadConfig({ ...REQUIRED, SUPABASE_JWT_SECRET: 'short' })).toThrow(
      /SUPABASE_JWT_SECRET/,
    );
  });
});
