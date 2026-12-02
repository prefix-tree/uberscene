import {
  type ActionInput,
  type AssetManifest,
  buildSourceIndex,
  collectModule,
  Executor,
  foldToSource,
} from "@uberscene/sdk";

declare global {
  interface Window {
    /** The demo's executor, its file and the actions it ran, for the end-to-end tests to read. */
    __editor?: {
      executor: Executor;
      source: () => string;
      actions: ActionInput[];
      replay: (actions: readonly ActionInput[]) => string;
    };
  }
}

/**
 * An executor over a demo file, with its text indexed so props written as code are known and locked, put on `window`
 * for the end-to-end tests. Made outside React, so StrictMode's double render cannot make a second one.
 */
export function openDemo(
  file: Parameters<typeof collectModule>[0],
  source: string,
  manifest: AssetManifest = { assets: {} },
) {
  const open = () => new Executor({ tree: collectModule(file, {}, { index: buildSourceIndex(source) }), manifest });
  const executor = open();
  // Every action that went through, in order, so a test can run the same ones through the sdk and compare the files.
  const actions: ActionInput[] = [];
  const execute = executor.execute.bind(executor);
  executor.execute = ((input: ActionInput) => {
    const result = execute(input);
    if (result.ok) actions.push(input);
    return result;
  }) as typeof executor.execute;
  window.__editor = {
    executor,
    source: () => foldToSource(source, executor.log(), executor.state()).text,
    actions,
    // The same actions through a fresh executor and straight to the sdk: what a tool without this editor would save.
    replay: (list) => {
      const fresh = open();
      for (const action of list) if (!fresh.execute(action).ok) throw new Error(`refused: ${action.type}`);
      return foldToSource(source, fresh.log(), fresh.state()).text;
    },
  };
  return executor;
}
