import icon from '../assets/brand/budtale-icon.webp';

/** The Budtale app icon (the same artwork as the launcher, Play listing and favicons; docs/brand). */
export function BagichaLogo({ size = 56, className }: { size?: number; className?: string }) {
  return <img src={icon} width={size} height={size} alt="Budtale logo" className={className} draggable={false} />;
}
