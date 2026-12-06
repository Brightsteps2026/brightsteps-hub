// Tests never talk to the real database: every Supabase call returns empty data.
import { vi } from "vitest";

const empty = { data: [], error: null, count: 0 };
const chain = () => {
  const q = new Proxy(function () {}, {
    get: (_t, prop) => (prop === "then" ? (res) => Promise.resolve(empty).then(res) : () => q),
    apply: () => q
  });
  return q;
};
vi.mock("../src/lib/supabaseClient", () => ({
  supabase: {
    from: () => chain(),
    rpc: () => Promise.resolve({ data: null, error: null }),
    functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
    storage: { from: () => ({ createSignedUrl: () => Promise.resolve({ data: null, error: null }), upload: () => Promise.resolve({ data: null, error: null }) }) },
    auth: { getUser: () => Promise.resolve({ data: { user: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }), getSession: () => Promise.resolve({ data: { session: null } }) },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }),
    removeChannel() {}
  }
}));
vi.mock("../src/LoginGate", () => ({
  useAuth: () => ({ profile: globalThis.__testProfile || { id: "u1", role: "teacher", full_name: "Test Teacher", grades_assigned: ["Grade 3"] } }),
  default: ({ children }) => children
}));
