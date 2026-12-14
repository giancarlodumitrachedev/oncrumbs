import { BRAND_ASSETS } from "./brand";

export const ROCCO_POSES = [
  "smug",
  "shocked",
  "hustling",
  "boarding-pass",
  "pointing",
] as const;

export type RoccoPoseName = (typeof ROCCO_POSES)[number];

export interface RoccoPoseAsset {
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly defaultAlt: string;
}

const SHARED_ROCCO_ICON = {
  src: BRAND_ASSETS.roccoIcon.src,
  width: BRAND_ASSETS.roccoIcon.width,
  height: BRAND_ASSETS.roccoIcon.height,
} as const;

export const ROCCO_POSE_MAP: Readonly<Record<RoccoPoseName, RoccoPoseAsset>> = {
  smug: {
    ...SHARED_ROCCO_ICON,
    defaultAlt: "Rocco, the OnCrumbs pigeon",
  },
  shocked: {
    ...SHARED_ROCCO_ICON,
    defaultAlt: "Rocco reacting to a hotel trap",
  },
  hustling: {
    ...SHARED_ROCCO_ICON,
    defaultAlt: "Rocco checking weekend prices",
  },
  "boarding-pass": {
    ...SHARED_ROCCO_ICON,
    defaultAlt: "Rocco holding a weekend boarding pass",
  },
  pointing: {
    ...SHARED_ROCCO_ICON,
    defaultAlt: "Rocco pointing to a weekend deal",
  },
};

export function getRoccoPoseAsset(pose: RoccoPoseName): RoccoPoseAsset {
  return ROCCO_POSE_MAP[pose];
}
