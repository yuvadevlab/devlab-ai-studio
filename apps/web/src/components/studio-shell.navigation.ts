import {
  Activity,
  AppWindow,
  Boxes,
  Cpu,
  LayoutDashboard,
  Sliders,
  Terminal,
} from "@devlab-ai-studio/ui";
import { StudioWebRoute } from "@/constants/routes.constants";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";

export const NAV_ITEMS = [
  { href: StudioWebRoute.OVERVIEW, label: STUDIO_WEB_COPY.NAV.OVERVIEW, icon: LayoutDashboard },
  { href: StudioWebRoute.PROVIDERS, label: STUDIO_WEB_COPY.NAV.PROVIDERS, icon: Cpu },
  { href: StudioWebRoute.MODELS, label: STUDIO_WEB_COPY.NAV.MODELS, icon: Boxes },
  { href: StudioWebRoute.APPS, label: STUDIO_WEB_COPY.NAV.APPS, icon: AppWindow },
  { href: StudioWebRoute.PROFILES, label: STUDIO_WEB_COPY.NAV.PROFILES, icon: Sliders },
  { href: StudioWebRoute.TELEMETRY, label: STUDIO_WEB_COPY.NAV.TELEMETRY, icon: Activity },
  { href: StudioWebRoute.PLAYGROUND, label: STUDIO_WEB_COPY.NAV.PLAYGROUND, icon: Terminal },
] as const;

export const PAGE_TITLES: Record<string, string> = {
  [StudioWebRoute.OVERVIEW]: STUDIO_WEB_COPY.NAV.OVERVIEW,
  [StudioWebRoute.PROVIDERS]: STUDIO_WEB_COPY.NAV.PROVIDERS,
  [StudioWebRoute.MODELS]: STUDIO_WEB_COPY.NAV.MODELS,
  [StudioWebRoute.APPS]: STUDIO_WEB_COPY.NAV.APPS,
  [StudioWebRoute.PROFILES]: STUDIO_WEB_COPY.NAV.PROFILES,
  [StudioWebRoute.TELEMETRY]: STUDIO_WEB_COPY.NAV.TELEMETRY,
  [StudioWebRoute.PLAYGROUND]: STUDIO_WEB_COPY.NAV.PLAYGROUND,
};
