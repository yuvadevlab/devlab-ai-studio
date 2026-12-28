"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AccessDeniedScreen, useDevLabAuth } from "@yuva-devlab/auth-client";
import {
  Button,
  Hexagon,
  LogOut,
  Menu,
  Moon,
  Plus,
  StudioSelectField,
  Sun,
  Text,
  X,
  useTheme,
} from "@devlab-ai-studio/ui";
import { AuthPrompt } from "@/constants/auth.constants";
import {
  buildPortalLoginUrl,
  StudioQueryKey,
  StudioWebDefaults,
  StudioWebRoute,
} from "@/constants/routes.constants";
import { STUDIO_WEB_COPY } from "@/constants/ui-copy";
import { hasAppAccess, useStudioAccess } from "@/lib/auth-roles";
import { useActiveApp } from "@/lib/active-app";
import { fetchAnalyticsSummary, fetchApps, purgePortalSession } from "@/lib/studio-api";
import { NAV_ITEMS, PAGE_TITLES } from "./studio-shell.navigation";

export function StudioShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const { user, isLoading: isAuthLoading, logout } = useDevLabAuth();
  const hasStudioAccess =
    !user || hasAppAccess(user, [StudioWebDefaults.PORTAL_APP_ID, "devlab-ai-studio", "ai-studio"]);
  const { activeAppSlug, setActiveAppSlug } = useActiveApp();
  const { data: apps = [] } = useQuery({
    queryKey: [StudioQueryKey.APPS],
    queryFn: fetchApps,
    enabled: !isAuthLoading && Boolean(user) && hasStudioAccess,
  });

  const selectedApp = apps.find((app) => app.slug === activeAppSlug) ?? apps[0];
  const { data: summary } = useQuery({
    queryKey: [StudioQueryKey.ANALYTICS_SUMMARY, selectedApp?.slug ?? ""],
    queryFn: () => fetchAnalyticsSummary(selectedApp?.slug ?? ""),
    enabled: Boolean(selectedApp?.slug),
    refetchInterval: StudioWebDefaults.TELEMETRY_REFETCH_MS,
  });

  const currentPage = pathname.startsWith(StudioWebRoute.MODELS)
    ? STUDIO_WEB_COPY.NAV.MODELS
    : (PAGE_TITLES[pathname] ?? STUDIO_WEB_COPY.NAV.OVERVIEW);
  const budgetUsd = selectedApp ? Number(selectedApp.monthlyBudgetUsd) : 0;
  const spendUsd = summary ? Number(summary.totalCostUsd) : 0;
  const budgetPct = budgetUsd > 0 ? Math.min(100, Math.max(0, (spendUsd / budgetUsd) * 100)) : 0;
  const operatorName = user?.name || STUDIO_WEB_COPY.BRAND.OPERATOR_NAME;
  const operatorRole = user?.email || STUDIO_WEB_COPY.BRAND.OPERATOR_ROLE;
  const { canManagePlatform: showProvidersNav } = useStudioAccess();
  const visibleNavItems = NAV_ITEMS.filter(
    (item) => item.href !== StudioWebRoute.PROVIDERS || showProvidersNav,
  );
  const operatorInitials = operatorName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const handleSignOut = () => {
    logout();
    purgePortalSession();
    const returnUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${StudioWebRoute.OVERVIEW}`
        : StudioWebRoute.OVERVIEW;
    window.location.href = buildPortalLoginUrl({
      redirectUrl: returnUrl,
      prompt: AuthPrompt.LOGIN,
    });
  };

  if (!isAuthLoading && user && !hasStudioAccess) {
    return (
      <AccessDeniedScreen
        appName={STUDIO_WEB_COPY.BRAND.NAME}
        userEmail={user.email}
        portalUrl={StudioWebDefaults.PORTAL_WEB_URL}
        onSwitchAccount={handleSignOut}
      />
    );
  }

  return (
    <div className="studio-layout">
      {mobileNavOpen ? (
        <button
          type="button"
          className="studio-mobile-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMobileNavOpen(false)}
        />
      ) : null}
      <aside
        id="studio-sidebar"
        className={`studio-sidebar${mobileNavOpen ? " is-mobile-open" : ""}`}
      >
        <Link
          href={StudioWebRoute.OVERVIEW}
          className="studio-brand"
          aria-label={STUDIO_WEB_COPY.NAV.OVERVIEW}
          onClick={() => setMobileNavOpen(false)}
        >
          <span className="studio-brand-mark">
            <Hexagon size={20} strokeWidth={2.2} />
          </span>
          <span className="studio-brand-name">
            {STUDIO_WEB_COPY.BRAND.NAME_PREFIX}
            <span>{STUDIO_WEB_COPY.BRAND.NAME_ACCENT}</span>
          </span>
          <span className="studio-brand-build">{STUDIO_WEB_COPY.BRAND.BUILD_BADGE}</span>
        </Link>

        <div className="studio-sidebar-label">{STUDIO_WEB_COPY.BRAND.WORKSPACE_LABEL}</div>
        <StudioSelectField
          ariaLabel={STUDIO_WEB_COPY.BRAND.WORKSPACE_LABEL}
          value={selectedApp?.slug ?? ""}
          onValueChange={setActiveAppSlug}
          placeholder={STUDIO_WEB_COPY.BRAND.NO_APP_SELECTED}
          options={apps.map((app) => ({ value: app.slug, label: app.slug }))}
        />

        <div className="studio-sidebar-label">{STUDIO_WEB_COPY.BRAND.PLATFORM_LABEL}</div>
        <nav className="studio-navigation" aria-label={STUDIO_WEB_COPY.BRAND.PLATFORM_LABEL}>
          {visibleNavItems.map(({ href, label, icon: Icon }) => {
            const active =
              href === StudioWebRoute.MODELS
                ? pathname.startsWith(StudioWebRoute.MODELS)
                : pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`studio-nav-item${active ? " is-active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => setMobileNavOpen(false)}
              >
                <Icon size={17} strokeWidth={1.8} />
                <span>{label}</span>
                {href === StudioWebRoute.TELEMETRY ? <span className="studio-live-dot" /> : null}
              </Link>
            );
          })}
        </nav>

        <div className="studio-sidebar-bottom">
          <div className="studio-usage-line">
            <span>{STUDIO_WEB_COPY.BRAND.BUDGET_LABEL}</span>
            <Text as="strong">
              {selectedApp
                ? `$${spendUsd.toFixed(2)} / $${budgetUsd.toLocaleString()}`
                : `$${budgetUsd.toLocaleString()}`}
            </Text>
          </div>
          <div className="studio-usage-track">
            <span style={{ width: `${budgetPct.toFixed(1)}%` }} />
          </div>
          <div className="studio-user-row">
            <span className="studio-avatar">
              {operatorInitials || STUDIO_WEB_COPY.BRAND.OPERATOR_INITIALS}
            </span>
            <span className="studio-user-copy">
              <Text as="strong">{operatorName}</Text>
              <Text as="small">{operatorRole}</Text>
            </span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={STUDIO_WEB_COPY.BRAND.THEME_TOGGLE_LABEL}
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            >
              {resolvedTheme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={STUDIO_WEB_COPY.BRAND.SIGN_OUT_LABEL}
              onClick={handleSignOut}
            >
              <LogOut size={15} />
            </Button>
          </div>
        </div>
      </aside>

      <div className="studio-main-column">
        <header className="studio-topbar">
          <Button
            className="studio-mobile-menu"
            variant="ghost"
            size="icon"
            aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"}
            aria-controls="studio-sidebar"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((open) => !open)}
          >
            {mobileNavOpen ? <X size={18} /> : <Menu size={18} />}
          </Button>
          <div className="studio-breadcrumb">
            <span>{STUDIO_WEB_COPY.BRAND.BREADCRUMB_ROOT}</span>
            <span>/</span>
            <Text as="strong">{currentPage}</Text>
          </div>
          <div className="studio-topbar-actions">
            {selectedApp ? (
              <span className="studio-topbar-app">
                <span className="studio-live-dot" />
                {selectedApp.slug}
              </span>
            ) : null}
            <span className="studio-topbar-separator" />
            <Button
              variant="outline"
              size="sm"
              aria-label={STUDIO_WEB_COPY.BRAND.NEW_PROVIDER_CTA}
              onClick={() => router.push(StudioWebRoute.PROVIDERS)}
            >
              <Plus size={14} />
              <span className="studio-new-provider-label">
                {STUDIO_WEB_COPY.BRAND.NEW_PROVIDER_CTA}
              </span>
            </Button>
          </div>
        </header>

        <main className="studio-main">{children}</main>

        <footer className="studio-footer">
          <span>{STUDIO_WEB_COPY.BRAND.FOOTER_TEXT}</span>
          <span>{selectedApp?.slug ?? STUDIO_WEB_COPY.BRAND.NO_APP_SELECTED}</span>
        </footer>
      </div>
    </div>
  );
}
