import type { Root } from 'mdast';
import type { Plugin } from 'unified';
import { parseFragment } from 'parse5';
import { defaultSchema, type Options } from 'rehype-sanitize';

// CommonMark ends a div block at the first blank line. In a pasted hovercard,
// subsequent tab-indented lines (even the closing tags) then become code.
// Rejoin only actual HTML blocks, never fenced/indented examples. The complete
// fragment still goes through rehype-raw and the same sanitizer as other HTML.
export const remarkGravatarCards: Plugin<[], Root> = () => (tree, file) => {
  const source = String(file);
  if (!source.includes('gravatar-hovercard')) return;

  const ends = new Map<number, number>();
  for (const element of parseFragment(source, { sourceCodeLocationInfo: true }).childNodes) {
    if (!('tagName' in element) || element.tagName !== 'div') continue;
    const location = element.sourceCodeLocation;
    if (location?.endTag && element.attrs.some(attr => attr.name === 'class' && attr.value.split(/\s+/).includes('gravatar-hovercard'))) {
      ends.set(location.startOffset, location.endTag.endOffset);
    }
  }

  let skipUntil = 0;
  tree.children = tree.children.filter(node => {
    const start = node.position?.start.offset;
    if (start === undefined) return true;
    if (start < skipUntil) return false;
    const end = ends.get(start);
    if (node.type === 'html' && end && end > (node.position?.end.offset ?? 0)) {
      node.value = source.slice(start, end);
      skipUntil = end;
    }
    return true;
  });
};

// Allow one complete background declaration, never an arbitrary CSS list.
const cover = /^\s*background:\s*url\((["']?)https:\/\/(?:[a-z0-9-]+\.)*gravatar\.com\/[a-z0-9_./?&=%+-]+\1\)\s+\d{1,3}(?:\.\d+)?%\s+\d{1,3}(?:\.\d+)?%\s*\/\s*\d{1,3}(?:\.\d+)?%\s+auto\s+no-repeat\s*;?\s*$/i;
const color = /^\s*background:\s*(?:rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|#[a-f\d]{6})\s*;?\s*$/i;
const fill = ['fill', 'none', 'currentColor', /^#[a-f\d]{3}(?:[a-f\d]{3})?$/i] as const;
const card = (...names: string[]): [string, ...string[]] => [
  'className', ...names.map(name => 'gravatar-hovercard__' + name),
];

export const aboutSanitizeSchema: Options = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames || []), 'mark', 'figure', 'figcaption', 'audio', 'video', 'button', 'svg', 'path'],
  strip: ['script', 'style', 'iframe', 'object', 'embed', 'template', 'noscript', 'foreignObject'],
  protocols: { href: ['http', 'https', 'mailto'], src: ['http', 'https'], poster: ['http', 'https'] },
  attributes: {
    '*': ['title', 'lang', 'dir', 'id'],
    input: defaultSchema.attributes?.input || [],
    section: defaultSchema.attributes?.section || [],
    ol: ['start', ['className', 'contains-task-list']],
    details: ['open'],
    th: ['align', 'colSpan', 'rowSpan'],
    td: ['align', 'colSpan', 'rowSpan'],
    code: [['className', /^language-[\w-]+$/, 'math-inline', 'math-display']],
    div: [
      [...card('inner', 'header-image', 'header', 'body', 'social-links', 'buttons', 'footer',
        'drawer', 'drawer-backdrop', 'drawer-card', 'drawer-header', 'drawer-item-info', 'profile-color'),
        'gravatar-hovercard', 'markdown-alert', /^markdown-alert-(note|tip|important|warning|caution)$/],
      ['style', cover, color], ['dataDrawerName', 'contact'], ['dataTargetDrawer', 'contact'],
    ],
    a: [
      'href', ['rel', 'nofollow', 'noopener', 'noreferrer'], ['dataServiceName', /^[a-z0-9-]{1,40}$/],
      'dataFootnoteBackref', 'dataFootnoteRef', 'ariaDescribedBy', 'ariaLabel',
      [...card('avatar-link', 'personal-info-link', 'social-link', 'profile-url', 'profile-link', 'drawer-item-link'), 'data-footnote-backref'],
    ],
    img: ['src', 'alt', 'width', 'height', card('avatar', 'social-icon', 'drawer-item-icon')],
    audio: ['src', 'controls', 'preload'],
    video: ['src', 'controls', 'preload', 'poster', 'width', 'height'],
    source: ['src', 'type'],
    h2: [[...card('drawer-title'), 'sr-only']],
    h4: [card('name')],
    p: [card('job', 'location', 'description')],
    ul: [[...card('drawer-items'), 'contains-task-list']],
    li: [[...card('drawer-item'), 'task-list-item']],
    span: [card('drawer-item-label', 'drawer-item-text')],
    button: [card('button', 'drawer-close'), ['dataTargetDrawer', 'contact']],
    svg: [['width', '24'], ['height', '24'], ['viewBox', '0 0 24 24'], ['xmlns', 'http://www.w3.org/2000/svg'], [...fill]],
    path: [['d', /^[MLHVCSQTAZ0-9., +\-]+$/i], [...fill]],
  },
  ancestors: { ...defaultSchema.ancestors, path: ['svg'] },
  required: { ...defaultSchema.required, button: { type: 'button' } },
};
