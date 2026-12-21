import { useEffect, useState } from "react";
import { isAppLink, parseRoute, type Route } from "./route";

const current = () => parseRoute(window.location.pathname);

/** Go to a page of the app without reloading. */
export function navigate(to: string) {
  if (to === window.location.pathname + window.location.search) return;
  history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo({ top: 0 });
}

/** The current page; plain <a href="/…"> links move between pages without a reload. */
export function useRoute(): Route {
  const [route, setRoute] = useState(current);
  useEffect(() => {
    const onPop = () => setRoute(current());
    const onClick = (ev: MouseEvent) => {
      if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      const a = (ev.target as Element | null)?.closest?.("a");
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const h = a.getAttribute("href");
      if (!isAppLink(h)) return;
      ev.preventDefault();
      navigate(h);
    };
    window.addEventListener("popstate", onPop);
    document.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("click", onClick);
    };
  }, []);
  return route;
}
