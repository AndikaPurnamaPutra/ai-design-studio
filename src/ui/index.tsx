import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { bridgeState, type BridgeAction, type BridgeState } from '../bridge';
import type { PluginStatus } from '../messages';
import { requestHero } from './generate';

const CODE = /^[0-9a-f]{32}$/;
const MAX_LOG = 4;

// Copy follows the Figma / system language: Indonesian when available, English otherwise.
const lang = (navigator.languages?.[0] ?? navigator.language ?? 'en').toLowerCase().startsWith('id') ? 'id' : 'en';
const T = {
  id: {
    connected: 'Tersambung', connecting: 'Menyambung', offline: 'Belum tersambung',
    pairTitle: 'Hai! Sambungkan AI-mu dulu',
    pairLede: 'Cukup sekali. Setelah itu plugin tersambung sendiri selama 12 jam.',
    intro: 'Plugin ini menghubungkan AI-mu (Claude atau Codex) dengan Figma. Kamu tetap mengetik di Claude/Codex, dan hasilnya muncul di canvas.',
    where1: 'Di Claude/Codex', where2: 'Di sini',
    step1: 'Kirim kalimat ini ke AI-mu', step1Hint: 'Klik untuk menyalin, lalu tempel di chat Claude atau Codex:',
    askCode: 'Minta kode pairing Figma',
    step2: 'Tempel kode yang diberikan AI', placeholder: 'Tempel kode di sini…',
    almost: (n: number) => `Kurang ${n} karakter lagi`, looksGood: 'Kodenya pas!', notCode: 'Sepertinya ini bukan kode dari AI. Coba salin ulang.',
    connect: 'Sambungkan',
    why: 'Kenapa perlu kode?',
    whyBody: 'Supaya hanya AI milikmu yang bisa mengubah file ini, dan hanya di halaman yang sedang terbuka. Kode berlaku 5 menit.',
    backTitle: 'Sebentar, menyambung lagi…',
    backLede: 'AI-mu baru saja dimulai ulang. Tidak perlu kode baru, tunggu beberapa detik saja.',
    cancel: 'Batalkan',
    readyTitle: 'Tersambung! Sekarang kembali ke Claude/Codex',
    readyLede: (page: string) => <>Tulis permintaan desainmu di sana. Hasilnya akan muncul di halaman <b>{page}</b>. Biarkan plugin ini tetap terbuka.</>,
    workingLede: (s: number) => `AI-mu sedang bekerja (${s} detik). Hasilnya muncul di canvas sebentar lagi. Jangan pindah halaman.`,
    doneTitle: 'Selesai! Cek canvas-mu',
    doneLede: 'Desainnya sudah ada di canvas. Minta revisi atau section berikutnya di Claude/Codex.',
    tryTitle: 'Contoh permintaan',
    adoptTitle: 'Edit frame yang sudah ada',
    adoptHint: 'Pilih frame atau halaman di kanvas, lalu klik. AI boleh mengedit frame itu dan section di dalamnya.',
    adoptButton: 'Serahkan pilihan ke AI',
    tryHint: 'Klik untuk menyalin, lalu tempel di chat Claude/Codex',
    copied: 'Disalin! Tempel di chat Claude/Codex.',
    flow: ['Tulis di Claude/Codex', 'AI bekerja', 'Hasil di canvas'],
    now: 'Sekarang', yourTurn: 'Giliranmu', doneShort: 'Selesai!',
    idleState: 'Menunggu permintaanmu', idleHint: 'Ketik permintaan desain di Claude/Codex.',
    busyState: 'AI sedang bekerja', doneState: 'Selesai, cek canvas', doneHint: 'Desain baru sudah terpilih di canvas.',
    seconds: (n: number) => `${n} dtk`,
    help: 'Cara kerja', close: 'Tutup',
    faq: [
      ['Di mana saya mengetik permintaan desain?', 'Di chat Claude Code atau Codex, seperti biasa. Plugin ini tidak punya kolom ketik. Ia hanya jembatan agar AI bisa menggambar di Figma.'],
      ['Apa yang harus saya lakukan dengan plugin ini?', 'Sambungkan sekali dengan kode, lalu biarkan terbuka. Plugin menampilkan apa yang sedang dikerjakan AI.'],
      ['Di mana hasilnya muncul?', 'Langsung di canvas, di halaman yang terbuka saat kamu menyambungkan. Desain baru otomatis terpilih.'],
      ['Boleh menutup plugin?', 'Boleh. Saat dibuka lagi di halaman yang sama, plugin tersambung sendiri selama 12 jam.'],
      ['Kenapa perlu kode?', 'Supaya hanya AI milikmu yang bisa mengubah file ini, dan hanya di halaman ini. Kode berlaku 5 menit.'],
    ] as [string, string][],
    recent: 'Barusan',
    disconnect: 'Putuskan sambungan', disconnectConfirm: 'Yakin? Nanti perlu kode baru.', yes: 'Ya, putuskan', no: 'Tidak',
    justNow: 'baru saja', minutes: (n: number) => `${n} mnt lalu`,
    failed: 'gagal',
    running: { create_design: 'Sedang membuat desain…', inspect_design: 'Sedang membaca canvas…', edit_design: 'Sedang merevisi layer…', get_blueprint: 'Sedang membaca blueprint…', export_design_preview: 'Sedang mengambil pratinjau…', get_available_fonts: 'Sedang mengecek font…' } as Record<string, string>,
    done: { create_design: 'Membuat desain', inspect_design: 'Membaca canvas', edit_design: 'Merevisi layer', get_blueprint: 'Membaca blueprint', export_design_preview: 'Mengambil pratinjau', get_available_fonts: 'Mengecek font' } as Record<string, string>,
    suggestions: ['Buatkan landing page untuk studio arsitektur', 'Tambahkan section testimoni di bawahnya', 'Ganti warna tombol utama jadi hitam', 'Pakai Figma variables untuk warnanya'],
    errors: {
      expired: 'Kodenya salah atau sudah kedaluwarsa. Minta kode baru ke AI-mu, ya.',
      busy: 'File ini sedang tersambung ke AI lain. Putuskan dulu sambungan itu.',
      unreachable: 'AI-mu belum berjalan. Buka Claude atau Codex dulu, lalu minta kode lagi.',
      page: 'Kamu pindah halaman. Buka halaman yang tadi, lalu sambungkan lagi.',
      resume: 'Sambungan lama sudah berakhir. Minta kode baru ke AI-mu, ya.',
    },
    noId: 'Plugin ini belum punya ID Figma, jadi sambungan dan daftar frame hilang setiap plugin ditutup. Perbaiki sekali: lihat Tutorial, bagian "Pasang ID plugin".',
    dev: 'Untuk pengembang', devBody: 'Demo FORMA lewat backend lokal (port 3847).', devRun: 'Jalankan demo FORMA',
  },
  en: {
    connected: 'Connected', connecting: 'Connecting', offline: 'Not connected',
    pairTitle: 'Hi! Connect your AI first',
    pairLede: 'Just once. After that the plugin reconnects by itself for 12 hours.',
    intro: 'This plugin connects your AI (Claude or Codex) to Figma. You keep typing in Claude/Codex; results appear on the canvas.',
    where1: 'In Claude/Codex', where2: 'Here',
    step1: 'Send this sentence to your AI', step1Hint: 'Click to copy, then paste it in the Claude or Codex chat:',
    askCode: 'Give me a Figma pairing code',
    step2: 'Paste the code your AI gives you', placeholder: 'Paste the code here…',
    almost: (n: number) => `${n} more characters`, looksGood: 'That looks right!', notCode: "This doesn't look like a code from your AI. Try copying it again.",
    connect: 'Connect',
    why: 'Why a code?',
    whyBody: 'So only your own AI can change this file, and only on the page that is open. Codes last 5 minutes.',
    backTitle: 'One moment, reconnecting…',
    backLede: 'Your AI just restarted. No new code needed, this takes a few seconds.',
    cancel: 'Cancel',
    readyTitle: 'Connected! Now go back to Claude/Codex',
    readyLede: (page: string) => <>Write your design request there. Results appear on <b>{page}</b>. Keep this plugin open.</>,
    workingLede: (s: number) => `Your AI is working (${s}s). The result appears on the canvas shortly. Stay on this page.`,
    doneTitle: 'Done! Check your canvas',
    doneLede: 'The design is on the canvas. Ask for changes or the next section in Claude/Codex.',
    tryTitle: 'Example requests',
    adoptTitle: 'Edit existing frames',
    adoptHint: 'Select a frame or page on the canvas, then click. The AI may then edit it and the sections inside.',
    adoptButton: 'Hand selection to the AI',
    tryHint: 'Click to copy, then paste in the Claude/Codex chat',
    copied: 'Copied! Paste it in the Claude/Codex chat.',
    flow: ['Type in Claude/Codex', 'AI works', 'Result on canvas'],
    now: 'Now', yourTurn: 'Your turn', doneShort: 'Done!',
    idleState: 'Waiting for your request', idleHint: 'Type a design request in Claude/Codex.',
    busyState: 'AI is working', doneState: 'Done, check the canvas', doneHint: 'The new design is selected on the canvas.',
    seconds: (n: number) => `${n}s`,
    help: 'How it works', close: 'Close',
    faq: [
      ['Where do I type my design request?', 'In the Claude Code or Codex chat, as usual. This plugin has no text box; it is the bridge that lets your AI draw in Figma.'],
      ['What do I do with this plugin?', 'Connect once with a code, then keep it open. It shows what your AI is doing.'],
      ['Where do results appear?', 'On the canvas, on the page that was open when you connected. New designs are selected automatically.'],
      ['Can I close the plugin?', 'Yes. Reopen it on the same page and it reconnects by itself for 12 hours.'],
      ['Why a code?', 'So only your own AI can change this file, and only on this page. Codes last 5 minutes.'],
    ] as [string, string][],
    recent: 'Just now',
    disconnect: 'Disconnect', disconnectConfirm: "Sure? You'll need a new code.", yes: 'Yes, disconnect', no: 'No',
    justNow: 'just now', minutes: (n: number) => `${n} min ago`,
    failed: 'failed',
    running: { create_design: 'Creating your design…', inspect_design: 'Reading the canvas…', edit_design: 'Revising layers…', get_blueprint: 'Reading the blueprint…', export_design_preview: 'Taking a preview…', get_available_fonts: 'Checking fonts…' } as Record<string, string>,
    done: { create_design: 'Created a design', inspect_design: 'Read the canvas', edit_design: 'Revised layers', get_blueprint: 'Read the blueprint', export_design_preview: 'Took a preview', get_available_fonts: 'Checked fonts' } as Record<string, string>,
    suggestions: ['Design a landing page for an architecture studio', 'Add a testimonials section below it', 'Make the main button black', 'Use Figma variables for the colours'],
    errors: {
      expired: 'That code is wrong or has expired. Ask your AI for a new one.',
      busy: 'This file is connected to another AI. Disconnect that one first.',
      unreachable: "Your AI isn't running yet. Open Claude or Codex, then ask for a code again.",
      page: 'You switched pages. Go back to that page and connect again.',
      resume: 'The saved connection ended. Ask your AI for a new code.',
    },
    noId: 'This plugin has no Figma ID, so the connection and frame list are lost each time it closes. Fix it once: see the tutorial, "Set the plugin ID".',
    dev: 'For developers', devBody: 'FORMA demo through the local backend (port 3847).', devRun: 'Run FORMA demo',
  },
}[lang];

