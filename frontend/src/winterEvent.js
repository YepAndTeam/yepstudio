const search=globalThis.location?.search||'';
export const WINTER_PREVIEW=import.meta.env?.DEV===true&&globalThis.location?.pathname==='/studio-live-preview.html'&&new URLSearchParams(search).get('winter')==='1';
export const WINTER_EVENT=WINTER_PREVIEW||globalThis.window?.__YAB_CONFIG__?.winter_event===true;

export const WINTER_SERVER_PREVIEW=WINTER_PREVIEW&&new URLSearchParams(search).get('server')==='1';
export const WINTER_API=WINTER_SERVER_PREVIEW||(!WINTER_PREVIEW&&WINTER_EVENT);
export const WINTER_TEST_USER=new URLSearchParams(search).get('account')==='2'?'910002':'910001';
