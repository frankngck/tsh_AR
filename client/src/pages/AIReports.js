import { useState, useRef } from 'react';
import api from '../api';

const SUGGESTIONS = [
  'Top 5 customers by outstanding balance',
  'Revenue trend last 6 months',
  'Customers near credit limit',
  'Show all overdue invoices by ageing',
];

// ── Markdown → HTML ────────────────────────────────────────────────────────────

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineHtml(str) {
  let s = escHtml(str);
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
  s = s.replace(/`([^`]+)`/g, '<code style="background:#f3f4f6;padding:0.1em 0.35em;border-radius:3px;font-family:monospace;font-size:0.875em">$1</code>');
  return s;
}

function mdToHtml(md) {
  const lines = md.split('\n');
  const out   = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Table: lines that start with |
    if (line.trim().startsWith('|')) {
      const tableLines = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i]);
        i++;
      }
      // Filter separator rows (contain only |, -, :, space)
      const dataLines = tableLines.filter(l => !/^\s*\|[\s\-:|]+\|\s*$/.test(l));
      if (dataLines.length >= 2) {
        const headers = dataLines[0].split('|').map(h => h.trim()).filter(Boolean);
        const rows    = dataLines.slice(1).map(r => r.split('|').map(c => c.trim()).filter(Boolean));
        let tbl = '<div style="overflow-x:auto;margin:1rem 0"><table style="width:100%;border-collapse:collapse;font-size:0.875rem">';
        tbl += '<thead><tr>';
        headers.forEach(h => {
          tbl += `<th style="text-align:left;padding:0.5rem 0.75rem;background:#f9fafb;border:1px solid #e5e7eb;font-weight:600;color:#374151;font-size:0.78rem;text-transform:uppercase;letter-spacing:0.03em;white-space:nowrap">${escHtml(h)}</th>`;
        });
        tbl += '</tr></thead><tbody>';
        rows.forEach((row, ri) => {
          tbl += `<tr style="background:${ri % 2 === 1 ? '#fafafa' : '#fff'}">`;
          row.forEach(cell => {
            tbl += `<td style="padding:0.5rem 0.75rem;border:1px solid #e5e7eb;color:#374151;white-space:nowrap">${inlineHtml(cell)}</td>`;
          });
          tbl += '</tr>';
        });
        tbl += '</tbody></table></div>';
        out.push(tbl);
      }
      continue;
    }

    // Headers
    const h3 = line.match(/^### (.+)/);
    if (h3) { out.push(`<h4 style="margin:1.25rem 0 0.4rem;font-size:0.95rem;font-weight:700;color:#374151">${inlineHtml(h3[1])}</h4>`); i++; continue; }
    const h2 = line.match(/^## (.+)/);
    if (h2) { out.push(`<h3 style="margin:1.25rem 0 0.5rem;font-size:1.05rem;font-weight:700;color:#111827">${inlineHtml(h2[1])}</h3>`); i++; continue; }
    const h1 = line.match(/^# (.+)/);
    if (h1) { out.push(`<h2 style="margin:1.25rem 0 0.5rem;font-size:1.15rem;font-weight:700;color:#111827">${inlineHtml(h1[1])}</h2>`); i++; continue; }

    // Bullet list — collect consecutive items
    if (/^\s*[-*] /.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*] /.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*] /, ''));
        i++;
      }
      out.push(`<ul style="margin:0.75rem 0;padding-left:1.5rem;color:#374151">${items.map(it => `<li style="margin:0.3rem 0;line-height:1.6">${inlineHtml(it)}</li>`).join('')}</ul>`);
      continue;
    }

    // Numbered list
    if (/^\s*\d+\. /.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\. /.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\. /, ''));
        i++;
      }
      out.push(`<ol style="margin:0.75rem 0;padding-left:1.5rem;color:#374151">${items.map(it => `<li style="margin:0.3rem 0;line-height:1.6">${inlineHtml(it)}</li>`).join('')}</ol>`);
      continue;
    }

    // Blank line → spacing
    if (line.trim() === '') { out.push('<div style="height:0.5rem"></div>'); i++; continue; }

    // Paragraph
    out.push(`<p style="margin:0.4rem 0;line-height:1.75;color:#374151">${inlineHtml(line)}</p>`);
    i++;
  }

  return out.join('');
}

// ── Spinner component ──────────────────────────────────────────────────────────

function Spinner({ size = 18, color = '#fff' }) {
  return (
    <span style={{
      display: 'inline-block',
      width:  size,
      height: size,
      border: `2px solid ${color}40`,
      borderTop: `2px solid ${color}`,
      borderRadius: '50%',
      animation: 'ai-spin 0.7s linear infinite',
      verticalAlign: 'middle',
    }} />
  );
}

// ── Main component ─────────────────────────────────────────────────────────────

export default function AIReports() {
  const [question, setQuestion] = useState('');
  const [response, setResponse] = useState(null);
  const [thinking, setThinking] = useState(false);
  const [error,    setError]    = useState('');
  const inputRef = useRef(null);

  const ask = async () => {
    if (!question.trim() || thinking) return;
    setThinking(true);
    setResponse(null);
    setError('');
    try {
      const r = await api.post('/api/ai/query', { question: question.trim() }, { timeout: 120000 });
      setResponse(r.data.data.response);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to get AI response. Check that the server is running and ANTHROPIC_API_KEY is set.');
    } finally {
      setThinking(false);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); }
  };

  const fillSuggestion = (s) => {
    setQuestion(s);
    inputRef.current?.focus();
  };

  return (
    <>
      {/* Keyframe for spinner */}
      <style>{`@keyframes ai-spin { to { transform: rotate(360deg); } }`}</style>

      <div style={{ minHeight: '100vh', backgroundColor: '#f3f4f6' }}>
        <div style={styles.container}>

          {/* Header */}
          <div style={styles.headerArea}>
            <h2 style={styles.title}>✨ AI Report Generator</h2>
            <p style={styles.subtitle}>Ask questions about your AR data in plain English. Claude will query the database and analyze the results.</p>
          </div>

          {/* Input card */}
          <div style={styles.inputCard}>
            <label style={styles.inputLabel}>What would you like to know?</label>
            <div style={styles.inputRow}>
              <textarea
                ref={inputRef}
                style={styles.textarea}
                value={question}
                onChange={e => setQuestion(e.target.value)}
                onKeyDown={handleKey}
                placeholder="e.g. Show me all overdue invoices, or which customers are near their credit limit?"
                rows={3}
                disabled={thinking}
              />
              <button
                style={{ ...styles.askBtn, opacity: thinking || !question.trim() ? 0.65 : 1 }}
                onClick={ask}
                disabled={thinking || !question.trim()}
              >
                {thinking
                  ? <><Spinner size={16} color="#fff" />&nbsp; Thinking…</>
                  : '✨ Ask AI'}
              </button>
            </div>

            {/* Suggestion chips */}
            <div style={styles.chipsRow}>
              <span style={styles.chipsLabel}>Try:</span>
              {SUGGESTIONS.map(s => (
                <button
                  key={s}
                  style={styles.chip}
                  onClick={() => fillSuggestion(s)}
                  disabled={thinking}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Thinking card */}
          {thinking && (
            <div style={styles.thinkingCard}>
              <Spinner size={20} color="#7C3AED" />
              <div style={styles.thinkingText}>
                <span style={{ fontWeight: 600, color: '#7C3AED' }}>Thinking…</span>
                <span style={{ color: '#6b7280', marginLeft: '0.5rem' }}>Claude is querying your AR database</span>
              </div>
            </div>
          )}

          {/* Error */}
          {error && !thinking && (
            <div style={styles.errorCard}>
              <span style={{ fontWeight: 600 }}>Error:</span> {error}
            </div>
          )}

          {/* Response card */}
          {response && !thinking && (
            <div style={styles.responseCard}>
              <div style={styles.responseHeader}>
                <span style={styles.responseIcon}>✨</span>
                <span style={styles.responseLabel}>AI Analysis</span>
                <div style={{ flex: 1 }} />
                <button style={styles.exportBtn} onClick={() => alert('PDF export coming soon')}>
                  📥 Export PDF
                </button>
                <button style={{ ...styles.exportBtn, marginLeft: '0.5rem' }} onClick={() => alert('Excel export coming soon')}>
                  📊 Export Excel
                </button>
              </div>

              {/* Question echo */}
              <div style={styles.questionEcho}>
                <span style={styles.questionLabel}>Q:</span> {question}
              </div>

              {/* Rendered markdown response */}
              <div
                style={styles.responseBody}
                dangerouslySetInnerHTML={{ __html: mdToHtml(response) }}
              />
            </div>
          )}

        </div>
      </div>
    </>
  );
}

const styles = {
  container:      { maxWidth: 900, margin: '0 auto', padding: '2rem 1.5rem' },

  headerArea:     { marginBottom: '1.5rem' },
  title:          { margin: '0 0 0.4rem', fontSize: '1.5rem', fontWeight: 700, color: '#111827' },
  subtitle:       { margin: 0, fontSize: '0.9rem', color: '#6b7280', lineHeight: 1.6 },

  inputCard:      { backgroundColor: '#fff', borderRadius: 10, padding: '1.5rem', boxShadow: '0 1px 4px rgba(0,0,0,0.08)', marginBottom: '1.25rem' },
  inputLabel:     { display: 'block', marginBottom: '0.6rem', fontWeight: 600, color: '#374151', fontSize: '0.9rem' },
  inputRow:       { display: 'flex', gap: '0.75rem', alignItems: 'flex-start' },
  textarea:       { flex: 1, padding: '0.75rem 1rem', border: '1.5px solid #d1d5db', borderRadius: 8, fontSize: '0.9rem', resize: 'vertical', fontFamily: 'inherit', lineHeight: 1.6, outline: 'none', boxSizing: 'border-box', transition: 'border-color 0.15s' },
  askBtn:         { padding: '0.65rem 1.4rem', backgroundColor: '#7C3AED', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: 130, justifyContent: 'center', transition: 'opacity 0.15s' },

  chipsRow:       { display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '1rem', alignItems: 'center' },
  chipsLabel:     { fontSize: '0.8rem', color: '#9ca3af', fontWeight: 500, marginRight: '0.25rem' },
  chip:           { padding: '0.3rem 0.75rem', backgroundColor: '#f5f3ff', color: '#7C3AED', border: '1px solid #ddd6fe', borderRadius: 20, cursor: 'pointer', fontSize: '0.8rem', fontWeight: 500, transition: 'background 0.15s' },

  thinkingCard:   { display: 'flex', alignItems: 'center', gap: '0.85rem', backgroundColor: '#faf5ff', border: '1px solid #e9d5ff', borderRadius: 10, padding: '1.25rem 1.5rem', marginBottom: '1.25rem' },
  thinkingText:   { fontSize: '0.9rem' },

  errorCard:      { backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, padding: '1rem 1.25rem', color: '#dc2626', fontSize: '0.9rem', marginBottom: '1.25rem' },

  responseCard:   { backgroundColor: '#fff', borderRadius: 10, boxShadow: '0 1px 6px rgba(0,0,0,0.1)', borderLeft: '4px solid #7C3AED', overflow: 'hidden' },
  responseHeader: { display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '1rem 1.25rem', borderBottom: '1px solid #f3f4f6', backgroundColor: '#faf5ff' },
  responseIcon:   { fontSize: '1.1rem' },
  responseLabel:  { fontWeight: 700, color: '#7C3AED', fontSize: '0.95rem' },
  exportBtn:      { padding: '0.35rem 0.85rem', backgroundColor: '#fff', border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer', fontSize: '0.8rem', color: '#374151', fontWeight: 500 },

  questionEcho:   { padding: '0.65rem 1.25rem', backgroundColor: '#f9fafb', borderBottom: '1px solid #f3f4f6', fontSize: '0.875rem', color: '#6b7280', fontStyle: 'italic' },
  questionLabel:  { fontWeight: 700, color: '#9ca3af', fontStyle: 'normal' },

  responseBody:   { padding: '1.25rem 1.5rem', fontSize: '0.9rem', lineHeight: 1.7, color: '#374151' },
};