/** Turns bridge errors into plain language; unknown errors are shown as they are. */
function friendly(error?: string) {
  if (!error) return undefined;
  if (/invalid or expired|Approval code/i.test(error)) return T.errors.expired;
  if (/already connected|another MCP client/i.test(error)) return T.errors.busy;
  if (/reach the local bridge|did not respond/i.test(error)) return T.errors.unreachable;
  if (/page (changed|is no longer active)|active page/i.test(error)) return T.errors.page;
  if (/Pair again|resume|saved connection/i.test(error)) return T.errors.resume;
  return error;
}

type Entry = { id: number; kind: string; ok: boolean; at: number };

function send(action: BridgeAction) {
  parent.postMessage({ pluginMessage: action }, '*');
}

/** Clipboard API is often blocked inside the plugin iframe; fall back to a hidden textarea. */
function copy(text: string) {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try { document.execCommand('copy'); } finally { area.remove(); }
}

function parseActivity(activity?: string) {
  const running = activity?.match(/^Running (\w+)/);
  if (running) return { running: running[1] };
  const done = activity?.match(/^(\w+) (completed|failed)\.$/);
  if (done) return { done: done[1], ok: done[2] === 'completed' };
  return {};
}

function useNow(ms = 30_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

const Sparkle = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5c.5 4.6 2.4 6.5 7 7-4.6.5-6.5 2.4-7 7-.5-4.6-2.4-6.5-7-7 4.6-.5 6.5-2.4 7-7z" fill="currentColor" /><path d="M19 15.5c.2 1.8 1 2.6 2.8 2.8-1.8.2-2.6 1-2.8 2.8-.2-1.8-1-2.6-2.8-2.8 1.8-.2 2.6-1 2.8-2.8z" fill="currentColor" opacity=".55" /></svg>
);
const Frame = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M4 10h16M10 10v10" stroke="currentColor" strokeWidth="1.8" /></svg>
);
const Check = () => <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

