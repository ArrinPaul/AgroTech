import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'demo']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // Allow context files to export both Provider components and hooks
      'react-refresh/only-export-components': ['warn', { allowExportNames: ['useAuthContext', 'useData', 'useOrganization', 'useHasRole', 'useCurrentUser', 'useToast', 'useTheme', 'KEYBOARD_SHORTCUTS', 'useGlobalKeyboardShortcuts', 'useFocusTrap', 'useAnnouncer'] }],
      // Allow explicit any in utility functions with proper generic constraints
      '@typescript-eslint/no-explicit-any': 'warn',
    },
  },
])
