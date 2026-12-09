import { BRAND } from '../lib/brand.js'
import RiderMark from './home/RiderMark.jsx'

const sizes = {
  sm: 'h-6 w-6',
  md: 'h-7 w-7',
  lg: 'h-8 w-8',
  xl: 'h-10 w-10',
  hero: 'h-14 w-14',
}

/**
 * The Kronus rider as a flat one-colour glyph plus the wordmark — the same mark
 * the homepage masthead and sign-in page wear. `variant="light"` is for the
 * always-dark rail: white wordmark, brand lime rider. The default follows the
 * theme tokens so it reads on light and dark grounds alike.
 */
export default function Logo({ size = 'md', showText = true, variant = 'default', className = '' }) {
  const dark = variant === 'light'
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <RiderMark className={`${sizes[size] || sizes.md} ${dark ? 'text-[#96EE60]' : 'text-accent-orange'}`} />
      {showText ? (
        <span className={`font-display text-[17px] font-semibold leading-none ${dark ? 'text-white' : 'text-ink'}`}>
          {BRAND.name}
        </span>
      ) : (
        <span className="sr-only">{BRAND.name}</span>
      )}
    </span>
  )
}