/** AI ⇄ Figma illustration: dots travel while connected, the link breaks while offline. */
function Link({ status, busy }: { status: BridgeState['status']; busy: boolean }) {
  return (
    <div className={`link link-${status}${busy ? ' link-busy' : ''}`} aria-hidden="true">
      <span className="tile tile-ai"><Sparkle size={20} /></span>
      <span className="path">
        <i /><i /><i />
        {status === 'disconnected' && <span className="gap" />}
      </span>
      <span className="tile tile-figma"><Frame /></span>
    </div>
  );
}

function Toast({ text }: { text: string | null }) {
  return <div className={`toast${text ? ' show' : ''}`} role="status" aria-live="polite">{text && <><Check />{text}</>}</div>;
}

function Card({ n, where, title, children }: { n: number; where: string; title: string; children: ReactNode }) {
  return (
    <div className="card step">
      <span className="num">{n}</span>
      <div className="step-body"><span className="where">{where}</span><p className="step-title">{title}</p>{children}</div>
    </div>
  );
}

/** One unmistakable status line: waiting, working (with elapsed seconds) or just done. */
function StateBanner({ kind, task, seconds }: { kind: 'idle' | 'busy' | 'done'; task?: string; seconds: number }) {
  return (
    <div className={`state state-${kind}`} role="status" aria-live="polite">
      <span className="state-icon" aria-hidden="true">{kind === 'busy' ? <span className="state-spin" /> : kind === 'done' ? <Check /> : <span className="state-dot" />}</span>
      <span className="state-text">
        <strong>{kind === 'busy' ? T.busyState : kind === 'done' ? T.doneState : T.idleState}</strong>
        <span>{kind === 'busy' ? `${task ?? ''} · ${T.seconds(seconds)}` : kind === 'done' ? T.doneHint : T.idleHint}</span>
      </span>
    </div>
  );
}

