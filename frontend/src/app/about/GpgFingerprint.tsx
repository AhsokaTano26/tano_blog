'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, KeyRound } from 'lucide-react';
import styles from './page.module.css';

export default function GpgFingerprint({ fingerprint }: { fingerprint: string }) {
  const id = useId();
  const digits = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(true);
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');
  const chunks = fingerprint.match(fingerprint.length === 40 ? /.{20}/g : /.{16}/g);

  useEffect(() => {
    if (status === 'idle') return;
    const timer = window.setTimeout(() => setStatus('idle'), status === 'copied' ? 2000 : 5000);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copyFingerprint() {
    try {
      await navigator.clipboard.writeText(fingerprint);
      if (digits.current && !digits.current.hidden) setStatus('copied');
    } catch {
      if (!digits.current || digits.current.hidden) return;
      window.getSelection()?.selectAllChildren(digits.current);
      setStatus('manual');
    }
  }

  return (
    <section className={styles.fingerprint} aria-label="GPG 公钥指纹">
      <div className={styles.fingerprintHeader}>
        <button type="button" className={styles.toggle} aria-expanded={expanded} aria-controls={id}
          onClick={() => { setExpanded(!expanded); setStatus('idle'); }}>
          <KeyRound size={16} aria-hidden="true" />GPG 公钥指纹
          <ChevronDown size={14} aria-hidden="true" />
        </button>
        {expanded && (
          <button type="button" className={styles.copy} onClick={copyFingerprint}>
            {status === 'copied' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
            <span aria-live="polite">{status === 'copied' ? '已复制' : '复制指纹'}</span>
          </button>
        )}
      </div>
      <div ref={digits} id={id} className={styles.digits} hidden={!expanded} dir="ltr"
        onCopy={event => {
          if (window.getSelection()?.toString().replace(/\s/g, '') === fingerprint) {
            event.clipboardData.setData('text/plain', fingerprint);
            event.preventDefault();
          }
        }}>
        {chunks?.map((chunk, index) => (
          <span key={index}>{index > 0 && ' '}{chunk.match(/.{4}/g)?.join(' ')}</span>
        ))}
      </div>
      <p role="status" className={styles.copyHint}>{status === 'manual' && '自动复制失败，请手动复制指纹'}</p>
    </section>
  );
}
