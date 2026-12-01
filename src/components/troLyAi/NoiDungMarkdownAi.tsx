import React from 'react';
import { formatReadableLatex } from './troLyAi.helpers';

/**
 * Component hiển thị nội dung định dạng Markdown + LaTeX cơ bản (Code block, Math, Bold, List, Heading, Table)
 */
export const MarkdownContent: React.FC<{ content: string }> = ({ content }) => {
  const renderFormattedText = (text: string) => {
    // Tách code block ```...``` và display math $$...$$ hoặc \[...\]
    const blockRegex = /```([a-zA-Z0-9]*)\n([\s\S]*?)```|\$\$([\s\S]*?)\$\$|\\\[([\s\S]*?)\\\]/g;
    const parts: Array<{ type: 'code' | 'math' | 'text'; lang?: string; value: string }> = [];
    let lastIndex = 0;
    let match;

    while ((match = blockRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: 'text', value: text.substring(lastIndex, match.index) });
      }
      if (match[2] !== undefined) {
        parts.push({ type: 'code', lang: match[1] || 'code', value: match[2].trim() });
      } else {
        const mathRaw = (match[3] ?? match[4] ?? '').trim();
        parts.push({ type: 'math', value: mathRaw });
      }
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
      parts.push({ type: 'text', value: text.substring(lastIndex) });
    }

    return parts.map((part, pIdx) => {
      if (part.type === 'code') {
        return (
          <div key={pIdx} className="my-2 max-w-full rounded-lg overflow-hidden border border-slate-700 bg-slate-900 text-slate-100 text-xs">
            <div className="bg-slate-800 px-3 py-1 font-mono text-[10px] text-slate-400 uppercase tracking-wider flex justify-between">
              <span>{part.lang}</span>
            </div>
            <pre className="p-2.5 sm:p-3 max-w-full overflow-x-auto font-mono whitespace-pre-wrap break-words leading-relaxed">
              <code>{part.value}</code>
            </pre>
          </div>
        );
      }

      if (part.type === 'math') {
        return (
          <div
            key={pIdx}
            className="my-2 max-w-full px-3 py-2 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-center font-serif font-medium text-sm text-slate-900 dark:text-slate-100 overflow-x-auto"
          >
            {formatReadableLatex(part.value)}
          </div>
        );
      }

      // Nhóm các dòng bảng liên tiếp thành <table> chuẩn thay vì từng dòng rời rạc
      const lines = part.value.split('\n');
      const elements: React.ReactNode[] = [];
      let i = 0;
      while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();

        if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
          const tableRows: string[][] = [];
          while (i < lines.length) {
            const t = lines[i].trim();
            if (!(t.startsWith('|') && t.endsWith('|'))) break;
            if (!/^\|[\s:|-]+\|$/.test(t)) {
              tableRows.push(t.split('|').slice(1, -1).map((c) => c.trim()));
            }
            i += 1;
          }
          if (tableRows.length > 0) {
            const [headRow, ...bodyRows] = tableRows;
            elements.push(
              <div key={`tbl-${i}`} className="my-2 max-w-full overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-100/90 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200">
                    <tr>
                      {headRow.map((cell, cIdx) => (
                        <th key={cIdx} className="px-2.5 py-1.5 font-semibold border-b border-slate-200 dark:border-slate-700 whitespace-nowrap">
                          {formatInline(cell)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900/40">
                    {bodyRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-2.5 py-1.5 text-slate-700 dark:text-slate-300 align-top">
                            {formatInline(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
          continue;
        }

        if (!trimmed) {
          elements.push(<div key={`sp-${i}`} className="h-1" />);
        } else if (/^-{3,}$/.test(trimmed)) {
          elements.push(<hr key={`hr-${i}`} className="my-2 border-slate-200/80 dark:border-slate-700/80" />);
        } else if (trimmed.startsWith('#### ')) {
          elements.push(<h5 key={`h5-${i}`} className="font-bold text-xs text-indigo-600 dark:text-indigo-400 mt-2">{formatInline(trimmed.replace('#### ', ''))}</h5>);
        } else if (trimmed.startsWith('### ')) {
          elements.push(<h4 key={`h4-${i}`} className="font-bold text-sm text-indigo-600 dark:text-indigo-400 mt-2">{formatInline(trimmed.replace('### ', ''))}</h4>);
        } else if (trimmed.startsWith('## ')) {
          elements.push(<h3 key={`h3-${i}`} className="font-bold text-base text-indigo-700 dark:text-indigo-300 mt-2.5">{formatInline(trimmed.replace('## ', ''))}</h3>);
        } else if (trimmed.startsWith('# ')) {
          elements.push(<h2 key={`h2-${i}`} className="font-extrabold text-lg text-indigo-800 dark:text-indigo-200 mt-3">{formatInline(trimmed.replace('# ', ''))}</h2>);
        } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ')) {
          const itemText = trimmed.slice(2).trim();
          elements.push(
            <div key={`ul-${i}`} className="pl-2 leading-relaxed">
              <span className="text-indigo-500 font-bold mr-1.5">•</span>
              <span>{formatInline(itemText)}</span>
            </div>
          );
        } else {
          const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
          if (numMatch) {
            elements.push(
              <div key={`ol-${i}`} className="pl-2 leading-relaxed">
                <span className="text-indigo-500 font-semibold mr-1.5">{numMatch[1]}.</span>
                <span>{formatInline(numMatch[2])}</span>
              </div>
            );
          } else {
            elements.push(<p key={`p-${i}`} className="leading-relaxed">{formatInline(line)}</p>);
          }
        }
        i += 1;
      }

      return <div key={pIdx} className="space-y-1.5 min-w-0 max-w-full [overflow-wrap:anywhere] break-words">{elements}</div>;
    });
  };

  // Định dạng inline: **in đậm**, *in nghiêng*, `inline code`, $math$ và \(math\)
  const formatInline = (str: string) => {
    const tokens = str.split(/(\*\*.*?\*\*|\*[^*]+?\*|`.*?`|\$(?!\s)[^$\n]+?(?<!\s)\$|\\\(.*?\\\))/g);
    return tokens.map((token, idx) => {
      if (!token) return null;
      if (token.startsWith('**') && token.endsWith('**')) {
        return <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">{formatInline(token.slice(2, -2))}</strong>;
      }
      if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
        return <em key={idx} className="italic">{formatInline(token.slice(1, -1))}</em>;
      }
      if (token.startsWith('`') && token.endsWith('`')) {
        return <code key={idx} className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-indigo-600 dark:text-indigo-400 font-mono text-xs [overflow-wrap:anywhere] break-all sm:break-normal">{token.slice(1, -1)}</code>;
      }
      if ((token.startsWith('$') && token.endsWith('$')) || (token.startsWith('\\(') && token.endsWith('\\)'))) {
        const inner = token.startsWith('\\(') ? token.slice(2, -2) : token.slice(1, -1);
        return (
          <span
            key={idx}
            className="font-serif font-medium text-indigo-900 dark:text-indigo-200 px-0.5"
          >
            {formatReadableLatex(inner)}
          </span>
        );
      }
      return token;
    });
  };

  return <div className="text-sm">{renderFormattedText(content)}</div>;
};