/** The three-step mental model, with the current step highlighted (-1 shows it as a plain explainer). */
/**
 * The three steps double as the live state: step 1 is "your turn", step 2 spins with elapsed seconds while
 * the AI works, step 3 turns green when a design lands. -1 shows a plain explainer (help sheet).
 */
function Flow({ active, seconds = 0 }: { active: number; seconds?: number }) {
  const badge = active === 0 ? T.yourTurn : active === 1 ? T.seconds(seconds) : active === 2 ? T.doneShort : T.now;
  return (
    <ol className={`flow flow-step-${active}`} aria-label={T.help}>
      {T.flow.map((label, i) => (
        <li key={label} className={i === active ? 'on' : i < active ? 'past' : 'next'} aria-current={i === active ? 'step' : undefined}>
          <span className="flow-dot">
            {i < active || (i === active && active === 2) ? <Check /> : i === active && active === 1 ? <span className="flow-spin" /> : i + 1}
          </span>
          <span>{label}</span>
          {i === active && active >= 0 && <span className="flow-now">{badge}</span>}
        </li>
      ))}
    </ol>
  );
}

function Help({ onClose }: { onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="help-title">
      <div className="sheet-head">
        <h2 id="help-title">{T.help}</h2>
        <button type="button" ref={close} className="link-button" onClick={onClose}>{T.close}</button>
      </div>
      <Flow active={-1} />
      <dl className="faq">
        {T.faq.map(([q, a]) => (<div key={q}><dt>{q}</dt><dd>{a}</dd></div>))}
      </dl>
    </div>
  );
}

