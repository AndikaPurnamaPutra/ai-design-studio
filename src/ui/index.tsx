import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { bridgeHanded, bridgeSelection, bridgeState, type BridgeAction, type BridgeHanded, type BridgeSelection, type BridgeState } from '../bridge';
import type { PluginStatus } from '../messages';
import { requestHero } from './generate';

const CODE = /^[0-9a-f]{32}$/;
const MAX_LOG = 4;

// Copy follows the Figma / system language: Indonesian when available, English otherwise.
const lang = (navigator.languages?.[0] ?? navigator.language ?? 'en').toLowerCase().startsWith('id') ? 'id' : 'en';
const T = {
  id: {
    connected: 'Tersambung', connecting: 'Menyambung', offline: 'Belum tersambung', checkingPill: 'Memeriksa',
    pairTitle: 'Sambungkan AI-mu.',
    pairLede: 'Plugin ini jembatan antara Claude atau Codex dan Figma. Kamu mengetik di sana, hasilnya muncul di canvas. Cukup sekali, lalu tersambung sendiri selama 12 jam.',
    step1: 'Di Claude atau Codex, kirim:', askCode: 'Minta kode pairing Figma', copy: 'Salin',
    step2: 'Tempel kode dari AI di sini', placeholder: 'Kode 32 karakter',
    step2Hint: 'Tersambung otomatis begitu kodenya lengkap.',
    almost: (n: number) => `Kurang ${n} karakter lagi`, looksGood: 'Kodenya pas', notCode: 'Ini bukan kode dari AI. Coba salin ulang.',
    checking: 'Memeriksa kode…', tryAgain: 'Tempel kode baru untuk mencoba lagi.',
    why: 'Kenapa perlu kode?',
    whyBody: 'Supaya hanya AI milikmu yang bisa mengubah file ini, dan hanya di halaman yang sedang terbuka. Kode berlaku 5 menit.',
    backTitle: 'Menyambung lagi.',
    backLede: 'AI-mu baru saja dimulai ulang. Tidak perlu kode baru.',
    waitingLede: 'Menunggu Claude atau Codex berjalan lagi. Plugin tersambung sendiri tanpa kode baru.',
    cancel: 'Batalkan',
    idleTitle: 'Siap.',
    idleLede: (page: string) => <>Ketik permintaanmu di Claude atau Codex. Hasilnya muncul di <b>{page}</b>.</>,
    pairSentence: 'Tempel kode dari AI-mu untuk menyambungkan halaman ini.',
    howGet: 'Cara mendapat kode', how1: 'Buka Claude Code atau Codex', how2: 'Salin “Minta kode pairing Figma”', how3: 'Kirim, lalu tempel balasannya di atas',
    readySentence: (page: ReactNode) => <>Siap. Tulis permintaanmu di Claude atau Codex; hasilnya muncul di {page}</>,
    rel: { in: 'di', below: 'di bawah', replacing: 'untuk mengganti' } as Record<string, string>,
    createRel: { below: 'Menambah section di bawah', in: 'Menambah section ke', replacing: 'Menggambar ulang' } as Record<string, string>,
    savingSelected: 'Menyimpan gambar pilihanmu', keepSelected: 'Biarkan tetap terpilih sampai selesai; hanya perintah ini yang memakai pilihanmu.',
    selNone: 'Tidak ada yang dipilih di canvas.',
    selMore: (n: number) => `+${n} lagi`, selOwned: (all: boolean) => all ? 'Sudah diserahkan: AI bisa mengeditnya.' : 'Sebagian sudah diserahkan; sisanya baru terlihat oleh AI setelah kamu serahkan.',
    selPrivate: 'AI baru melihatnya setelah kamu serahkan.', selInUse: 'Sedang disimpan sekarang. Jangan ganti pilihan dulu.',
    revisedSentence: (name: ReactNode) => <>Perubahan sudah di canvas, di {name}</>,
    selected: 'Pilihanmu',
    selReasons: { 'Only frames can be handed to the AI.': 'Hanya frame yang bisa diserahkan ke AI.', 'Select a top-level frame on the connected page.': 'Pilih frame paling luar, bukan layer di dalamnya.', 'Open the connected page first.': 'Buka halaman yang tersambung dulu.' } as Record<string, string>,
    editableShort: (n: number) => n === 0 ? 'belum ada frame' : `${n} frame bisa diedit`, untilShort: (t: string) => `sambung sendiri s/d ${t}`,
    doneHint: 'Minta revisi di Claude atau Codex.',
    doneSentence: <>Desainmu sudah di canvas, <span className="ok">terpilih</span>.</>,
    waitSentence: 'Menyambung lagi ke Claude atau Codex.',
    wire: ['Claude / Codex', 'Figma'], step: 'Langkah', stay: 'Tetap di halaman ini.', editableLong: 'Bisa diedit', reconnectShort: 'Sambung ulang', handTitle: 'Serahkan',
    busyLede: (s: string) => `${s} · tetap di halaman ini`, codeCount: (n: number) => `${n} / 32`,
    doneTitle: 'Sudah di canvas.',
    doneLede: 'Sudah terpilih di canvas. Minta revisi di Claude atau Codex.',
    session: 'Sesi', file: 'File', pageLabel: 'Halaman', editable: 'Bisa diedit AI', autoUntil: 'Sambung otomatis',
    frames: (n: number) => n === 0 ? 'Belum ada' : `${n} frame`,
    until: (t: string) => `sampai ${t}`,
    adoptTitle: 'Edit frame yang sudah ada',
    adoptHint: 'Pilih frame atau halaman di canvas, lalu serahkan ke AI.',
    adoptButton: 'Serahkan pilihan ke AI',
    handed: (n: number) => n === 0 ? 'Belum ada yang dipilih. Pilih frame di canvas dulu.' : `${n} frame diserahkan ke AI.`,
    handedNamed: (name: ReactNode) => <>{name} diserahkan ke AI.</>,
    undo: 'Urungkan', tookBack: (n: number) => `${n} frame ditarik kembali dari AI.`,
    sharedTitle: 'Diserahkan ke AI', sharedAside: 'hanya yang kamu serahkan', stopSharing: (name: string) => `Tarik kembali ${name}`,
    recent: 'Aktivitas',
    ideas: 'Contoh permintaan', ideasHint: 'Klik untuk menyalin, lalu tempel di Claude atau Codex.',
    suggestions: ['Landing page studio arsitektur', 'Tambah section testimoni', 'Tombol utama jadi hitam', 'Pakai Figma variables'],
    copied: 'Disalin. Tempel di Claude atau Codex.',
    lastFailed: 'Perintah terakhir gagal',
    flow: ['Tulis di Claude/Codex', 'AI bekerja', 'Hasil di canvas'],
    seconds: (n: number) => `${n} dtk`,
    help: 'Cara kerja', close: 'Tutup',
    faq: [
      ['Di mana saya mengetik permintaan desain?', 'Di chat Claude Code atau Codex, seperti biasa. Plugin ini tidak punya kolom ketik. Ia hanya jembatan agar AI bisa menggambar di Figma.'],
      ['Apa yang harus saya lakukan dengan plugin ini?', 'Sambungkan sekali dengan kode, lalu biarkan terbuka. Plugin menampilkan apa yang sedang dikerjakan AI.'],
      ['Di mana hasilnya muncul?', 'Langsung di canvas, di halaman yang terbuka saat kamu menyambungkan. Desain baru otomatis terpilih.'],
      ['Boleh menutup plugin?', 'Boleh. Saat dibuka lagi di halaman yang sama, plugin tersambung sendiri selama 12 jam.'],
      ['Kenapa perlu kode?', 'Supaya hanya AI milikmu yang bisa mengubah file ini, dan hanya di halaman ini. Kode berlaku 5 menit.'],
    ] as [string, string][],
    disconnect: 'Putuskan sambungan', disconnectConfirm: 'Putuskan? Nanti perlu kode baru.', yes: 'Ya, putuskan', no: 'Batal',
    justNow: 'baru saja', minutes: (n: number) => `${n} mnt lalu`,
    failed: 'gagal',
    running: { create_design: 'Membuat desain…', inspect_design: 'Membaca canvas…', edit_design: 'Merevisi layer…', get_blueprint: 'Membaca blueprint…', export_design_preview: 'Mengambil pratinjau…', get_available_fonts: 'Mengecek font…', import_canvas_image: 'Menyimpan gambar terpilih…' } as Record<string, string>,
    done: { create_design: 'Membuat desain', inspect_design: 'Membaca canvas', edit_design: 'Merevisi layer', get_blueprint: 'Membaca blueprint', export_design_preview: 'Mengambil pratinjau', get_available_fonts: 'Mengecek font', import_canvas_image: 'Menyimpan gambar terpilih' } as Record<string, string>,
    errors: {
      expired: 'Kodenya salah atau sudah kedaluwarsa. Minta kode baru ke AI-mu.',
      busy: 'File ini sedang tersambung ke AI lain. Putuskan dulu sambungan itu.',
      unreachable: 'AI-mu belum berjalan. Buka Claude atau Codex dulu, lalu minta kode lagi.',
      page: 'Kamu pindah halaman. Buka halaman yang tadi, lalu sambungkan lagi.',
      resume: 'Sambungan lama sudah berakhir. Minta kode baru ke AI-mu.',
      selection: 'Pilih tepat satu layer gambar di halaman ini, lalu minta lagi ke AI.',
      expiredCommand: 'Perintahnya kehabisan waktu. Cek canvas sebelum mencoba lagi.',
    },
    noId: 'Plugin ini belum punya ID Figma, jadi sambungan dan daftar frame hilang setiap plugin ditutup. Perbaiki sekali: lihat Tutorial, bagian "Pasang ID plugin".',
    dev: 'Untuk pengembang', devBody: 'Demo FORMA lewat backend lokal (port 3847).', devRun: 'Jalankan demo FORMA',
  },
  en: {
    connected: 'Connected', connecting: 'Connecting', offline: 'Not connected', checkingPill: 'Checking',
    pairTitle: 'Connect your AI.',
    pairLede: 'This plugin bridges Claude or Codex and Figma. You type there; results appear on the canvas. Just once: then it reconnects by itself for 12 hours.',
    step1: 'In Claude or Codex, send:', askCode: 'Give me a Figma pairing code', copy: 'Copy',
    step2: 'Paste the code from your AI', placeholder: '32-character code',
    step2Hint: 'Connects by itself as soon as the code is complete.',
    almost: (n: number) => `${n} more characters`, looksGood: 'That looks right', notCode: "This isn't a code from your AI. Try copying it again.",
    checking: 'Checking the code…', tryAgain: 'Paste a new code to try again.',
    why: 'Why a code?',
    whyBody: 'So only your own AI can change this file, and only on the page that is open. Codes last 5 minutes.',
    backTitle: 'Reconnecting.',
    backLede: 'Your AI just restarted. No new code needed.',
    waitingLede: 'Waiting for Claude or Codex to run again. The plugin reconnects without a new code.',
    cancel: 'Cancel',
    idleTitle: 'Ready.',
    idleLede: (page: string) => <>Type your request in Claude or Codex. It lands on <b>{page}</b>.</>,
    pairSentence: 'Paste the code from your AI to connect this page.',
    howGet: 'How to get a code', how1: 'Open Claude Code or Codex', how2: 'Copy “Give me a Figma pairing code”', how3: 'Send it, then paste the reply above',
    readySentence: (page: ReactNode) => <>Ready. Write your request in Claude or Codex; it appears on {page}</>,
    rel: { in: 'in', below: 'below', replacing: 'to replace' } as Record<string, string>,
    createRel: { below: 'Adding a section below', in: 'Adding a section to', replacing: 'Redrawing' } as Record<string, string>,
    savingSelected: 'Saving your selected image', keepSelected: 'Keep it selected until this finishes; only this command uses your selection.',
    selNone: 'Nothing selected on the canvas.',
    selMore: (n: number) => `+${n} more`, selOwned: (all: boolean) => all ? 'Already handed over: the AI can edit it.' : 'Partly handed over; the AI sees the rest only after you hand it over.',
    selPrivate: 'The AI only sees it after you hand it over.', selInUse: 'Being saved right now. Keep it selected.',
    revisedSentence: (name: ReactNode) => <>The changes are on the canvas, in {name}</>,
    selected: 'Your selection',
    selReasons: { 'Only frames can be handed to the AI.': 'Only frames can be handed to the AI.', 'Select a top-level frame on the connected page.': 'Select the outer frame, not a layer inside it.', 'Open the connected page first.': 'Open the connected page first.' } as Record<string, string>,
    editableShort: (n: number) => n === 0 ? 'no frames yet' : `${n} frame${n === 1 ? '' : 's'} editable`, untilShort: (t: string) => `reconnects until ${t}`,
    doneHint: 'Ask for changes in Claude or Codex.',
    doneSentence: <>Your design is on the canvas, <span className="ok">selected</span>.</>,
    waitSentence: 'Reconnecting to Claude or Codex.',
    wire: ['Claude / Codex', 'Figma'], step: 'Step', stay: 'Stay on this page.', editableLong: 'Editable', reconnectShort: 'Reconnect', handTitle: 'Hand over',
    busyLede: (s: string) => `${s} · stay on this page`, codeCount: (n: number) => `${n} / 32`,
    doneTitle: 'On the canvas.',
    doneLede: "It's selected on the canvas. Ask for changes in Claude or Codex.",
    session: 'Session', file: 'File', pageLabel: 'Page', editable: 'AI can edit', autoUntil: 'Auto-reconnect',
    frames: (n: number) => n === 0 ? 'None yet' : `${n} frame${n === 1 ? '' : 's'}`,
    until: (t: string) => `until ${t}`,
    adoptTitle: 'Edit existing frames',
    adoptHint: 'Select a frame or page on the canvas, then hand it to the AI.',
    adoptButton: 'Hand selection to AI',
    handed: (n: number) => n === 0 ? 'Nothing selected. Select a frame on the canvas first.' : `Handed ${n} frame${n === 1 ? '' : 's'} to the AI.`,
    handedNamed: (name: ReactNode) => <>Handed {name} to the AI.</>,
    undo: 'Undo', tookBack: (n: number) => `Took back ${n} frame${n === 1 ? '' : 's'} from the AI.`,
    sharedTitle: 'Handed to the AI', sharedAside: 'only what you handed over', stopSharing: (name: string) => `Take back ${name}`,
    recent: 'Activity',
    ideas: 'Example requests', ideasHint: 'Click to copy, then paste in Claude or Codex.',
    suggestions: ['Landing page for an architecture studio', 'Add a testimonials section', 'Make the main button black', 'Use Figma variables'],
    copied: 'Copied. Paste it in Claude or Codex.',
    lastFailed: 'The last command failed',
    flow: ['Type in Claude/Codex', 'AI works', 'Result on canvas'],
    seconds: (n: number) => `${n}s`,
    help: 'How it works', close: 'Close',
    faq: [
      ['Where do I type my design request?', 'In the Claude Code or Codex chat, as usual. This plugin has no text box; it is the bridge that lets your AI draw in Figma.'],
      ['What do I do with this plugin?', 'Connect once with a code, then keep it open. It shows what your AI is doing.'],
      ['Where do results appear?', 'On the canvas, on the page that was open when you connected. New designs are selected automatically.'],
      ['Can I close the plugin?', 'Yes. Reopen it on the same page and it reconnects by itself for 12 hours.'],
      ['Why a code?', 'So only your own AI can change this file, and only on this page. Codes last 5 minutes.'],
    ] as [string, string][],
    disconnect: 'Disconnect', disconnectConfirm: "Disconnect? You'll need a new code.", yes: 'Disconnect', no: 'Cancel',
    justNow: 'just now', minutes: (n: number) => `${n} min ago`,
    failed: 'failed',
    running: { create_design: 'Creating your design…', inspect_design: 'Reading the canvas…', edit_design: 'Revising layers…', get_blueprint: 'Reading the blueprint…', export_design_preview: 'Taking a preview…', get_available_fonts: 'Checking fonts…', import_canvas_image: 'Saving the selected image…' } as Record<string, string>,
    done: { create_design: 'Created a design', inspect_design: 'Read the canvas', edit_design: 'Revised layers', get_blueprint: 'Read the blueprint', export_design_preview: 'Took a preview', get_available_fonts: 'Checked fonts', import_canvas_image: 'Saved the selected image' } as Record<string, string>,
    errors: {
      expired: 'That code is wrong or has expired. Ask your AI for a new one.',
      busy: 'This file is connected to another AI. Disconnect that one first.',
      unreachable: "Your AI isn't running yet. Open Claude or Codex, then ask for a code again.",
      page: 'You switched pages. Go back to that page and connect again.',
      resume: 'The saved connection ended. Ask your AI for a new code.',
      selection: 'Select exactly one image layer on this page, then ask your AI again.',
      expiredCommand: 'The command ran out of time. Check the canvas before retrying.',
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
  if (/Select exactly one image|no image fill/i.test(error)) return T.errors.selection;
  if (/command expired|timed out/i.test(error)) return T.errors.expiredCommand;
  return error;
}

type Entry = { id: number; kind: string; ok: boolean; at: number; error?: string; target?: string };
type Target = BridgeState['target'];
type Now = 'idle' | 'busy' | 'done';

const UNDO_MS = 60_000;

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

const clock = (at: number) => new Date(at).toLocaleTimeString(lang === 'id' ? 'id-ID' : 'en-GB', { hour: '2-digit', minute: '2-digit' });

const Check = () => <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

const Chip = ({ name }: { name: string }) => <span className="page" title={name}><span className="chip-name">{name}</span></span>;

/** The working sentence names the frame from the command itself, so a click elsewhere is never mistaken for the AI's target. */
function busyLine(kind: string | undefined, target: Target) {
  const label = (T.running[kind ?? ''] ?? kind ?? '…').replace(/…$/, '');
  if (!target) return <>{label}…</>;
  if (target.rel === 'selected') return <>{T.savingSelected} <Chip name={target.name} /></>;
  if (kind === 'create_design') return <>{T.createRel[target.rel] ?? label} <Chip name={target.name} /></>;
  return <>{label} {T.rel[target.rel]} <Chip name={target.name} /></>;
}

const Pointer = () => <svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2l10.5 4.6-4.4 1.5-1.6 4.4z" fill="currentColor" /></svg>;

/** What "Hand selection to AI" would hand over: the selected names, or why it cannot. */
function Selection({ sel, inUse }: { sel?: BridgeSelection; inUse?: boolean }) {
  if (!sel || sel.count === 0) return <p className="sel muted">{T.selNone}</p>;
  const reason = sel.reason ? T.selReasons[sel.reason] ?? sel.reason : undefined;
  return (
    <p className={`sel${reason ? ' no' : ''}`}>
      <span className="sel-label">{T.selected}</span>
      <span className="sel-names">{sel.names.join(', ')}{sel.count > sel.names.length ? ` ${T.selMore(sel.count - sel.names.length)}` : ''}</span>
      <span className="sel-note">{inUse ? T.selInUse : reason ?? (sel.owned > 0 ? T.selOwned(sel.owned === sel.count) : T.selPrivate)}</span>
    </p>
  );
}

function Toast({ text }: { text: string | null }) {
  return <div className={`toast${text ? ' show' : ''}`} role="status" aria-live="polite">{text && <><Check />{text}</>}</div>;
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
      <div className="head">
        <h2 id="help-title">{T.help}</h2>
        <button type="button" ref={close} className="link quiet" onClick={onClose}>{T.close}</button>
      </div>
      <ol className="list">
        {T.flow.map((label, i) => (<li key={label}><span className="k">{i + 1}</span><span>{label}</span></li>))}
      </ol>
      <dl className="faq">
        {T.faq.map(([q, a]) => (<div key={q}><dt>{q}</dt><dd>{a}</dd></div>))}
      </dl>
      <Developer />
    </div>
  );
}

/** A small grey heading over a hairline list. */
function Group({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="group">
      <h2><span>{title}</span>{aside !== undefined && <span>{aside}</span>}</h2>
      {children}
    </section>
  );
}

function Pairing({ error, checking, notify }: { error?: string; checking: boolean; notify: (text: string) => void }) {
  const [code, setCode] = useState('');
  const input = useRef<HTMLInputElement>(null);
  // The last code sent: a rejected code is not sent again until it changes.
  const sent = useRef('');
  const clean = code.replace(/\s+/g, '').toLowerCase();
  const valid = CODE.test(clean);
  const wrong = clean.length > 0 && !/^[0-9a-f]*$/.test(clean);
  const connect = (value: string) => {
    if (!CODE.test(value) || checking) return;
    sent.current = value;
    send({ type: 'bridge-connect', code: value });
  };
  // Connect as soon as a complete code is typed or pasted: there is no button to press.
  useEffect(() => { if (valid && clean !== sent.current) connect(clean); }, [clean, valid]); // eslint-disable-line react-hooks/exhaustive-deps
  // After a rejection, select the old code so the next paste replaces it.
  useEffect(() => { if (error) input.current?.select(); }, [error]);
  const rejected = Boolean(error) && sent.current !== '' && clean === sent.current;
  const help = checking ? T.checking : wrong ? T.notCode : rejected ? T.tryAgain : valid ? T.looksGood : clean.length ? T.almost(32 - clean.length) : T.step2Hint;
  const tone = checking ? 'checking' : wrong || rejected ? 'bad' : valid ? 'ok' : '';
  return (
    <>
      <p className="lead">{T.pairSentence}</p>
      <form onSubmit={(event) => { event.preventDefault(); if (valid) connect(clean); }}>
        <label htmlFor="code" className="sr-only">{T.step2}</label>
        <div className={`code ${tone}`}>
          <input
            id="code" ref={input} autoComplete="off" spellCheck={false} value={code} placeholder={T.placeholder} maxLength={48}
            aria-describedby="code-help" aria-invalid={wrong || rejected} readOnly={checking} autoFocus
            onChange={(event) => setCode(event.target.value)}
          />
          <span className="count">{checking ? <span className="spin" aria-hidden="true" /> : `${Math.min(32, clean.length)} / 32`}</span>
        </div>
        <p id="code-help" className={`meta ${tone}`} aria-live="polite">{help}</p>
        {error && !checking && <p className="error" role="alert">{error}</p>}
      </form>
      <Group title={T.howGet}>
        <ol className="list">
          <li><span className="k">1</span><span>{T.how1}</span></li>
          <li><span className="k">2</span><button type="button" className="link" onClick={() => { copy(T.askCode); notify(T.copied); input.current?.focus(); }}>{T.how2}</button></li>
          <li><span className="k">3</span><span>{T.how3}</span></li>
        </ol>
      </Group>
      <Group title={T.why}>
        <p className="meta">{T.whyBody}</p>
      </Group>
    </>
  );
}

const PageIcon = () => <svg width="11" height="11" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 1.5h5.5L13 5v9.5H4z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /><path d="M9.5 1.5V5H13" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>;

function Connected({ bridge, log, notify, state, seconds, task, kind, shared = [] }: {
  bridge: BridgeState; log: Entry[]; notify: (text: string) => void; state: Now; seconds: number; task?: string; kind?: string;
  shared?: BridgeHanded['frames'];
}) {
  const error = friendly(bridge.error);
  const page = <span className="page"><PageIcon />{bridge.page ?? 'Page'}</span>;
  const facts = [T.editableShort(bridge.frames ?? 0), bridge.until ? T.untilShort(clock(bridge.until)) : undefined].filter(Boolean);
  return (
    <>
      <div className={`state state-${state}`} role="status" aria-live="polite">
        {state === 'busy' ? (
          <>
            <p className="lead"><span className="pulse" aria-hidden="true" /><span className="shimmer">{busyLine(kind, bridge.target)}</span></p>
            <p className="meta">{bridge.target?.rel === 'selected' ? `${T.seconds(seconds)} · ${T.keepSelected}` : T.busyLede(T.seconds(seconds))}</p>
            <div className="progress" aria-hidden="true"><i /></div>
          </>
        ) : state === 'done' ? (
          <>
            <p className="lead"><span className="tick" aria-hidden="true"><Check /></span>{log[0]?.kind === 'edit_design' && log[0].target ? T.revisedSentence(<Chip name={log[0].target} />) : T.doneSentence}</p>
            <p className="meta">{T.doneHint}</p>
          </>
        ) : (
          <>
            <p className="lead"><span className="breath" aria-hidden="true" />{T.readySentence(page)}</p>
            <p className="facts">{facts.map((f, i) => <span key={i}>{f}</span>)}</p>
          </>
        )}
        {error && state !== 'busy' && log[0]?.ok !== false && <p className="error" role="alert"><b>{T.lastFailed}.</b> {error}</p>}
      </div>

      {(log.length > 0 || state === 'busy') && (
        <Group title={T.recent}>
          <ul className="thread">
            {state === 'busy' && <li className="now"><i /><span>{task?.replace(/…$/, '')}{bridge.target && <small>{bridge.target.name}</small>}</span><span className="k">{T.seconds(seconds)}</span></li>}
            {log.slice(0, state === 'busy' ? 3 : 4).map((entry) => (
              <li key={entry.id} className={entry.ok ? 'good' : 'bad'}>
                <i />
                <span>{T.done[entry.kind] ?? entry.kind}{entry.ok ? '' : ` · ${T.failed}`}{entry.target && <small>{entry.target}</small>}{entry.error && <small className="why">{entry.error}</small>}</span>
                <time className="k">{clock(entry.at)}</time>
              </li>
            ))}
          </ul>
        </Group>
      )}

      {shared.length > 0 && (
        <Group title={T.sharedTitle} aside={T.sharedAside}>
          <ul className="shared">
            {shared.map((frame) => (
              <li key={frame.id}>
                <span className="chip-name" title={frame.name}>{frame.name}</span>
                <button type="button" aria-label={T.stopSharing(frame.name)} title={T.stopSharing(frame.name)} disabled={state === 'busy'} onClick={() => send({ type: 'bridge-release', ids: [frame.id] })}>×</button>
              </li>
            ))}
          </ul>
        </Group>
      )}

      {state === 'idle' && log.length === 0 && (
        <Group title={T.ideas}>
          <div className="chips">
            {T.suggestions.map((text) => (
              <button key={text} type="button" className="chip" title={T.ideasHint} onClick={() => { copy(text); notify(T.copied); }}>{text}</button>
            ))}
          </div>
        </Group>
      )}
    </>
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
      <button type="button" className="link quiet" disabled={demo === 'working'} onClick={() => void run()}>{demo === 'working' ? '…' : T.devRun}</button>
      {demo && demo !== 'working' && <p>{demo.type === 'success' ? '✓' : demo.message}</p>}
    </details>
  );
}

function App() {
  const [bridge, setBridge] = useState<BridgeState>({ type: 'bridge-state', status: 'disconnected' });
  const [log, setLog] = useState<Entry[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [sel, setSel] = useState<BridgeSelection>();
  const [shared, setShared] = useState<BridgeHanded>({ type: 'bridge-handed', frames: [], last: [] });
  // The latest hand-over stays undoable for a minute, whatever the AI runs meanwhile.
  const [undo, setUndo] = useState<{ ids: string[]; names: string[] } | null>(null);
  const lastKey = useRef('');
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), UNDO_MS); return () => clearTimeout(t); }, [undo]);
  const seq = useRef(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const notify = (text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 1800);
  };

  useEffect(() => {
    function receive(event: MessageEvent) {
      const picked = bridgeSelection.safeParse(event.data?.pluginMessage);
      if (picked.success) { setSel(picked.data); return; }
      const list = bridgeHanded.safeParse(event.data?.pluginMessage);
      if (list.success) {
        const { frames, last } = list.data;
        setShared(list.data);
        // A new hand-over starts the minute; a list change elsewhere (× on another frame) keeps or ends it, never restarts it.
        const key = last.join(',');
        if (key !== lastKey.current) {
          lastKey.current = key;
          setUndo(last.length ? { ids: last, names: frames.filter((frame) => last.includes(frame.id)).map((frame) => frame.name) } : null);
        }
        return;
      }
      const state = bridgeState.safeParse(event.data?.pluginMessage);
      if (!state.success) return;
      setBridge(state.data);
      const { done, ok } = parseActivity(state.data.activity);
      if (done) setLog((items) => [{ id: ++seq.current, kind: done, ok: ok!, at: Date.now(), ...(state.data.target ? { target: state.data.target.name } : {}), ...(ok ? {} : { error: friendly(state.data.error) }) }, ...items].slice(0, MAX_LOG));
    }
    window.addEventListener('message', receive);
    send({ type: 'bridge-status' });
    return () => window.removeEventListener('message', receive);
  }, []);

  const { running } = parseActivity(bridge.activity);
  const status = bridge.status;
  useEffect(() => { if (status !== 'connected') setConfirm(false); }, [status]);

  // Seconds since the current command started, and a short "done" moment after a design lands.
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [, setTick] = useState(0);
  useEffect(() => { setStartedAt(running ? Date.now() : null); }, [running]);
  useEffect(() => {
    if (!startedAt) return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [startedAt]);
  const seconds = startedAt ? Math.max(0, Math.round((Date.now() - startedAt) / 1000)) : 0;
  const last = log[0];
  useEffect(() => { if (!last) return; const t = setTimeout(() => setTick((n) => n + 1), 8_000); return () => clearTimeout(t); }, [last]);
  const justDone = !running && last && last.ok && (last.kind === 'create_design' || last.kind === 'edit_design') && Date.now() - last.at < 8_000;

  // A first pairing shows "connecting" while the code is checked; it keeps the code field instead of the reconnect screen.
  const checking = status === 'connecting' && bridge.activity === 'Checking the code…';
  const waiting = status === 'connecting' && bridge.activity === 'Waiting for the AI client…';
  const pill = checking ? T.checkingPill : status === 'connected' ? T.connected : status === 'connecting' ? T.connecting : T.offline;

  const handedMatch = bridge.activity?.match(/^Handed (\d+) frame/);
  const handed = handedMatch ? Number(handedMatch[1]) : undefined;
  const tookMatch = bridge.activity?.match(/^Took back (\d+) frame/);

  return (
    <main>
      <header className="top">
        <span>AI Design Studio</span>
        <span className="top-right">
          <span className={`status status-${checking ? 'connecting' : status}`}><span className="dot" />{pill}</span>
          <button type="button" className="link quiet" aria-label={T.help} title={T.help} onClick={() => setHelp(true)}>?</button>
        </span>
      </header>

      <div className="body">
        {bridge.persistent === false && <p className="error warn" role="status">{T.noId}</p>}
        {(status === 'disconnected' || checking) && <Pairing error={checking ? undefined : friendly(bridge.error)} checking={checking} notify={notify} />}
        {status === 'connecting' && !checking && (
          <>
            <p className="lead">{T.waitSentence}</p>
            <p className="meta">{waiting ? T.waitingLede : T.backLede}</p>
            <div className="progress" aria-hidden="true"><i /></div>
          </>
        )}
        {status === 'connected' && (
          <Connected
            bridge={bridge} log={log} notify={notify} seconds={seconds}
            state={running ? 'busy' : justDone ? 'done' : 'idle'}
            task={running ? T.running[running] ?? running : undefined} kind={running} shared={shared.frames}
          />
        )}
      </div>

      <footer className="foot">
        {undo && status === 'connected' ? (
          <p className="meta handed ok">
            {T.handedNamed(<Chip name={undo.names.length > 1 ? `${undo.names[0]} +${undo.names.length - 1}` : undo.names[0] ?? 'Frame'} />)}
            {' '}<button type="button" className="link" disabled={Boolean(running)} onClick={() => { send({ type: 'bridge-release', ids: undo.ids }); setUndo(null); }}>{T.undo}</button>
          </p>
        ) : handed !== undefined && status === 'connected' && <p className={`meta handed${handed ? ' ok' : ''}`}>{T.handed(handed)}</p>}
        {tookMatch && status === 'connected' && <p className="meta handed">{T.tookBack(Number(tookMatch[1]))}</p>}
        {status === 'connected' && (confirm ? (
          <div className="foot-row">
            <span>{T.disconnectConfirm}</span>
            <span className="foot-actions">
              <button type="button" className="link quiet" onClick={() => setConfirm(false)}>{T.no}</button>
              <button type="button" className="link danger" onClick={() => send({ type: 'bridge-disconnect' })}>{T.yes}</button>
            </span>
          </div>
        ) : (
          <div className="foot-stack">
          <Selection sel={sel} inUse={Boolean(running) && bridge.target?.rel === 'selected'} />
          <div className="foot-row">
            <button type="button" className="pill-button" disabled={Boolean(running) || !sel?.count || Boolean(sel?.reason)} onClick={() => send({ type: 'bridge-adopt' })} title={T.adoptHint}><Pointer />{T.adoptButton}</button>
            <button type="button" className="link quiet" onClick={() => setConfirm(true)}>{T.disconnect}</button>
          </div>
          </div>
        ))}
        {status === 'connecting' && !checking && (
          <div className="foot-row"><span /><button type="button" className="link quiet" onClick={() => send({ type: 'bridge-disconnect' })}>{T.cancel}</button></div>
        )}
        {(status === 'disconnected' || checking) && (
          <div className="foot-row"><button type="button" className="link quiet" onClick={() => setHelp(true)}>{T.help}</button><span /></div>
        )}
      </footer>
      <Toast text={toast} />
      {help && <Help onClose={() => setHelp(false)} />}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
