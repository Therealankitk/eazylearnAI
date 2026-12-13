import { memo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';

// Turn "[Page 4]" / "[Slides 2–3]" / "[Section 1, visual description]" citations into chips.
const CITATION = /\[((?:Pages?|Slides?|Sections?|Figure|Document)\b[^\]\n]{0,60})\](?!\()/g;

const prepare = (text = '') => text.replace(CITATION, (_, inner) => `[${inner}](#cite)`);

const components = {
  a: ({ href, children, ...props }) => {
    if (href === '#cite') return <span className="cite-chip">{children}</span>;
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
        {children}
      </a>
    );
  },
  table: ({ children }) => (
    <div className="scrollbar-thin overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
};

function Markdown({ children, className = '' }) {
  return (
    <div className={`prose-el ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]} components={components}>
        {prepare(children)}
      </ReactMarkdown>
    </div>
  );
}

export default memo(Markdown);
