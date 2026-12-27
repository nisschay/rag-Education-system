import 'katex/dist/katex.min.css';
import ReactMarkdown from 'react-markdown';
import rehypeKatex from 'rehype-katex';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';

const CODE_OR_MATH = /(```[\s\S]*?```|`[^`]*`|\$\$[\s\S]*?\$\$|\$[^$\n]*\$)/;

/** Turns [1] into a link to its source, leaving code and formulas alone. */
function linkCitations(text, sources) {
  const known = new Set(sources.map((source) => source.number));
  return text
    .split(CODE_OR_MATH)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part.replace(/\[(\d+)\](?!\()/g, (match, number) =>
            known.has(Number(number)) ? `[${number}](#source-${number})` : match,
          ),
    )
    .join('');
}

export default function Answer({ content, sources = [], onOpenSource }) {
  return (
    <div className="answer">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          table: ({ children }) => (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">{children}</table>
            </div>
          ),
          a: ({ href, children }) => {
            const number = Number(href?.match(/^#source-(\d+)$/)?.[1]);
            const source = sources.find((item) => item.number === number);
            return source ? (
              <button
                type="button"
                onClick={() => onOpenSource(source)}
                aria-label={`Source ${number}: ${source.file}`}
                title={source.file}
                className="mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded bg-raised px-1 align-[1px] text-xs font-medium text-accent hover:bg-brand hover:text-white"
              >
                {number}
              </button>
            ) : (
              <a href={href} target="_blank" rel="noreferrer">
                {children}
              </a>
            );
          },
        }}
      >
        {linkCitations(content, sources)}
      </ReactMarkdown>
    </div>
  );
}
