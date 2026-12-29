import { lazy, useState, type ComponentType } from 'react';

/**
 * Like React.lazy, with a preload() that lets the component draw on its first render. React.lazy
 * always shows the loading state first, even for code that is already downloaded, and a page would
 * then slide in empty.
 */
export function lazyPage<P extends object>(load: () => Promise<ComponentType<P>>) {
  let Loaded: ComponentType<P> | null = null;
  const preload = async () => {
    Loaded = await load();
    return Loaded;
  };
  const Lazy = lazy(async () => ({ default: await preload() }));

  function LazyPage(props: P) {
    // Fixed per mount, because swapping the component later would reset its state
    const [Content] = useState<ComponentType<P>>(() => Loaded ?? (Lazy as unknown as ComponentType<P>));
    return <Content {...props} />;
  }

  return Object.assign(LazyPage, { preload });
}
