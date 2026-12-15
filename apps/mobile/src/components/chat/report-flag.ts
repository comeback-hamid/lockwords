import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { api } from '@/auth/boot';

// Does the report flag show on top of the Kai chats? Android only. The server can hide it (REPORT_FLAG, Hamid
// 2026-12-15); it is asked once per app start. No answer = the flag shows, and the next chat asks again.
// This is about the flag alone: press and hold on a message always reports (`ChatBubble`).
let show = false; // nothing until the server has said it, so a hidden flag never blinks
let asked = false;
const listeners = new Set<() => void>();
const set = (value: boolean) => {
  show = value;
  listeners.forEach((l) => l());
};

async function ask() {
  if (asked) return;
  asked = true;
  try {
    set(await api.fetchReportFlag());
  } catch {
    asked = false;
    set(true);
  }
}

export function useReportFlag(): boolean {
  const on = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => show);
  const android = Platform.OS === 'android';
  useEffect(() => {
    if (android) void ask();
  }, [android]);
  return android && on;
}

// Tests only.
export function forgetReportFlag() {
  asked = false;
  set(false);
}
