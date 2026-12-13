import { deriveTranscript } from '../../../../../packages/core/src/derive/jsonl-transcript.ts';
const enc = new TextEncoder();
const j = (o) => JSON.stringify(o);
const show = (name, text) => {
  const b = enc.encode(text);
  const t = deriveTranscript(b, '/r/s.jsonl');
  const dump = (n, d = 0) => {
    const pad = ' '.repeat(d);
    if (n.type === 'derivedText') return pad + 'text:' + JSON.stringify(new TextDecoder().decode(b.subarray(n.src.start, n.src.end)).slice(0, 40)) + ' ' + (n.role ?? '');
    const kids = (n.children ?? []).map((c) => dump(c, d + 1));
    return pad + n.type + (n.name ? ' ' + n.name : '') + (n.role ? ' ' + n.role : '') + (n.answered !== undefined ? ' answered=' + n.answered : '') + (n.failed ? ' FAILED' : '') + (kids.length ? '\n' + kids.join('\n') : '');
  };
  console.log('==', name); console.log(t.children.map((c) => dump(c)).join('\n')); console.log('dropped', JSON.stringify(t.dropped.map((d) => [d.record, d.known])));
};
const u = (c) => j({ type: 'user', message: { role: 'user', content: c } });
const a = (c) => j({ type: 'assistant', message: { role: 'assistant', content: c } });
show('two nameless calls, two results', [u('hi'), a([{ type: 'tool_use', name: 'A', input: {} }, { type: 'tool_use', name: 'B', input: {} }]), j({ type: 'tool_result', content: 'ra' }), j({ type: 'tool_result', content: 'rb' })].join('\n') + '\n');
show('CRLF', [u('hi'), a('yo')].join('\r\n') + '\r\n');
show('role tool by id then nameless', [j({ role: 'user', content: 'q' }), j({ role: 'assistant', content: [{ type: 'tool_use', id: 'x1', name: 'A', input: {} }, { type: 'tool_use', name: 'B', input: {} }] }), j({ role: 'tool', tool_call_id: 'x1', content: 'r1' }), j({ role: 'tool', content: 'r2' })].join('\n') + '\n');
show('result in prompt, is_error', [u('q'), a([{ type: 'tool_use', id: 't1', name: 'Bash', input: {} }]), u([{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: [{ type: 'text', text: 'boom' }] }])].join('\n') + '\n');
show('openai tool_calls', [j({ role: 'user', content: 'q' }), j({ role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'f', arguments: '{}' } }] }), j({ role: 'tool', tool_call_id: 'c1', content: 'out' }), j({ role: 'assistant', content: 'done' })].join('\n') + '\n');
show('system and user mixed', [j({ role: 'system', content: 's' }), j({ role: 'user', content: [{ type: 'text', text: 'hello' }] })].join('\n') + '\n');
