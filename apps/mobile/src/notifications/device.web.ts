// The web app has no notifications (docs/product.md 7.4): the same calls as `device.ts`, doing nothing.
export const supported = false;
export type Permission = 'granted' | 'ask' | 'denied';
export type Reminder = { title: string; body: string; at: Date; cardId: string };

export const permission = async (): Promise<Permission> => 'denied';
export const askPermission = async (): Promise<Permission> => 'denied';
export const cancelAll = async (): Promise<void> => {};
export const replaceAll = async (_list: Reminder[]): Promise<void> => {};
export const quietInApp = (): void => {};
export const onOpened = (_open: (cardId: string) => void): (() => void) => () => {};
