/** Plain JavaScript, so Node can render it on the server without a build. */
export const ssrTree = ({ createElement: h, Fragment }, { Drawer }) =>
  h(
    Fragment,
    null,
    h('p', null, 'Page'),
    h(
      Drawer,
      { defaultOpen: true, ariaLabel: 'Details' },
      h(Drawer.Content, null, h('p', null, 'Inside')),
    ),
  )
