// Test-only stand-in for the `server-only` marker package. Next.js resolves the real package with the
// "react-server" condition and fails the build when a client module imports a server module; Vitest
// runs modules directly in Node, where the real package would throw on import. The guarantee the
// marker gives is checked by `next build`, not by these tests.
export {};
