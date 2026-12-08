import {
  Children,
  type CSSProperties,
  cloneElement,
  isValidElement,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";

import { layerEngine } from "@uberscene/kit/schema";
import { secondsSinceStart, slideOfTrack } from "@uberscene/sdk/resolver";

import { layerClock } from "../../model/time";
import { dataAttrs, type ElementProps, overlayStyle } from "../../overlays/layout";
import { overlaySize } from "../../overlays/size";
import { themeTokens } from "../../overlays/theme-tokens";
import { LayerContext } from "../../react/context";
import { holdCssAnimations } from "../../react/hold-animations";
import { devWarn } from "../../warn";
import type { ElementPropsOf } from "../dom-drawing";

/** Arbitrary React inside the composition, driven by `useLayer()` and `useT()` through LayerContext. */
export function Layer(p: ElementPropsOf<"layer"> & { readonly interior: ReactNode }) {
  const comp = p.state.composition;
  const { size } = overlaySize(p.state, p.placement, p.children, secondsSinceStart(p.placement, p.time));
  const style = overlayStyle(p, size);
  const clock = layerClock(p.placement, p.time, comp.fps, slideOfTrack(p.state, p.placement.track));
  const ref = useRef<HTMLDivElement>(null);
  // Every render, not only when time moves: an interior that mounts new CSS animations must not let them run free.
  useLayoutEffect(() => {
    holdCssAnimations(ref.current, clock.elapsed);
  });
  // And after the interior's own effects, where `element.animate()` is called: held from the render that made it,
  // or from the layer's start when that is the interior mounting.
  const mounting = useRef(true);
  useEffect(() => {
    holdCssAnimations(ref.current, clock.elapsed, mounting.current);
    mounting.current = false;
  });
  return (
    <div ref={ref} {...dataAttrs(p.placement, p.scope)} style={{ ...themeVars(p.state.theme), ...style }}>
      <LayerContext.Provider value={clock}>
        {p.placement.props.engine !== undefined ? (
          <Engine name={p.placement.props.engine} props={p.placement.props}>
            {p.interior}
          </Engine>
        ) : (
          layerContent(p.interior, p.placement.interior?.props)
        )}
      </LayerContext.Provider>
    </div>
  );
}

/** The interior as written, with the Layer's handles (edited props) applied to its one component. */
function layerContent(interior: ReactNode, props: Readonly<Record<string, unknown>> | undefined): ReactNode {
  if (!props) return interior;
  const only = Children.toArray(interior).filter((c) => c !== null && typeof c !== "boolean" && c !== "");
  const child = only.length === 1 ? only[0] : null;
  return isValidElement(child) ? cloneElement(child, props) : interior;
}

const varsByTokens = new WeakMap<object, CSSProperties>();

/** The theme as CSS variables on the Layer, so free code can write `var(--us-accent)` or `var(--us-heading)`. */
function themeVars(theme: ElementProps["state"]["theme"]): CSSProperties {
  const tokens = themeTokens(theme);
  let vars = varsByTokens.get(tokens);
  if (!vars) {
    vars = Object.fromEntries(Object.entries(tokens).map(([k, v]) => [`--us-${k}`, v])) as CSSProperties;
    varsByTokens.set(tokens, vars);
  }
  return vars;
}

/** An engine Layer (`<Three>`, `<Motion>`): drawn by the engine the host installed, with the Layer's resolved props. */
function Engine({
  name,
  props,
  children,
}: {
  readonly name: string;
  readonly props: Readonly<Record<string, unknown>>;
  readonly children: ReactNode;
}) {
  const Draw = layerEngine(name);
  if (!Draw) {
    devWarn(
      `engine:${name}`,
      `no layer engine "${name}" is installed, so <${name === "three" ? "Three" : name === "motion" ? "Motion" : name}> draws nothing; the host installs it (installFreeCodeLibraries from @uberscene/graphics/libraries)`,
    );
    return null;
  }
  return <Draw {...props}>{children}</Draw>;
}
