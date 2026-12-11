import assert from 'node:assert/strict';
import test from 'node:test';
import { observeMapMarkerFocus } from '../src/lib/map-marker-focus';

test('map markers enter keyboard navigation only while visibly within the map', t => {
  class Element {
    tabIndex = 0;
  }
  let update: IntersectionObserverCallback;
  let observed: Element | undefined;
  let disconnected = false;
  const container = new Element();

  const oldElement = globalThis.HTMLElement;
  const oldObserver = globalThis.IntersectionObserver;
  t.after(() => {
    globalThis.HTMLElement = oldElement;
    globalThis.IntersectionObserver = oldObserver;
  });
  globalThis.HTMLElement = Element as unknown as typeof HTMLElement;
  globalThis.IntersectionObserver = class {
    constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit) {
      assert.equal(options.root, container);
      assert.equal(options.threshold, 0.25);
      update = callback;
    }
    observe(element: Element) { observed = element; }
    disconnect() { disconnected = true; }
  } as unknown as typeof IntersectionObserver;

  const marker = new Element();
  const focus = observeMapMarkerFocus(container as unknown as HTMLElement);
  focus.add(marker as unknown as HTMLElement);
  assert.equal(marker, observed);
  assert.equal(marker.tabIndex, -1);

  const updateMarker = (intersectionRatio: number) =>
    update([{ target: marker, intersectionRatio, isIntersecting: intersectionRatio > 0 }] as unknown as IntersectionObserverEntry[], {} as IntersectionObserver);

  updateMarker(0.1);
  assert.equal(marker.tabIndex, -1);
  updateMarker(0.5);
  assert.equal(marker.tabIndex, 0);
  updateMarker(0);
  assert.equal(marker.tabIndex, -1);

  focus.disconnect();
  assert.ok(disconnected);
});
