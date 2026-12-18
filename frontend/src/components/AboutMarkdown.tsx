'use client';

import { createContext, useContext, useId, useRef, useState, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import type { PluggableList } from 'unified';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import rehypeSlug from 'rehype-slug';
import { ExternalLink } from 'lucide-react';
import { aboutSanitizeSchema, remarkGravatarCards } from '@/lib/about-markdown';
import { ImageWithFallback } from './ImageWithFallback';
import { MarkdownAlert } from './MarkdownAlert';
import styles from './AboutMarkdown.module.css';

const ContactDrawer = createContext<{
  id: string;
  open: boolean;
  show: (button: HTMLButtonElement) => void;
  close: () => void;
  dismiss: () => void;
} | null>(null);

function GravatarCard({ children }: { children: ReactNode }) {
  const id = useId();
  const card = useRef<HTMLDivElement>(null);
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);

  function close() {
    setTrigger(null);
    trigger?.focus();
  }

  return (
    <ContactDrawer.Provider value={{
      id, open: !!trigger, close, dismiss: () => setTrigger(null),
      show(button) {
        card.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        setTrigger(button);
      },
    }}>
      <div ref={card} className={`gravatar-hovercard not-prose ${styles.card}`}
        onKeyDown={event => {
          if (trigger && event.key === 'Escape') { event.preventDefault(); close(); }
        }}>
        {children}
      </div>
    </ContactDrawer.Provider>
  );
}

const AboutDiv: Components['div'] = ({ node, className, children, style, ...props }) => {
  const drawer = useContext(ContactDrawer);
  if (className === 'gravatar-hovercard') return <GravatarCard>{children}</GravatarCard>;
  if (drawer && className === 'gravatar-hovercard__drawer' && node?.properties.dataDrawerName === 'contact') {
    return (
      <div {...props} id={drawer.id} className={className} hidden={!drawer.open}
        role="region" aria-label="联系方式"
        onBlur={event => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) drawer.dismiss();
        }}>
        {children}
      </div>
    );
  }
  if (drawer && className === 'gravatar-hovercard__drawer-backdrop') {
    return <div className={className} aria-hidden="true" onClick={drawer.close} />;
  }
  const background = drawer && (className === 'gravatar-hovercard__header-image' || className === 'gravatar-hovercard__profile-color');
  return <MarkdownAlert {...props} className={className} style={background ? style : undefined}>{children}</MarkdownAlert>;
};

const AboutButton: Components['button'] = ({ node, className, children, ...props }) => {
  const drawer = useContext(ContactDrawer);
  if (!drawer || node?.properties.dataTargetDrawer !== 'contact') return null;
  if (className === 'gravatar-hovercard__button') {
    return <button {...props} type="button" className={className} aria-controls={drawer.id}
      aria-expanded={drawer.open} onClick={event => drawer.show(event.currentTarget)}>{children}</button>;
  }
  if (className === 'gravatar-hovercard__drawer-close') {
    return <button {...props} type="button" className={className} aria-label="关闭联系方式"
      ref={button => { if (drawer.open) button?.focus(); }} onClick={drawer.close}>{children}</button>;
  }
  return null;
};

export const aboutComponents: Components = {
  div: AboutDiv,
  button: AboutButton,
  a: ({ node, className, href, rel, children, ...props }) => {
    const newTab = href && !href.startsWith('#');
    const decorate = newTab && !className;
    // rehype-sanitize prefixes IDs, including GFM footnotes, but leaves fragment URLs unchanged.
    const footnote = node?.properties.dataFootnoteRef != null || node?.properties.dataFootnoteBackref != null;
    const url = footnote && href?.startsWith('#') ? '#' + aboutSanitizeSchema.clobberPrefix + href.slice(1) : href;
    return (
      <a {...props} href={url} target={newTab ? '_blank' : undefined}
        rel={rel?.split(' ').includes('nofollow') ? 'noopener noreferrer nofollow' : 'noopener noreferrer'}
        className={decorate ? 'inline-flex items-center gap-1' : className}
        style={decorate ? { color: 'var(--primary)' } : undefined}>
        {children}{decorate && <ExternalLink className="w-3 h-3" aria-hidden="true" />}
      </a>
    );
  },
  img: ({ src, alt, className, width, height, title }) => (
    <ImageWithFallback src={src} alt={alt || ''} className={className} width={width} height={height} title={title} loading="lazy" />
  ),
};

export const aboutHtmlPlugins: PluggableList = [rehypeRaw, [rehypeSanitize, aboutSanitizeSchema]];

export default function AboutMarkdown({ content }: { content: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm, remarkGravatarCards]} rehypePlugins={[...aboutHtmlPlugins, rehypeSlug]}
      components={aboutComponents}>
      {content}
    </ReactMarkdown>
  );
}
