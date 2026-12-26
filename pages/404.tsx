import Head from 'next/head';
import { Logo } from '../src/ui/logo';

export const config = { unstable_runtimeJS: false };

// Shown for wrong addresses. Plain HTML: the default page of Next.js needs scripts that are not shipped.
export default function Missing() {
  return (
    <>
      <Head>
        <title>Page not found – LibKit</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      </Head>
      <div id="app">
        <div className="app bare" lang="en">
          <header className="top"><a className="brand" href="/"><Logo /><b>LibKit</b></a></header>
          <main><div className="scroll"><div className="hero">
            <h1>Page not found</h1><p>There is nothing at this address.</p>
            <div className="drop"><a className="btn main" href="/" style={{ textDecoration: 'none' }}>Go to the start page</a></div>
          </div></div></main>
        </div>
      </div>
    </>
  );
}
