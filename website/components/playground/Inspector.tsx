'use client';

import { Fragment, useEffect, useRef } from 'react';
import { Roll } from '@/components/Roll';
import { usePlayground } from './PlaygroundProvider';

const NOTES: Record<string, string> = {
  blob: 'A blob is "blob\\n" followed by the exact file bytes. Its name is the SHA-256 of that text, so identical content is stored once.',
  tree: 'A tree lists one line per entry: mode, name and hash. 100644 is a file (blob), 040000 a subdirectory (tree).',
  commit: 'A commit points at the root tree, its parent commit, the author, a Unix timestamp and the message. Change anything and the hash changes.',
};

/* Splits a line so every 64-hex hash becomes a link to that object. */
function linkHashes(line: string) {
  return line.split(/\b([0-9a-f]{64})\b/).map((part, i) =>
    i % 2 === 1
      ? <button key={i} type="button" className="hash-link has-roll" data-hash={part}><Roll text={part} /></button>
      : <Fragment key={i}>{part}</Fragment>,
  );
}

export function Inspector() {
  const { repo, inspectHash, setInspectHash } = usePlayground();
  const dlg = useRef<HTMLDialogElement>(null);
  const raw = inspectHash ? repo.objects.get(inspectHash) : undefined;
  const type = inspectHash ? repo.typeOf(inspectHash) ?? '' : '';

  useEffect(() => {
    const d = dlg.current;
    if (!d || !raw) return;
    if (typeof d.showModal === 'function') { if (!d.open) d.showModal(); } else d.setAttribute('open', '');
  }, [raw]);

  const close = () => { const d = dlg.current; if (d?.close) d.close(); else d?.removeAttribute('open'); };

  return (
    <dialog
      className="inspector" id="inspector" aria-labelledby="insp-type" ref={dlg}
      onClose={() => setInspectHash(null)}
      onClick={(e) => { if (e.target === dlg.current) close(); }}
    >
      <div className="insp-head">
        <span id="insp-type" className={raw ? `obj-t-big t-${type}` : 'obj-t-big'}>{raw ? type : 'blob'}</span>
        <code id="insp-path">{inspectHash ? '.chronofs/objects/' + inspectHash : ''}</code>
        <button type="button" className="btn btn-ghost btn-sm has-roll" id="insp-close" onClick={close}><Roll text="Close" /></button>
      </div>
      <div className="insp-body" id="insp-body">
        {raw && raw.replace(/\n$/, '').split('\n').map((l, i) => (
          <div className="ln" key={i}>
            <span className="ln-no">{i + 1}</span>
            {i === 0 ? <span className="hdr">{linkHashes(l)}</span> : linkHashes(l)}
          </div>
        ))}
      </div>
      <p className="insp-note" id="insp-note">{raw ? NOTES[type] : ''}</p>
    </dialog>
  );
}
