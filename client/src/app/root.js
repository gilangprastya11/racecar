/** The address of the folder the game lives in, so it also works under a path such as /racing/. */
export const ROOT = new URL(location.pathname.includes('/dev/') ? '../' : './', location.href).href;