function Pairing({ error, notify }: { error?: string; notify: (text: string) => void }) {
  const [code, setCode] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const clean = code.replace(/\s+/g, '').toLowerCase();
  const valid = CODE.test(clean);
  const wrong = clean.length > 0 && !/^[0-9a-f]*$/.test(clean);
  const connect = (value: string) => { if (CODE.test(value)) send({ type: 'bridge-connect', code: value }); };
  return (
    <div className="stack">
      <p className="intro">{T.intro}</p>
      <Card n={1} where={T.where1} title={T.step1}>
        <p className="soft">{T.step1Hint}</p>
        <button type="button" className="quote" onClick={() => { copy(T.askCode); notify(T.copied); input.current?.focus(); }}>
          <span>“{T.askCode}”</span><span className="quote-tag">{lang === 'id' ? 'Salin' : 'Copy'}</span>
        </button>
      </Card>
      <Card n={2} where={T.where2} title={T.step2}>
        <form onSubmit={(event) => { event.preventDefault(); connect(clean); }}>
          <label htmlFor="code" className="sr-only">{T.step2}</label>
          <div className={`input${valid ? ' ok' : ''}${wrong ? ' bad' : ''}`}>
            <input
              id="code" ref={input} autoComplete="off" spellCheck={false} value={code} placeholder={T.placeholder} maxLength={48}
              aria-describedby="code-help" aria-invalid={wrong}
              onChange={(event) => setCode(event.target.value)}
              onPaste={(event) => {
                const pasted = event.clipboardData.getData('text').replace(/\s+/g, '').toLowerCase();
                if (CODE.test(pasted)) { event.preventDefault(); setCode(pasted); connect(pasted); }
              }}
            />
            {valid && <span className="input-ok"><Check /></span>}
          </div>
          <p id="code-help" className={`help${wrong ? ' bad' : ''}${valid ? ' ok' : ''}`}>
            {wrong ? T.notCode : valid ? T.looksGood : clean.length ? T.almost(32 - clean.length) : ' '}
          </p>
          {error && <p className="alert" role="alert">{error}</p>}
          <button className="primary" disabled={!valid}>{T.connect}</button>
        </form>
      </Card>
      <details className="why">
        <summary>{T.why}</summary>
        <p>{T.whyBody}</p>
      </details>
    </div>
  );
}

