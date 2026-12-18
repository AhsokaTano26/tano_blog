'use client';

import ReactMarkdown from 'react-markdown';
import { aboutComponents, aboutHtmlPlugins } from '@/components/AboutMarkdown';
import { articleComponents, articleEnhancements, remarkPlugins } from '@/components/ArticleMarkdown';
import { remarkGravatarCards } from '@/lib/about-markdown';

// Keep the portal's article features (math, highlighting, diagrams) off the modern About page.
export default function LegacyAboutMarkdown({ content }: { content: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGravatarCards, ...remarkPlugins]}
      rehypePlugins={[...aboutHtmlPlugins, ...articleEnhancements]}
      components={{ ...articleComponents, ...aboutComponents }}>
      {content}
    </ReactMarkdown>
  );
}
