import { getDynamicNavItems, subscribeToNavigationUpdates } from "@/addons/addons-runtime-context";
import { listStudioApps } from "@/features/studio/api";
import { subscribeStudioAppsChanged } from "@/features/studio/studio-events";
import type { StudioAppRecord } from "@/features/studio/types";
import { Icons } from "@wealthfolio/ui/components/ui/icons";
import { LayoutGrid, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { getAddonNavPinKey, useAddonNavigationPins } from "./addon-navigation-pins";

export interface NavLink {
  id?: string;
  title: string;
  href: string;
  icon?: ReactNode;
  keywords?: string[];
  label?: string; // Optional descriptive label for launcher/search
}

export interface NavigationProps {
  primary: NavLink[];
  secondary?: NavLink[];
  addons?: NavLink[];
  addonMenuItems?: NavLink[];
  pinnedAddons?: NavLink[];
  setAddonPinned?: (item: NavLink, pinned: boolean) => void;
}

type TFunction = ReturnType<typeof useTranslation>["t"];

function buildStaticNavigation(t: TFunction): NavigationProps {
  return {
    primary: [
      {
        icon: <Icons.Insight className="size-6" />,
        title: t("common:dashboard"),
        href: "/dashboard",
        keywords: ["home", "overview", "summary"],
        label: t("common:nav.label_dashboard"),
      },
      {
        icon: <Icons.Dashboard className="size-6" />,
        title: t("common:insights"),
        href: "/insights",
        keywords: ["insights", "Analytics"],
        label: t("common:nav.label_insights"),
      },
      {
        icon: <Icons.Holdings className="size-6" />,
        title: t("common:holdings"),
        href: "/holdings",
        keywords: ["Holdings", "portfolio", "assets", "positions", "stocks"],
        label: t("common:nav.label_holdings"),
      },
      {
        icon: <Icons.Activity className="size-6" />,
        title: t("common:activities"),
        href: "/activities",
        keywords: ["transactions", "trades", "history"],
        label: t("common:nav.label_activities"),
      },
      {
        icon: <Icons.Goals className="size-6" />,
        title: t("common:goals"),
        href: "/goals",
        keywords: ["goals", "fire", "retire", "retirement", "savings", "planner"],
        label: t("common:nav.label_goals"),
      },
      {
        icon: <Icons.Sparkles className="size-6" />,
        title: t("common:assistant"),
        href: "/assistant",
        keywords: ["ai", "assistant", "chat", "help", "ask"],
        label: t("common:nav.label_assistant"),
      },
    ],
    secondary: [
      {
        icon: <LayoutGrid className="size-6" />,
        title: "App Studio",
        href: "/studio",
        keywords: ["studio", "ai", "builder", "apps", "custom", "widgets"],
        label: "Create custom interactive portfolio apps with AI",
      },
      {
        icon: <Icons.Settings className="size-6" />,
        title: t("common:settings"),
        href: "/settings",
        keywords: ["preferences", "config", "configuration"],
      },
    ],
  };
}

export function useNavigation() {
  const { t } = useTranslation();
  const staticNavigation = useMemo(() => buildStaticNavigation(t), [t]);
  const [dynamicItems, setDynamicItems] = useState<NavigationProps["addons"]>([]);
  const [pinnedStudioApps, setPinnedStudioApps] = useState<StudioAppRecord[]>([]);
  const { hasConfiguredAddonPins, pinnedAddonIdSet, setAddonPinned, setPinnedAddonIds } =
    useAddonNavigationPins();

  // Load pinned Studio apps into navigation
  useEffect(() => {
    let active = true;
    const loadPinned = async () => {
      try {
        const all = await listStudioApps();
        if (active) {
          setPinnedStudioApps(all.filter((a) => a.pinnedToSidebar === 1));
        }
      } catch {
        // Ignore when backend is not ready yet or offline
      }
    };
    void loadPinned();
    const unsub = subscribeStudioAppsChanged(() => {
      void loadPinned();
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Subscribe to navigation updates from addons
  useEffect(() => {
    const updateDynamicItems = () => {
      const itemsFromRuntime = getDynamicNavItems();
      setDynamicItems(itemsFromRuntime);
    };

    // Initial load
    updateDynamicItems();

    // Subscribe to updates
    const unsubscribe = subscribeToNavigationUpdates(updateDynamicItems);

    return () => {
      unsubscribe();
    };
  }, []);

  // Spending lives entirely on the dashboard tab (and its deep-linked pages);
  // no top-level nav entry. Combine static navigation items with addons.
  const primary = [...staticNavigation.primary];
  const addons = useMemo(() => dynamicItems ?? [], [dynamicItems]);

  useEffect(() => {
    if (hasConfiguredAddonPins || addons.length !== 1) {
      return;
    }

    const onlyAddonId = getAddonNavPinKey(addons[0]);
    setPinnedAddonIds((currentIds) =>
      currentIds.includes(onlyAddonId) ? currentIds : [...currentIds, onlyAddonId],
    );
  }, [addons, hasConfiguredAddonPins, setPinnedAddonIds]);

  const pinnedAddons = useMemo(
    () => addons.filter((item) => pinnedAddonIdSet.has(getAddonNavPinKey(item))),
    [addons, pinnedAddonIdSet],
  );
  const addonMenuItems = useMemo(
    () => addons.filter((item) => !pinnedAddonIdSet.has(getAddonNavPinKey(item))),
    [addons, pinnedAddonIdSet],
  );
  const pinnedStudioNavItems: NavLink[] = useMemo(
    () =>
      pinnedStudioApps.map((app) => ({
        id: `studio-app-${app.id}`,
        title: app.name,
        href: `/studio/view/${app.id}`,
        icon: <Sparkles className="size-5" />,
        keywords: ["studio", "custom", app.name.toLowerCase()],
      })),
    [pinnedStudioApps],
  );
  const secondary = useMemo(
    () => [...pinnedStudioNavItems, ...(staticNavigation.secondary ?? [])],
    [pinnedStudioNavItems, staticNavigation.secondary],
  );
  const navigation: NavigationProps = {
    primary,
    secondary,
    addons,
    addonMenuItems,
    pinnedAddons,
    setAddonPinned,
  };

  return navigation;
}

export function isPathActive(pathname: string, href: string): boolean {
  if (!href) {
    return false;
  }

  const ensureLeadingSlash = href.startsWith("/") ? href : `/${href}`;
  const normalize = (value: string) => {
    if (value.length > 1 && value.endsWith("/")) {
      return value.slice(0, -1);
    }
    return value;
  };

  const normalizedHref = normalize(ensureLeadingSlash);
  const normalizedPath = normalize(pathname);

  if (normalizedHref === "/") {
    return normalizedPath === "/";
  }

  // Dashboard and Net Worth are grouped together
  if (normalizedHref === "/dashboard") {
    return (
      normalizedPath === "/" || normalizedPath === "/dashboard" || normalizedPath === "/net-worth"
    );
  }

  // Keep App Studio active for builder routes only, not standalone pinned app views
  if (normalizedHref === "/studio") {
    return normalizedPath === "/studio" || normalizedPath.startsWith("/studio/apps/");
  }

  return normalizedPath === normalizedHref || normalizedPath.startsWith(`${normalizedHref}/`);
}
