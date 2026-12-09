import { ChevronRight, List, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { groupHeadings, type HeadingItem } from '../lib/headings';

const TOP_ID = '__doc_top__';
const HEADER_OFFSET = 104;

interface ScrollSpyProps {
  title: string;
  headings: HeadingItem[];
  readSurface?: boolean;
  onHeadingJump?: (id: string) => void;
}

interface IndicatorGeom {
  top: number;
  height: number;
  visible: boolean;
}

export function ScrollSpy({ title, headings, readSurface = false, onHeadingJump }: ScrollSpyProps) {
  const [activeId, setActiveId] = useState<string>(TOP_ID);
  const [readProgress, setReadProgress] = useState<number>(0);
  const [collapsed, setCollapsed] = useState<boolean>(false);
  const [railHovered, setRailHovered] = useState<boolean>(false);
  const [mobileOpen, setMobileOpen] = useState<boolean>(false);
  const [manualToggle, setManualToggle] = useState<Record<string, boolean>>({});
  const [indicator, setIndicator] = useState<IndicatorGeom>({
    top: 0,
    height: 18,
    visible: false,
  });
  const [hoverIndicator, setHoverIndicator] = useState<IndicatorGeom>({
    top: 0,
    height: 18,
    visible: false,
  });
  const [fadeEdges, setFadeEdges] = useState({ top: false, bottom: false });

  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const clickLockUntilRef = useRef<number>(0);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const initialHashHandledRef = useRef<boolean>(false);

  const groups = useMemo(() => groupHeadings(headings), [headings]);
  const isDenseDocument = headings.length >= 16;

  const activeParentId = useMemo(() => {
    if (activeId === TOP_ID) return null;
    const found = headings.find((h) => h.id === activeId);
    if (!found) return null;
    return found.parentId || found.id;
  }, [activeId, headings]);

  const isGroupExpanded = useCallback(
    (groupId: string) => {
      if (groupId in manualToggle) return manualToggle[groupId];
      // For concise/medium documents show full hierarchy; for huge articles auto-expand active branch
      if (!isDenseDocument) return true;
      return activeParentId === groupId;
    },
    [manualToggle, isDenseDocument, activeParentId]
  );

  const setItemRef = useCallback((id: string, el: HTMLButtonElement | null) => {
    if (el) {
      itemRefs.current.set(id, el);
    } else {
      itemRefs.current.delete(id);
    }
  }, []);

  // Measure sliding rail indicator geometry (compositor-driven transform!)
  const updateIndicator = useCallback(() => {
    const container = listRef.current;
    if (!container) return;

    let targetBtn = itemRefs.current.get(activeId);
    // If active subheading is inside a collapsed parent group, anchor bar to its visible parent
    if (!targetBtn && activeParentId) {
      targetBtn = itemRefs.current.get(activeParentId);
    }
    if (!targetBtn) {
      setIndicator((cur) => (cur.visible ? { ...cur, visible: false } : cur));
      return;
    }

    const top = targetBtn.offsetTop + 4;
    const height = Math.max(12, targetBtn.offsetHeight - 8);
    setIndicator({ top, height, visible: true });
  }, [activeId, activeParentId]);

  const updateScrollFades = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const hasTop = el.scrollTop > 8;
    const hasBottom = el.scrollTop + el.clientHeight < el.scrollHeight - 8;
    setFadeEdges((prev) =>
      prev.top === hasTop && prev.bottom === hasBottom
        ? prev
        : { top: hasTop, bottom: hasBottom }
    );
  }, []);

  // Scroll-spy tracking using throttled rAF over live heading positions
  useEffect(() => {
    let rafId = 0;

    const computeActive = () => {
      rafId = 0;
      const scrollY = window.scrollY;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0;
      setReadProgress(pct);

      if (performance.now() < clickLockUntilRef.current) return;

      if (headings.length === 0) {
        setActiveId(TOP_ID);
        return;
      }

      // Near very top before first heading reaches reading threshold
      if (scrollY < 44) {
        setActiveId(TOP_ID);
        return;
      }

      // At very bottom of page, activate the last visible heading
      if (docHeight > 80 && scrollY >= docHeight - 16) {
        const last = headings[headings.length - 1];
        if (last) {
          setActiveId(last.id);
          return;
        }
      }

      const activationLine = HEADER_OFFSET + 28;
      let current = TOP_ID;

      for (const h of headings) {
        const el = h.element && h.element.isConnected
          ? h.element
          : document.getElementById(h.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= activationLine) {
          current = h.id;
        } else {
          break;
        }
      }

      setActiveId(current);
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(computeActive);
    };

    computeActive();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [headings]);

  // Keep sliding active bar aligned on active change / expand / resize
  useLayoutEffect(() => {
    updateIndicator();
    updateScrollFades();
  }, [updateIndicator, updateScrollFades, headings, manualToggle, collapsed, railHovered, isDenseDocument]);

  // Smoothly keep the active TOC button inside the sidebar viewport for huge documents
  useEffect(() => {
    const container = listRef.current;
    const btn = itemRefs.current.get(activeId);
    if (!container || !btn) return;

    const pad = 40;
    const btnTop = btn.offsetTop;
    const btnBottom = btnTop + btn.offsetHeight;
    if (btnTop < container.scrollTop + pad) {
      container.scrollTo({ top: Math.max(0, btnTop - pad), behavior: 'smooth' });
    } else if (btnBottom > container.scrollTop + container.clientHeight - pad) {
      container.scrollTo({
        top: btnBottom - container.clientHeight + pad,
        behavior: 'smooth',
      });
    }
  }, [activeId]);

  const jumpTo = useCallback(
    (id: string) => {
      clickLockUntilRef.current = performance.now() + 650;
      setActiveId(id);
      setMobileOpen(false);

      if (id === TOP_ID) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        if (window.location.hash) {
          window.history.replaceState(
            null,
            '',
            window.location.pathname + window.location.search
          );
        }
        return;
      }

      const target =
        headings.find((h) => h.id === id)?.element || document.getElementById(id);
      if (!target) return;

      const targetTop =
        window.scrollY + target.getBoundingClientRect().top - HEADER_OFFSET;
      window.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });

      // Sync URL hash like grokipedia.com/page/...#early-professional-career
      try {
        window.history.replaceState(null, '', `#${encodeURIComponent(id)}`);
      } catch {
        // Ignore restricted history APIs inside opaque iframes
      }

      // Trigger subtle highlight flash on the jumped-to heading
      target.classList.remove('recto-heading-flash');
      void target.offsetWidth;
      target.classList.add('recto-heading-flash');

      onHeadingJump?.(id);
    },
    [headings, onHeadingJump]
  );

  // Honor initial URL `#hash` deep-link once headings mount
  useEffect(() => {
    if (initialHashHandledRef.current || headings.length === 0) return;
    const rawHash = window.location.hash.replace(/^#/, '');
    if (!rawHash) {
      initialHashHandledRef.current = true;
      return;
    }
    const decoded = decodeURIComponent(rawHash);
    const match = headings.find((h) => h.id === decoded);
    if (match) {
      initialHashHandledRef.current = true;
      window.requestAnimationFrame(() => jumpTo(match.id));
    }
  }, [headings, jumpTo]);

  // Handle browser back/forward hash changes
  useEffect(() => {
    const onHashChange = () => {
      const rawHash = window.location.hash.replace(/^#/, '');
      if (!rawHash) {
        jumpTo(TOP_ID);
        return;
      }
      const decoded = decodeURIComponent(rawHash);
      if (headings.some((h) => h.id === decoded)) {
        jumpTo(decoded);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [headings, jumpTo]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const handleBtnEnter = (btn: HTMLButtonElement) => {
    setHoverIndicator({
      top: btn.offsetTop + 4,
      height: Math.max(12, btn.offsetHeight - 8),
      visible: true,
    });
  };

  const handleListLeave = () => {
    setHoverIndicator((cur) => (cur.visible ? { ...cur, visible: false } : cur));
  };

  const openHoverCard = () => {
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    setRailHovered(true);
  };

  const scheduleCloseHoverCard = () => {
    if (hoverCloseTimerRef.current) window.clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setRailHovered(false);
    }, 180);
  };

  const toggleGroup = (groupId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setManualToggle((prev) => ({
      ...prev,
      [groupId]: !isGroupExpanded(groupId),
    }));
  };

  const displayTitle = title.trim() || 'Introduction';

  const allTickItems = useMemo(
    () => [
      { id: TOP_ID, label: displayTitle, level: 1 as const },
      ...headings.map((h) => ({ id: h.id, label: h.text, level: h.level })),
    ],
    [displayTitle, headings]
  );

  // Quiet full outline tree rendered inside desktop sidebar, hover card, or mobile drawer
  const renderOutlineList = (trackRefs: boolean) => {
    const progressTrailHeight = indicator.visible
      ? Math.max(0, indicator.top)
      : 0;

    return (
      <div className="relative">
        {/* Top overflow fade */}
        {trackRefs && fadeEdges.top && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-gradient-to-b to-transparent dark:from-[#111113] ${
              readSurface ? 'from-white' : 'from-[#F6F6F4]'
            }`}
          />
        )}

        <div
          ref={trackRefs ? listRef : undefined}
          onScroll={trackRefs ? updateScrollFades : undefined}
          onMouseLeave={trackRefs ? handleListLeave : undefined}
          className="recto-no-scrollbar relative max-h-[calc(100vh-170px)] overflow-y-auto py-0.5 pr-1"
        >
          {/* Continuous subtle vertical track hairline (Grokipedia signature) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1 left-[5px] top-1 w-px bg-zinc-200/90 dark:bg-zinc-800"
          />

          {/* Passed reading trail along hairline */}
          {trackRefs && progressTrailHeight > 0 && (
            <div
              aria-hidden="true"
              style={{
                transform: `translate3d(0, 4px, 0) scaleY(${Math.max(
                  0,
                  progressTrailHeight - 4
                )})`,
                transformOrigin: 'top',
              }}
              className="pointer-events-none absolute left-[5px] top-0 h-[1px] w-px bg-zinc-400/70 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] dark:bg-zinc-600"
            />
          )}

          {/* Subtle hover preview tick */}
          {trackRefs && (
            <div
              aria-hidden="true"
              style={{
                opacity: hoverIndicator.visible ? 1 : 0,
                transform: `translate3d(0, ${hoverIndicator.top}px, 0) scaleY(${hoverIndicator.height})`,
                transformOrigin: 'top',
              }}
              className="pointer-events-none absolute left-[4.5px] top-0 h-[1px] w-[2px] rounded-full bg-zinc-400/65 transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] dark:bg-zinc-500/75"
            />
          )}

          {/* Crisp sliding active indicator bar */}
          {trackRefs && (
            <div
              aria-hidden="true"
              style={{
                opacity: indicator.visible ? 1 : 0,
                transform: `translate3d(0, ${indicator.top}px, 0) scaleY(${indicator.height})`,
                transformOrigin: 'top',
              }}
              className="pointer-events-none absolute left-[4.5px] top-0 h-[1px] w-[2px] rounded-full bg-zinc-950 transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] dark:bg-zinc-100"
            />
          )}

          {/* Root document title / top anchor */}
          <button
            ref={trackRefs ? (el) => setItemRef(TOP_ID, el) : undefined}
            type="button"
            onClick={() => jumpTo(TOP_ID)}
            onMouseEnter={trackRefs ? (e) => handleBtnEnter(e.currentTarget) : undefined}
            aria-current={activeId === TOP_ID ? 'location' : undefined}
            className={`group relative flex w-full items-start rounded-r-md py-1.5 pl-4 pr-1 text-left text-[12.5px] leading-[1.35] transition-colors ${
              activeId === TOP_ID
                ? 'font-semibold text-zinc-950 dark:text-zinc-50'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
            }`}
          >
            {!trackRefs && activeId === TOP_ID && (
              <span
                aria-hidden="true"
                className="absolute bottom-1 left-[4.5px] top-1 w-[2px] rounded-full bg-zinc-950 dark:bg-zinc-100"
              />
            )}
            <span className="line-clamp-2">{displayTitle}</span>
          </button>

          {/* Hierarchical headings */}
          {groups.map(({ item, children }) => {
            const isDirectActive = activeId === item.id;
            const hasActiveChild = children.some((c) => c.id === activeId);
            const hasChildren = children.length > 0;
            const expanded = hasChildren && isGroupExpanded(item.id);
            const showFallbackBar =
              !trackRefs && (isDirectActive || (hasActiveChild && !expanded));

            return (
              <div key={item.id} className="mt-0.5">
                <div className="group/row relative flex items-start">
                  <button
                    ref={trackRefs ? (el) => setItemRef(item.id, el) : undefined}
                    type="button"
                    onClick={() => jumpTo(item.id)}
                    onMouseEnter={
                      trackRefs ? (e) => handleBtnEnter(e.currentTarget) : undefined
                    }
                    aria-current={isDirectActive ? 'location' : undefined}
                    className={`relative flex min-w-0 flex-1 items-start rounded-r-md py-1.5 pl-4 text-left text-[12.5px] leading-[1.35] transition-colors ${
                      hasChildren ? 'pr-6' : 'pr-1'
                    } ${
                      isDirectActive
                        ? 'font-semibold text-zinc-950 dark:text-zinc-50'
                        : hasActiveChild
                        ? 'font-medium text-zinc-800 dark:text-zinc-200'
                        : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                    }`}
                  >
                    {showFallbackBar && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-1 left-[4.5px] top-1 w-[2px] rounded-full bg-zinc-950 dark:bg-zinc-100"
                      />
                    )}
                    <span className="line-clamp-2">{item.text}</span>
                  </button>

                  {hasChildren && (
                    <button
                      type="button"
                      onClick={(e) => toggleGroup(item.id, e)}
                      aria-label={expanded ? `Collapse ${item.text}` : `Expand ${item.text}`}
                      aria-expanded={expanded}
                      className="absolute right-0 top-1 flex h-5 w-5 items-center justify-center rounded text-zinc-400 opacity-0 transition-opacity hover:text-zinc-800 focus-visible:opacity-100 group-hover/row:opacity-100 dark:text-zinc-500 dark:hover:text-zinc-200"
                    >
                      <ChevronRight
                        className={`h-3 w-3 transition-transform duration-150 ${
                          expanded ? 'rotate-90' : ''
                        }`}
                      />
                    </button>
                  )}
                </div>

                {expanded && (
                  <div className="space-y-0.5">
                    {children.map((child) => {
                      const childActive = activeId === child.id;
                      const indent =
                        child.level >= 4 ? 'pl-9 text-[11.5px]' : 'pl-6.5 text-[12px]';
                      return (
                        <button
                          key={child.id}
                          ref={trackRefs ? (el) => setItemRef(child.id, el) : undefined}
                          type="button"
                          onClick={() => jumpTo(child.id)}
                          onMouseEnter={
                            trackRefs
                              ? (e) => handleBtnEnter(e.currentTarget)
                              : undefined
                          }
                          aria-current={childActive ? 'location' : undefined}
                          className={`relative flex w-full items-start rounded-r-md py-1 pr-1 text-left leading-[1.35] transition-colors ${indent} ${
                            childActive
                              ? 'font-semibold text-zinc-950 dark:text-zinc-50'
                              : 'text-zinc-400 hover:text-zinc-800 dark:text-zinc-500 dark:hover:text-zinc-200'
                          }`}
                        >
                          {!trackRefs && childActive && (
                            <span
                              aria-hidden="true"
                              className="absolute bottom-1 left-[4.5px] top-1 w-[2px] rounded-full bg-zinc-950 dark:bg-zinc-100"
                            />
                          )}
                          <span className="line-clamp-2">{child.text}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          {headings.length === 0 && (
            <p className="py-2 pl-4 pr-2 text-[11.5px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              Add headings to navigate sections as you scroll.
            </p>
          )}
        </div>

        {/* Bottom overflow fade */}
        {trackRefs && fadeEdges.bottom && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6 bg-gradient-to-t to-transparent dark:from-[#111113] ${
              readSurface ? 'from-white' : 'from-[#F6F6F4]'
            }`}
          />
        )}
      </div>
    );
  };

  // Minimal horizontal tick rail (when collapsed on desktop OR on mid-width `lg` viewports)
  const renderTickRail = (showPinToggle: boolean) => (
    <div
      onMouseEnter={openHoverCard}
      onMouseLeave={scheduleCloseHoverCard}
      className="relative inline-flex flex-col items-start py-2 pr-4"
    >
      <div
        role="navigation"
        aria-label="Section scroll indicator"
        className="flex flex-col items-start gap-[9px]"
      >
        {allTickItems.map((t) => {
          const isActive = activeId === t.id;
          const baseWidth =
            t.level <= 2 ? 'w-4' : t.level === 3 ? 'w-2.5' : 'w-1.5';
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => jumpTo(t.id)}
              aria-label={`Jump to ${t.label}`}
              title={t.label}
              className="group flex h-2 items-center py-1 focus-visible:outline-offset-2"
            >
              <span
                className={`block h-[2px] rounded-full transition-all duration-150 ${
                  isActive
                    ? 'w-6 bg-zinc-950 dark:bg-zinc-50'
                    : `${baseWidth} bg-zinc-300 group-hover:w-5 group-hover:bg-zinc-600 dark:bg-zinc-700 dark:group-hover:bg-zinc-300`
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Hover-expanded floating outline card */}
      {railHovered && (
        <div
          onMouseEnter={openHoverCard}
          onMouseLeave={scheduleCloseHoverCard}
          className="recto-pop absolute left-0 top-0 z-40 w-[248px] rounded-xl border border-zinc-200 bg-white/95 p-3 shadow-[0_14px_38px_-12px_rgba(0,0,0,0.16)] backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/95 dark:shadow-[0_18px_42px_-12px_rgba(0,0,0,0.65)]"
        >
          <div className="mb-2 flex items-center justify-between pl-1">
            <span className="text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
              Contents
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10.5px] tabular-nums text-zinc-400 dark:text-zinc-500">
                {Math.round(readProgress * 100)}%
              </span>
              {showPinToggle && (
                <button
                  type="button"
                  onClick={() => {
                    setCollapsed(false);
                    setRailHovered(false);
                  }}
                  title="Pin outline"
                  aria-label="Pin outline"
                  className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                >
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          {renderOutlineList(false)}
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop xl+ (≥1280px): Pinned Grokipedia-style left sticky sidebar (collapsible to tick rail) */}
      <aside
        aria-label="Table of contents"
        className="no-print hidden xl:block"
      >
        <div className="sticky top-[88px] pt-1">
          {collapsed ? (
            renderTickRail(true)
          ) : (
            <nav aria-label="On this page" className="w-[216px]">
              <div className="mb-2.5 flex items-center justify-between pl-[5px] pr-1">
                <div className="flex items-center gap-2 text-[11.5px] font-medium text-zinc-400 dark:text-zinc-500">
                  <span>Contents</span>
                  {headings.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[10.5px] tabular-nums">
                        {Math.round(readProgress * 100)}%
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  title="Collapse to minimal rail"
                  aria-label="Collapse to minimal rail"
                  className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-zinc-200/60 hover:text-zinc-800 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                >
                  <PanelLeftClose className="h-3.5 w-3.5" />
                </button>
              </div>
              {renderOutlineList(true)}
            </nav>
          )}
        </div>
      </aside>

      {/* Mid-size desktop lg (1024px–1279px): Minimal floating left tick rail with hover card */}
      {headings.length > 0 && (
        <div className="no-print fixed left-4 top-[116px] z-20 hidden lg:block xl:hidden">
          {renderTickRail(false)}
        </div>
      )}

      {/* Tablet / Mobile (<1024px): Quiet compact floating contents button + slide-up sheet */}
      {headings.length > 0 && (
        <div className="no-print lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-expanded={mobileOpen}
            aria-label="Toggle document contents"
            className="fixed bottom-5 left-4 z-30 inline-flex h-9 items-center gap-2 rounded-lg border border-zinc-200 bg-white/95 px-3 text-xs font-medium text-zinc-700 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.16)] backdrop-blur-md transition-colors hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900/95 dark:text-zinc-200"
          >
            <List className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
            <span>Contents</span>
            <span className="font-mono text-[10.5px] tabular-nums text-zinc-400">
              {Math.round(readProgress * 100)}%
            </span>
          </button>

          {mobileOpen && (
            <>
              <div
                aria-hidden="true"
                onClick={() => setMobileOpen(false)}
                className="fixed inset-0 z-40 bg-zinc-950/25 backdrop-blur-[1px] dark:bg-black/50"
              />
              <div
                role="dialog"
                aria-label="Document contents"
                className="recto-pop fixed bottom-16 left-4 right-4 z-50 max-w-[340px] rounded-xl border border-zinc-200 bg-white p-3.5 shadow-[0_18px_46px_-12px_rgba(0,0,0,0.22)] dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="mb-2 flex items-center justify-between border-b border-zinc-100 pb-2 dark:border-zinc-800">
                  <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
                    Contents
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    aria-label="Close contents"
                    className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {renderOutlineList(false)}
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
