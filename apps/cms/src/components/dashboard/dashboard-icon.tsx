import type { CSSProperties } from "react";
import { cn } from "@three-acts/utils";
import bell from "../../assets/icons/bell.svg";
import bell18 from "../../assets/icons/bell-18.svg";
import folderSimplePlus from "../../assets/icons/folder-simple-plus.svg";
import globe from "../../assets/icons/globe.svg";
import gridFour from "../../assets/icons/grid-four.svg";
import listBullets from "../../assets/icons/list-bullets.svg";
import lock from "../../assets/icons/lock.svg";
import magnifyingGlass from "../../assets/icons/magnifying-glass.svg";
import monitor from "../../assets/icons/monitor.svg";
import monitor32 from "../../assets/icons/monitor-32.svg";
import user from "../../assets/icons/user.svg";
import usersThree from "../../assets/icons/users-three.svg";
import usersThree20 from "../../assets/icons/users-three-20.svg";
import warningCircle from "../../assets/icons/warning-circle.svg";

/**
 * The Phosphor glyphs the dashboard designs use, exported from Figma at the
 * size each one is drawn. Each file is the glyph's shape only: it's painted
 * through a mask in `currentColor`, so it follows the text colour.
 */
const icons = {
  bell: { src: bell, size: 14 },
  "bell-18": { src: bell18, size: 18 },
  "folder-simple-plus": { src: folderSimplePlus, size: 20 },
  globe: { src: globe, size: 14 },
  "grid-four": { src: gridFour, size: 14 },
  "list-bullets": { src: listBullets, size: 14 },
  lock: { src: lock, size: 20 },
  "magnifying-glass": { src: magnifyingGlass, size: 20 },
  monitor: { src: monitor, size: 20 },
  "monitor-32": { src: monitor32, size: 32 },
  user: { src: user, size: 13 },
  "users-three": { src: usersThree, size: 14 },
  "users-three-20": { src: usersThree20, size: 20 },
  "warning-circle": { src: warningCircle, size: 20 }
} as const;

export type DashboardIconName = keyof typeof icons;

export function DashboardIcon({ className, name }: { className?: string; name: DashboardIconName }) {
  const { size, src } = icons[name];
  const style: CSSProperties = { width: size, height: size, maskImage: `url("${src}")`, WebkitMaskImage: `url("${src}")` };
  return <span aria-hidden="true" className={cn("inline-block shrink-0 bg-current [mask-repeat:no-repeat] [mask-size:100%_100%]", className)} style={style} />;
}
