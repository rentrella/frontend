import { useEffect, type RefObject } from "react";

export function WormPointer() {
  return <span className="worm-pointer" aria-hidden="true"><i /></span>;
}

/** Turns the mouse pointer into a worm over the area (the whole dialog, inside one), and makes its moles watch. */
export function useWorm(areaRef: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const dialog = areaRef.current?.closest("dialog");
    const area = dialog ?? areaRef.current;
    const worm = area?.querySelector<HTMLElement>(".worm-pointer");
    if (!area || !worm || !active) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const hideWorm = () => { delete area.dataset.wormActive; };
    const reset = () => {
      hideWorm();
      window.cancelAnimationFrame(frame);
      for (const art of area.querySelectorAll<HTMLElement>(".mole-art")) {
        art.style.removeProperty("--look-x");
        art.style.removeProperty("--look-y");
      }
    };
    const follow = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || motion.matches) {
        hideWorm();
        return;
      }
      if (event.target instanceof Node && area.contains(event.target) && (dialog || !document.querySelector("dialog[open]"))) {
        worm.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`;
        area.dataset.wormActive = "true";
      } else hideWorm();
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const poses = area.querySelectorAll<HTMLElement>(".mole-art:has(.mole-character)");
        const positions = Array.from(poses, pose => ({ pose, bounds: pose.getBoundingClientRect() }));
        for (const { pose, bounds } of positions) {
          const x = event.clientX - (bounds.left + bounds.width / 2);
          const y = event.clientY - (bounds.top + bounds.height / 2);
          const distance = Math.max(55, Math.hypot(x, y));
          pose.style.setProperty("--look-x", (x / distance).toFixed(2));
          pose.style.setProperty("--look-y", (y / distance).toFixed(2));
        }
      });
    };
    window.addEventListener("pointermove", follow, { passive: true });
    document.documentElement.addEventListener("pointerleave", reset);
    motion.addEventListener("change", reset);
    return () => {
      reset();
      window.removeEventListener("pointermove", follow);
      document.documentElement.removeEventListener("pointerleave", reset);
      motion.removeEventListener("change", reset);
    };
  }, [areaRef, active]);
}
