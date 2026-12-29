import { defineConfig, globalIgnores } from 'eslint/config'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import js from '@eslint/js'
import { FlatCompat } from '@eslint/eslintrc'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all
})

export default defineConfig([
  globalIgnores([
    '.angular/**/*',
    '.github/**/*',
    '.husky/**/*',
    '.nx/**/*',
    '.scannerwork/**/*',
    '**/data-orchestrator-mock-server.js',
    'dist/**/*',
    'helm/**/*',
    'node_modules/**/*',
    'reports/**/*',
    'src/**/*.ico',
    'src/**/*.svg',
    'src/app/shared/generated/**/*',
    'src/assets/api/*'
  ]),
  {
    files: ['**/*.ts'],

    extends: compat.extends(
      'plugin:@angular-eslint/recommended',
      'plugin:@angular-eslint/template/process-inline-templates',
      'plugin:prettier/recommended',
      'plugin:@typescript-eslint/recommended'
    ),

    languageOptions: {
      globals: {
        __dirname: true
      },

      ecmaVersion: 'latest',
      sourceType: 'module',

      parserOptions: {
        tsconfigRootDir: __dirname,
        projectService: true
      }
    },

    rules: {
      semi: ['error', 'never'],

      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          vars: 'all',
          args: 'none'
        }
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-deprecated': 'warn',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase'
        }
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case'
        }
      ]
    }
  },
  {
    files: ['**/*.spec.ts'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off'
    }
  },
  {
    files: ['**/*.html'],

    extends: compat.extends('plugin:@angular-eslint/template/recommended', 'plugin:prettier/recommended'),

    rules: {
      'prettier/prettier': [
        'error',
        {
          singleQuote: true,
          parser: 'angular'
        }
      ],
      'no-restricted-syntax': [
        'warn',
        // Team-Konvention: einheitlich <p-button> statt pButton-Direktive
        {
          selector: 'Element$1[name="button"] > :matches(BoundAttribute, TextAttribute)[name="pButton"]',
          message: 'Bitte <p-button> (und ggf. [pt]="{ root: { id: \'...\' } }") statt <button pButton> verwenden.'
        },
        // In v20 als deprecated markiert
        {
          selector: 'Element$1[name=/^p-/] > :matches(BoundAttribute, TextAttribute)[name="styleClass"]',
          message: 'styleClass ist in PrimeNG 20 veraltet – bitte natives class verwenden.'
        },
        {
          selector: 'Template > :matches(BoundAttribute, TextAttribute)[name="pTemplate"]',
          message: 'pTemplate ist in PrimeNG 20 veraltet – bitte #name auf <ng-template> nutzen.'
        },
        {
          selector: 'Element$1 > :matches(BoundAttribute, TextAttribute)[name="pBadge"]',
          message: 'Die Direktive pBadge ist in PrimeNG 20 veraltet – bitte <p-overlay-badge> verwenden.'
        },
        {
          selector: 'Element$1[name="p-autocomplete"] > :matches(BoundAttribute, TextAttribute)[name="minLength"]',
          message: 'minLength ist in PrimeNG 20 veraltet – bitte minQueryLength verwenden.'
        },
        {
          selector: 'Element$1[name="p-button"] > :matches(BoundAttribute, TextAttribute)[name="badgeClass"]',
          message: 'badgeClass ist in PrimeNG 20 veraltet – bitte badgeSeverity verwenden.'
        },
        // In v20 entfernte Inputs
        {
          selector: 'Element$1[name="p-autocomplete"] > :matches(BoundAttribute, TextAttribute)[name="field"]',
          message: 'field wurde in PrimeNG 20 entfernt – bitte optionLabel verwenden.'
        },
        {
          selector: 'Element$1[name="p-autocomplete"] > :matches(BoundAttribute, TextAttribute)[name="itemSize"]',
          message: 'itemSize wurde in PrimeNG 20 entfernt – bitte virtualScrollItemSize verwenden.'
        },
        {
          selector: 'Element$1[name="p-accordion"] > :matches(BoundAttribute, TextAttribute)[name="activeIndex"]',
          message: 'activeIndex wurde in PrimeNG 20 entfernt – bitte value verwenden.'
        },
        // In v20 entfernte Komponenten-Selektoren (inkl. Kebab-/CamelCase)
        {
          selector:
            'Element$1[name=/^p-(calendar|dropdown|inputSwitch|input-switch|overlayPanel|overlay-panel|sidebar|chips|tabMenu|tab-menu|steps|inlineMessage|inline-message|tabView|tab-view|accordionTab|accordion-tab|messages)$/]',
          message:
            'Veralteter PrimeNG-Selektor (in v20 entfernt) – bitte Nachfolger nutzen (z. B. p-datepicker, p-select, p-toggleswitch, p-popover, p-drawer, p-tabs).'
        }
      ]
    }
  },
  {
    files: ['**/*inline-template-*.component.html'],
    rules: {
      'prettier/prettier': 'off'
    }
  }
])
