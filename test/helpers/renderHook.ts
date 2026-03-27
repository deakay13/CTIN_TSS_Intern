import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

export const flushPromises = async (): Promise<void> => {
  await new Promise<void>((resolve) => setImmediate(resolve));
};

export interface IRenderedHook<TProps, TResult> {
  getResult: () => TResult;
  rerender: (nextProps: TProps) => Promise<void>;
  unmount: () => void;
}

export async function renderHook<TProps, TResult>(
  useHook: (props: TProps) => TResult,
  initialProps: TProps,
): Promise<IRenderedHook<TProps, TResult>> {
  let latestResult!: TResult;
  let renderer!: ReactTestRenderer;

  const TestComponent = (props: TProps): null => {
    latestResult = useHook(props);
    return null;
  };

  await act(async () => {
    renderer = create(React.createElement(TestComponent, initialProps));
    await flushPromises();
  });

  return {
    getResult: () => latestResult,
    rerender: async (nextProps: TProps) => {
      await act(async () => {
        renderer.update(React.createElement(TestComponent, nextProps));
        await flushPromises();
      });
    },
    unmount: () => {
      renderer.unmount();
    },
  };
}