function Connected({ bridge, log, notify }: { bridge: BridgeState; log: Entry[]; notify: (text: string) => void }) {
  const now = useNow();
  const [confirm, setConfirm] = useState(false);
  const ago = (at: number) => { const m = Math.floor((now - at) / 60_000); return m < 1 ? T.justNow : T.minutes(m); };
  return (
    <div className="stack">
      {friendly(bridge.error) && <p className="alert" role="alert">{friendly(bridge.error)}</p>}
      <div className="card">
        <p className="card-title"><Sparkle size={13} />{T.tryTitle}</p>
        <p className="soft">{T.tryHint}</p>
        <div className="chips">
          {T.suggestions.map((text) => (
            <button key={text} type="button" className="chip" title={T.tryHint} onClick={() => { copy(text); notify(T.copied); }}>{text}</button>
          ))}
        </div>
      </div>
      <div className="card">
        <p className="card-title">{T.adoptTitle}</p>
        <p className="soft">{T.adoptHint}</p>
        <button type="button" className="link-button" onClick={() => send({ type: 'bridge-adopt' })}>{T.adoptButton}</button>
        {bridge.activity?.startsWith('Handed ') && <p className="soft">{bridge.activity}</p>}
      </div>
      {log.length > 0 && (
        <div className="card">
          <p className="card-title">{T.recent}</p>
          <ul className="recent">
            {log.map((entry) => (
              <li key={entry.id} className={entry.ok ? '' : 'bad'}>
                <span className="bullet">{entry.ok ? <Check /> : '!'}</span>
                <span className="what">{T.done[entry.kind] ?? entry.kind}{entry.ok ? '' : ` · ${T.failed}`}</span>
                <span className="when">{ago(entry.at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="leave">
        {confirm ? (
          <>
            <span>{T.disconnectConfirm}</span>
            <button type="button" className="link-button danger" onClick={() => send({ type: 'bridge-disconnect' })}>{T.yes}</button>
            <button type="button" className="link-button" onClick={() => setConfirm(false)}>{T.no}</button>
          </>
        ) : <button type="button" className="link-button" onClick={() => setConfirm(true)}>{T.disconnect}</button>}
      </div>
    </div>
  );
}

function Developer() {
  const [demo, setDemo] = useState<PluginStatus | 'working' | null>(null);
  const next = useRef(0);
  async function run() {
    const requestId = ++next.current;
    setDemo('working');
    try { setDemo(await requestHero(requestId)); } catch { setDemo({ type: 'error', requestId, message: 'Could not run the FORMA demo.' }); }
  }
  return (
    <details className="dev">
      <summary>{T.dev}</summary>
      <p>{T.devBody}</p>
      <button type="button" className="link-button" disabled={demo === 'working'} onClick={() => void run()}>{demo === 'working' ? '…' : T.devRun}</button>
      {demo && demo !== 'working' && <p>{demo.type === 'success' ? '✓' : demo.message}</p>}
    </details>
  );
}

function App() {
  const [bridge, setBridge] = useState<BridgeState>({ type: 'bridge-state', status: 'disconnected' });
  const [log, setLog] = useState<Entry[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const seq = useRef(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const notify = (text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1800);
  };

  useEffect(() => {
    function receive(event: MessageEvent) {
      const state = bridgeState.safeParse(event.data?.pluginMessage);
      if (!state.success) return;
      setBridge(state.data);
      const { done, ok } = parseActivity(state.data.activity);
      if (done) setLog((items) => [{ id: ++seq.current, kind: done, ok: ok!, at: Date.now() }, ...items].slice(0, MAX_LOG));
    }
    window.addEventListener('message', receive);
    send({ type: 'bridge-status' });
    return () => window.removeEventListener('message', receive);
  }, []);

  const { running } = parseActivity(bridge.activity);
  const status = bridge.status;
  const page = bridge.page ?? 'Page';
  const [help, setHelp] = useState(false);

  // Seconds since the current command started, and a short "done" moment after a design lands.
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => { setStartedAt(running ? Date.now() : null); }, [running]);
  useEffect(() => {
    if (!startedAt) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [startedAt]);
  const seconds = startedAt ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : 0;
  void tick;
  const last = log[0];
  const [, setNow] = useState(0);
  useEffect(() => { if (!last) return; const t = setTimeout(() => setNow(Date.now()), 8_000); return () => clearTimeout(t); }, [last]);
  const justDone = !running && last && last.ok && (last.kind === 'create_design' || last.kind === 'edit_design') && Date.now() - last.at < 8_000;

  const head = status === 'connected'
    ? running
      ? { title: T.running[running] ?? '…', lede: T.workingLede(seconds) }
      : justDone
        ? { title: T.doneTitle, lede: T.doneLede }
        : { title: T.readyTitle, lede: T.readyLede(page) }
    : status === 'connecting'
      ? { title: T.backTitle, lede: T.backLede }
      : { title: T.pairTitle, lede: T.pairLede };

  return (
    <main>
      <header className="top">
        <span className="brand"><span className="logo"><Sparkle size={14} /></span>Design Studio</span>
        <span className="top-right">
          <span className={`status status-${status}`}><span className="dot" />{status === 'connected' ? T.connected : status === 'connecting' ? T.connecting : T.offline}</span>
          <button type="button" className="help-button" aria-label={T.help} title={T.help} onClick={() => setHelp(true)}>?</button>
        </span>
      </header>

      <section className={`hero${running ? ' hero-busy' : ''}`}>
        <Link status={status} busy={Boolean(running)} />
        <h1>{head.title}</h1>
        <p>{head.lede}</p>
        {status === 'connected' && (running || justDone) && <StateBanner kind={running ? 'busy' : 'done'} task={running ? (T.running[running] ?? running).replace(/…$/, '') : undefined} seconds={seconds} />}
        {status === 'connected' && <Flow active={running ? 1 : justDone ? 2 : 0} seconds={seconds} />}
        {status === 'connecting' && <button type="button" className="link-button" onClick={() => send({ type: 'bridge-disconnect' })}>{T.cancel}</button>}
      </section>

      <section className="content">
        {bridge.persistent === false && <p className="alert" role="status">{T.noId}</p>}
        {status === 'disconnected' && <Pairing error={friendly(bridge.error)} notify={notify} />}
        {status === 'connected' && <Connected bridge={bridge} log={log} notify={notify} />}
      </section>

      <Developer />
      <Toast text={toast} />
      {help && <Help onClose={() => setHelp(false)} />}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
