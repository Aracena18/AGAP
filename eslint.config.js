import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'dist-api', 'dist-worker', 'apps/coop-site/dist', 'node_modules', '.worktrees', '.superpowers', 'graft', 'graphify-out', 'playwright-report', 'test-results', 'backups', '.backups', 'private-documents', '.platform-test', 'artifacts', 'AGAP_Accepted_Design_Archive_*'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['infra/scripts/*.mjs', 'apps/coop-site/scripts/*.mjs'], languageOptions: { globals: globals.node } },
  { files: ['design-library/specimens/**/*.js', 'design-library/prototypes/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['**/*.{ts,tsx}'], languageOptions: { globals: { ...globals.browser, ...globals.node } }, plugins: { 'react-hooks': hooks }, rules: { ...hooks.configs.recommended.rules } },
  {
    files: ['packages/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['**/src/domain', '**/src/domain/*', '**/src/app/*', '**/src/features/*', '**/src/demo/*', '**/src/shared/*', '**/apps/**'],
          message: 'Shared packages must not import from frontend src/ or apps/. Import from packages/domain, packages/contracts, or packages/finance.',
        }],
      }],
    },
  },
  {
    files: ['apps/api/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['**/src/domain', '**/src/domain/*', '**/src/app/*', '**/src/features/*', '**/src/demo/*', '**/src/shared/*', '**/apps/web/**'],
          message: 'Server apps must not import from frontend apps/web/. Import from packages/domain, packages/finance, or packages/contracts.',
        }],
      }],
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [
          {
            group: ['**/apps/api/**'],
            message: 'Frontend code must not import from apps/api/. Import shared contracts from packages/contracts or packages/api-client.',
          },
          {
            group: ['**/features/access/useCommand*', '**/features/access/usePage*', '**/features/access/useUnsavedChanges*'],
            message: 'Shared workspace hooks live in apps/web/src/shared/hooks/.',
          },
          {
            group: ['**/design-library/**'],
            message: 'Frontend code must not import from design-library/. Place runtime assets in apps/web/src/assets/ or apps/web/public/.',
          },
        ],
      }],
    },
  },
  {
    files: ['apps/coop-site/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['**/apps/api/**', '**/apps/web/**', '**/packages/**', '**/design-library/**'],
          message: 'Public cooperative site must stay isolated from AGAP runtime apps, shared financial packages, and design-library.',
        }],
      }],
    },
  },
);
