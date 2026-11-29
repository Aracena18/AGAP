import '@fontsource-variable/google-sans';
import './styles/coop.css';

const defaultPortalOrigin = 'https://www.agap.software';
const portalOrigin = (import.meta.env.VITE_PORTAL_ORIGIN || defaultPortalOrigin).replace(/\/+$/, '');

// Resolve AGAP Member/Staff portal entry links without adding session or API dependencies.
for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-portal-path]')) {
  const path = link.dataset.portalPath;
  if (path) link.href = `${portalOrigin}${path}`;
}

function initResponsiveNav(): void {
  const header = document.querySelector<HTMLElement>('.site-header');
  const inner = header?.querySelector<HTMLElement>('.header-inner');
  const button = header?.querySelector<HTMLButtonElement>('.menu-button');
  const menu = header?.querySelector<HTMLElement>('#site-menu');
  if (!header || !inner || !button || !menu) return;

  const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover');
  let lastCollapsedWidth = 0;

  const setExpanded = (open: boolean) => {
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  const closeFallbackMenu = () => {
    if (supportsPopover) return;
    menu.removeAttribute('data-fallback-open');
    setExpanded(false);
  };

  const measureAndApply = (force = false) => {
    const currentWidth = header.getBoundingClientRect().width;
    const isCurrentlyWide = header.classList.contains('is-wide');
    if (!force && !isCurrentlyWide && currentWidth <= lastCollapsedWidth) return;

    const wasOpen = supportsPopover
      ? menu.matches(':popover-open')
      : menu.hasAttribute('data-fallback-open');

    header.classList.add('is-measuring', 'is-wide');
    menu.removeAttribute('popover');
    menu.removeAttribute('data-fallback-open');

    const fitsInline = inner.scrollWidth <= inner.clientWidth + 1;

    if (fitsInline) {
      header.classList.add('is-wide');
      menu.removeAttribute('popover');
      setExpanded(false);
      lastCollapsedWidth = 0;
    } else {
      header.classList.remove('is-wide');
      menu.setAttribute('popover', 'auto');
      lastCollapsedWidth = currentWidth;
      if (wasOpen) {
        if (supportsPopover) {
          try {
            menu.showPopover();
          } catch {
            // Ignore if already open or detached.
          }
        } else {
          menu.setAttribute('data-fallback-open', 'true');
          setExpanded(true);
        }
      } else {
        setExpanded(false);
      }
    }

    requestAnimationFrame(() => {
      header.classList.remove('is-measuring');
    });
  };

  if (supportsPopover) {
    menu.addEventListener('toggle', (event) => {
      const toggleEvent = event as ToggleEvent;
      setExpanded(toggleEvent.newState === 'open');
    });
  } else {
    button.addEventListener('click', () => {
      const next = !menu.hasAttribute('data-fallback-open');
      if (next) menu.setAttribute('data-fallback-open', 'true');
      else menu.removeAttribute('data-fallback-open');
      setExpanded(next);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && menu.hasAttribute('data-fallback-open')) {
        closeFallbackMenu();
        button.focus();
      }
    });
    document.addEventListener('click', (event) => {
      const target = event.target as Node | null;
      if (target && !header.contains(target)) closeFallbackMenu();
    });
  }

  for (const link of menu.querySelectorAll<HTMLAnchorElement>('a')) {
    link.addEventListener('click', () => {
      if (header.classList.contains('is-wide')) return;
      if (supportsPopover && menu.matches(':popover-open')) {
        menu.hidePopover();
      } else {
        closeFallbackMenu();
      }
    });
  }

  measureAndApply(true);

  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => measureAndApply());
    observer.observe(header);
    observer.observe(menu);
  }
  document.fonts?.ready.then(() => measureAndApply(true)).catch(() => {});
}

initResponsiveNav();
