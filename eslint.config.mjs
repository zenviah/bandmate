import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// Styling must live in stylesheets (CSS Modules / styles/global.css), never in the markup.
// These JSX props are inline styles or Mantine "style props", which render as inline styles.
// Props that pick a theme-defined variant (variant, size, color) are allowed.
const STYLE_PROPS = [
  'style',
  // Mantine spacing style props
  'm',
  'my',
  'mx',
  'mt',
  'mb',
  'ml',
  'mr',
  'ms',
  'me',
  'p',
  'py',
  'px',
  'pt',
  'pb',
  'pl',
  'pr',
  'ps',
  'pe',
  // Mantine sizing / colour / typography / position style props
  'w',
  'miw',
  'maw',
  'h',
  'mih',
  'mah',
  'c',
  'bg',
  'bd',
  'bdrs',
  'opacity',
  'ff',
  'fz',
  'fw',
  'lts',
  'ta',
  'lh',
  'fs',
  'tt',
  'td',
  'pos',
  'top',
  'left',
  'bottom',
  'right',
  'inset',
  'display',
  'flex',
  // Layout props on Group/Stack/Flex/SimpleGrid/Table
  'gap',
  'rowGap',
  'columnGap',
  'justify',
  'align',
  'wrap',
  'direction',
  'spacing',
  'verticalSpacing',
  'horizontalSpacing',
  // Visual props
  'radius',
  'shadow'
]

export default defineConfig([
  globalIgnores([
    'out/**',
    'dist/**',
    'node_modules/**',
    'test-results/**',
    'playwright-report/**',
    'src/backend/db/migrations/**'
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx,mjs,cjs}'],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }
      ]
    }
  },
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      // The UI may only reach the backend through the BandmateApi interface layer.
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'electron', message: 'The renderer must use the BandmateApi (useApi()).' },
            {
              name: 'better-sqlite3',
              message: 'The renderer must use the BandmateApi (useApi()).'
            },
            { name: 'drizzle-orm', message: 'The renderer must use the BandmateApi (useApi()).' }
          ],
          patterns: [
            {
              group: ['@backend/*', '**/backend/**', '**/main/**', '**/preload/**', 'node:*'],
              message: 'The renderer must use the BandmateApi (useApi()), not backend or Node code.'
            }
          ]
        }
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: `JSXAttribute[name.name=/^(${STYLE_PROPS.join('|')})$/]`,
          message:
            "Styling belongs in a stylesheet: move this to the component's .module.css and reference the class instead."
        }
      ]
    }
  }
])
