import type { Placement } from "@uberscene/sdk/resolver";

/**
 * An item's props as values of no known type, for code that reads items of any kind alike by a name it then checks:
 * the keys, generators and effects under an element, a transition between two clips. Code that knows the kind it
 * reads narrows the placement instead (`placed`, `hasProp`), and reads each prop as its type.
 */
export function looseProps(item: Placement): Readonly<Record<string, unknown>> {
  return item.props;
}
