import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores([
    '**/node_modules/**',
    '**/coverage/**',
    '**/.cache/**',
    '**/*.tsbuildinfo',
    'build',
    'public',
    '.react-router',
    // No TypeScript project includes the ESLint config itself.
    'eslint.config.js'
  ]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        // app/ and ssr/ belong to tsconfig.app.json; tests/ to tsconfig.test.json; server.ts and the configs to tsconfig.node.json
        projectService: true,
        tsconfigRootDir: import.meta.dirname
      }
    },
    settings: { react: { version: 'detect' } }
  },
  react.configs.flat.recommended,
  react.configs.flat['jsx-runtime'],
  reactHooks.configs.flat.recommended,
  jsxA11y.flatConfigs.recommended,
  prettier,
  {
    rules: {
      // Correctness
      curly: 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports', fixStyle: 'inline-type-imports' }],
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_', ignoreRestSiblings: true }
      ],
      '@typescript-eslint/no-non-null-assertion': 'error',

      // Complexity and size guardrails
      complexity: ['warn', 10],
      'max-depth': ['warn', 4],
      'max-lines-per-function': ['warn', 75],
      'max-statements': ['warn', 20],
      'max-params': ['warn', 4],
      'max-nested-callbacks': ['warn', 3],
      'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],

      // Clarity and simplicity
      'no-else-return': 'warn',
      'no-nested-ternary': 'warn',
      'no-unneeded-ternary': 'warn'
    }
  },
  {
    // The shadcn primitives are the registry's code: they forward props and import React as a namespace.
    files: ['app/components/ui/**'],
    rules: {
      'jsx-a11y/label-has-associated-control': 'off',
      '@typescript-eslint/consistent-type-imports': 'off'
    }
  },
  {
    // Loaders and actions throw Responses; the top-level Conform package has a v4 entry point.
    files: ['app/routes/**'],
    rules: {
      '@typescript-eslint/only-throw-error': 'off',
      'no-restricted-imports': ['error', { paths: [{ name: '@conform-to/zod', message: 'Use @conform-to/zod/v4.' }] }]
    }
  },
  {
    // server.ts and ssr/ run on Node, not in the browser
    files: ['server.ts', 'ssr/**'],
    languageOptions: { globals: globals.node }
  },
  {
    // A describe holds every case for one module; createRoutesStub returns loosely typed values.
    files: ['tests/**'],
    rules: {
      'max-lines-per-function': 'off',
      'max-nested-callbacks': 'off',
      'max-statements': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      'no-restricted-imports': ['error', { paths: [{ name: '@vitest/browser/context', message: 'Use vitest/browser.' }] }]
    }
  }
]);
