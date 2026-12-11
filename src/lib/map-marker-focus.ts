/** Keep markers outside the visible map out of keyboard navigation. */
export function observeMapMarkerFocus(container: HTMLElement) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!(entry.target instanceof HTMLElement)) continue;
      entry.target.tabIndex = entry.isIntersecting && entry.intersectionRatio >= 0.25 ? 0 : -1;
    }
  }, { root: container, threshold: 0.25 });

  return {
    add(element: HTMLElement) {
      element.tabIndex = -1;
      observer.observe(element);
    },
    disconnect() { observer.disconnect(); },
  };
}
