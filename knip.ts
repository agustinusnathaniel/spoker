import type { KnipConfig } from 'knip';

const config: KnipConfig = {
  entry: ['src/pages/_app.tsx', 'e2e.config.ts', 'tests/**/*.e2e.ts'],
  project: ['{src,tests}/**/*.{ts,tsx,js,jsx}'],
};

export default config;
