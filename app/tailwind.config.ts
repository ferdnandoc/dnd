import type { Config } from 'tailwindcss';

/**
 * Design tokens (see "UI conventions" in README.md).
 * Contrast (WCAG, text on ink / slate): bone 15.7 / 13.8, mist 7.5 / 6.6, teal 7.5 / 6.6,
 * ember 7.1 / 6.2, danger-soft 6.8 / 6.0. `danger` itself is for fills and borders; use
 * `danger-soft` for text.
 */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0F1318', // page background
        fog: '#090C11', // deepest tone: what the fog fades to
        glow: '#BFEFE7', // lit cells and the wordmark highlight (decoration only, never text on panels)
        slate: { DEFAULT: '#1A2029', hover: '#232B36' }, // panels and cards
        bone: '#E8ECEF', // primary text
        mist: '#9AA6B2', // secondary text
        line: { DEFAULT: '#2A3340', strong: '#6B7785' }, // subtle borders; input borders (3:1)
        teal: { DEFAULT: '#3FB6A8', hover: '#5CCABD' }, // visible to everyone / primary action
        ember: { DEFAULT: '#E8873A', hover: '#F09A57' }, // ONLY what is exclusive to the game master
        danger: { DEFAULT: '#E5484D', hover: '#EE6A6E', soft: '#F2777B', bg: '#2B1619' },
        success: { soft: '#5CCABD', bg: '#12292A' },
      },
      fontFamily: {
        sans: ['var(--font-body)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-body)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      // Simple type scale: page title, section, body, aux (helper text).
      fontSize: {
        title: ['1.625rem', { lineHeight: '2rem', fontWeight: '600', letterSpacing: '-0.01em' }],
        // Entry pages (login, campaign header): the one place the type is allowed to be big.
        display: ['clamp(2rem, 1.4rem + 2.6vw, 3.25rem)', { lineHeight: '1.05', fontWeight: '700', letterSpacing: '-0.03em' }],
        section: ['1.125rem', { lineHeight: '1.625rem', fontWeight: '600' }],
        body: ['1rem', { lineHeight: '1.5rem' }],
        aux: ['0.875rem', { lineHeight: '1.25rem' }],
      },
      maxWidth: {
        measure: '65ch', // keeps text lines under 80 characters
      },
    },
  },
  plugins: [],
};

export default config;
