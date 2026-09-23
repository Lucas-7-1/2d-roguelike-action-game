import { getShopIcon, getUpgradeIcon } from '../game/icons';

type IconProps = {
  size?: number;
  className?: string;
};

/** Decorative icons inherit their adjacent label/container's color. */
function IconPath({ path, size = 24, className }: IconProps & { path: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d={path} />
    </svg>
  );
}

export function GameIcon({ id, ...props }: IconProps & { id: string }) {
  return <IconPath path={getUpgradeIcon(id)} {...props} />;
}

export function ShopIcon({ glyph, ...props }: IconProps & { glyph: string }) {
  return <IconPath path={getShopIcon(glyph)} {...props} />;
}
