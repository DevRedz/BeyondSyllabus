import { NextRequest } from "next/server";
import type { FakeSupabase } from "./fake-supabase";

/** What the mocked Supabase modules return. Each test file resets it. */
export const state: { db: FakeSupabase; user: { id: string; email: string } | null } = {
  db: undefined as unknown as FakeSupabase,
  user: null,
};

export const authClient = {
  auth: { getUser: async () => ({ data: { user: state.user }, error: null }) },
};

export const ALICE = { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", email: "alice@example.com" };
export const BOB = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", email: "bob@example.com" };
export const COURSE_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const ORIGIN = "http://localhost:3000";

export function apiRequest(method: string, body?: unknown, origin = ORIGIN) {
  return new NextRequest(`${ORIGIN}/api/test`, {
    method,
    headers: { origin },
    body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
  });
}

export function params<T>(value: T) {
  return { params: Promise.resolve(value) };
}
