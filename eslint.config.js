import js from '@eslint/js';
import globals from 'globals';
import astro from 'eslint-plugin-astro';
import svelte from 'eslint-plugin-svelte';
import svelteParser from 'svelte-eslint-parser';

/**
 * Konfigurasi ESLint (flat config) untuk Astro + Svelte + JavaScript ESM.
 *
 * Aturan dibuat untuk menangkap kesalahan nyata (variabel tak terpakai,
 * perbandingan longgar, kode mati) tanpa memaksa gaya penulisan yang berisik.
 */
export default [
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      '.astro/**',
      'coverage/**',
      'test-results/**',
      'playwright-report/**',
      'storage/**',
      'drizzle/**',
      'public/**',
      '.tmp/**',
    ],
  },

  js.configs.recommended,

  {
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'off',
      eqeqeq: ['error', 'smart'],
      'no-var': 'error',
      'prefer-const': ['error', { destructuring: 'all' }],
      'no-throw-literal': 'error',
      'no-return-await': 'error',
    },
  },

  // Berkas uji memakai API Vitest/Playwright.
  {
    files: ['tests/**/*.js', 'scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        ...globals.node,
        describe: 'readonly',
        it: 'readonly',
        test: 'readonly',
        expect: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        vi: 'readonly',
      },
    },
  },

  ...astro.configs.recommended,

  ...svelte.configs.recommended,
  {
    files: ['**/*.svelte'],
    languageOptions: {
      parser: svelteParser,
      parserOptions: { ecmaVersion: 2024, sourceType: 'module' },
      globals: { ...globals.browser },
    },
    rules: {
      // SvelteKit tidak dipakai, jadi aturan khusus SvelteKit dimatikan.
      'svelte/no-navigation-without-resolve': 'off',
      'svelte/prefer-svelte-reactivity': 'off',
      'svelte/no-at-html-tags': 'error',
      // `let { ... } = $props()` adalah bentuk wajib di Svelte 5 runes.
      'prefer-const': 'off',
    },
  },

  // Halaman Astro: frontmatter boleh memakai `return` di tingkat atas dan
  // variabelnya sering hanya dipakai di template, jadi aturan ini dilonggarkan.
  {
    files: ['**/*.astro'],
    languageOptions: {
      parserOptions: {
        ecmaFeatures: { globalReturn: true },
      },
    },
    rules: {
      'no-unused-vars': 'off',
    },
  },
];
