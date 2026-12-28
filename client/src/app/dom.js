/** h('div.a.b', { onclick, class, ... }, ...children) makes an element. */
export function h(tag, props, ...kids) {
  const [t, ...cls] = tag.split('.'),
    e = document.createElement(t || 'div');
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html')
      e.innerHTML = v; // only ever our own drawings, never what people typed
    else if (k === 'class') e.className += ` ${v}`;
    else if (k in e && k !== 'list' && k !== 'style') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
export const $ = (q, from = document) => from.querySelector(q);
