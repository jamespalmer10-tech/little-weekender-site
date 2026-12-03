import { codeFromInput, personalShare, progressNudge, sanitiseHttpUrl } from '../lib/referral';

const countLine = document.getElementById('referral-count');
const nudgeLine = document.getElementById('referral-nudge');
const sharePanel = document.getElementById('share-panel');
const linkInput = document.getElementById('referral-link');
const codeInput = document.getElementById('referral-code');
const codeForm = document.getElementById('code-form');
const codeStatus = document.getElementById('code-status');
const optInForm = document.getElementById('opt-in-form');
const optStatus = document.getElementById('opt-status');
const boardStatus = document.getElementById('leaderboard-status');
const boardList = document.getElementById('leaderboard-list');
const boardNote = document.getElementById('leaderboard-threshold');

const params = new URLSearchParams(window.location.search);
const rawCode = params.get('code') ?? '';
const code = codeFromInput(rawCode);

if (codeInput instanceof HTMLInputElement && rawCode && !codeInput.value) codeInput.value = code || rawCode;
if (code && rawCode !== code) {
  const clean = new URL(window.location.href);
  clean.searchParams.set('code', code);
  window.history.replaceState(null, '', clean);
}

if (code) {
  showShare(code);
  void loadStatus(code);
} else if (rawCode.trim()) {
  setStatus(codeStatus, 'That code doesn’t look right. It should be 7 or 8 letters and numbers.');
  if (countLine) countLine.textContent = 'Enter your referral code to see how many friends have joined.';
}

codeForm?.addEventListener('submit', (event) => {
  if (!(codeInput instanceof HTMLInputElement)) return;
  const next = codeFromInput(codeInput.value);
  if (!next) {
    event.preventDefault();
    setStatus(codeStatus, 'That code doesn’t look right. Paste your personal link, or the 7 or 8 character code.');
    return;
  }
  codeInput.value = next;
});

document.getElementById('copy-link')?.addEventListener('click', () => {
  if (!(linkInput instanceof HTMLInputElement) || !linkInput.value) return;
  void copyText(linkInput.value);
});

optInForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!code) return;
  void saveOptIn(code);
});

void loadLeaderboard();

function showShare(referralCode: string): void {
  const share = personalShare(referralCode, 'refer');
  if (linkInput instanceof HTMLInputElement) linkInput.value = share.url;
  const whatsapp = document.getElementById('share-wa');
  if (whatsapp instanceof HTMLAnchorElement) whatsapp.href = share.whatsapp;
  const email = document.getElementById('share-mail');
  if (email instanceof HTMLAnchorElement) email.href = share.email;
  if (sharePanel) sharePanel.hidden = false;
  if (optInForm) optInForm.hidden = false;
}

async function loadStatus(referralCode: string): Promise<void> {
  if (countLine) countLine.textContent = 'Checking your referrals…';
  try {
    const res = await fetch(`/.netlify/functions/referral-status?code=${encodeURIComponent(referralCode)}`, {
      headers: { accept: 'application/json' },
    });
    const body = (await res.json()) as StatusBody;
    if (body.demo) {
      if (countLine) countLine.textContent = 'Your live count isn’t connected on this preview yet. Your link is ready to share.';
      return;
    }
    if (!res.ok) {
      if (countLine) countLine.textContent = body.error || 'We couldn’t load that referral code.';
      return;
    }
    showProgress(body.count ?? 0);
    fillOptIn(body);
  } catch {
    if (countLine) countLine.textContent = 'We couldn’t load your count just now. Your link is still ready to share.';
  }
}

function showProgress(count: number): void {
  if (countLine) {
    countLine.textContent = count === 1 ? 'You’ve referred 1 family so far.' : `You’ve referred ${count} families so far.`;
  }
  if (nudgeLine) nudgeLine.textContent = progressNudge(count);
  let nextMarked = false;
  document.querySelectorAll<HTMLLIElement>('[data-tier]').forEach((step) => {
    const at = Number(step.dataset.tier);
    const reached = count >= at;
    step.classList.toggle('is-reached', reached);
    step.querySelectorAll<HTMLAnchorElement>('[data-reward-link]').forEach((link) => {
      link.hidden = !reached;
    });
    const isNext = !reached && !nextMarked;
    step.classList.toggle('is-next', isNext);
    if (isNext) nextMarked = true;
    if (isNext) step.setAttribute('aria-current', 'step');
    else step.removeAttribute('aria-current');
  });
  const meter = document.querySelector<HTMLElement>('.ladder__meter');
  const bar = meter?.querySelector<HTMLElement>('span');
  if (meter && bar) {
    const value = Math.max(0, Math.min(25, count));
    meter.hidden = false;
    meter.setAttribute('aria-valuenow', String(value));
    meter.setAttribute('aria-valuetext', `${value} of 25 referrals`);
    bar.style.width = `${(value / 25) * 100}%`;
  }
}

function fillOptIn(body: StatusBody): void {
  const name = optInForm?.querySelector<HTMLInputElement>('[name="name"]');
  const town = optInForm?.querySelector<HTMLInputElement>('[name="town"]');
  const link = optInForm?.querySelector<HTMLInputElement>('[name="link"]');
  const optIn = optInForm?.querySelector<HTMLInputElement>('[name="optIn"]');
  if (name && !name.value) name.value = body.leaderboardDisplayName || body.firstName || '';
  if (town && !town.value) town.value = body.leaderboardTown || '';
  if (link && !link.value) link.value = body.leaderboardLink || '';
  if (optIn) optIn.checked = Boolean(body.leaderboardOptIn);
}

async function saveOptIn(referralCode: string): Promise<void> {
  if (!(optInForm instanceof HTMLFormElement)) return;
  const data = new FormData(optInForm);
  const link = String(data.get('link') ?? '');
  if (link.trim() && !sanitiseHttpUrl(link)) {
    setStatus(optStatus, 'Use an http or https link, or leave it blank.');
    return;
  }
  const button = optInForm.querySelector<HTMLButtonElement>('button');
  if (button) button.disabled = true;
  setStatus(optStatus, 'Saving…');
  try {
    const res = await fetch(`/.netlify/functions/referral-status?code=${encodeURIComponent(referralCode)}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        code: referralCode,
        optIn: data.get('optIn') === 'yes',
        name: String(data.get('name') ?? ''),
        town: String(data.get('town') ?? ''),
        link,
      }),
    });
    const body = (await res.json()) as StatusBody;
    if (body.demo) {
      setStatus(optStatus, 'Saving isn’t available on this preview yet.');
      return;
    }
    if (!res.ok) {
      setStatus(optStatus, body.error || 'We couldn’t save that.');
      return;
    }
    setStatus(
      optStatus,
      body.leaderboardOptIn
        ? 'Saved. You’ll show on the list once you have enough confirmed referrals.'
        : 'Saved. You won’t be shown on the list.',
    );
    void loadLeaderboard();
  } catch {
    setStatus(optStatus, 'We couldn’t save that just now.');
  } finally {
    if (button) button.disabled = false;
  }
}

async function loadLeaderboard(): Promise<void> {
  if (boardStatus) boardStatus.textContent = 'Loading the list…';
  try {
    const res = await fetch('/.netlify/functions/referral-leaderboard', { headers: { accept: 'application/json' } });
    const body = (await res.json()) as BoardBody;
    if (!res.ok) {
      setStatus(
        boardStatus,
        body.demo
          ? 'The Top Norfolk Referrers list will show here once the programme is connected.'
          : 'The list isn’t available just now.',
      );
      if (boardList) boardList.hidden = true;
      return;
    }
    if (boardNote && typeof body.threshold === 'number') {
      boardNote.textContent = `The list shows people with at least ${body.threshold} confirmed referrals who asked to be included.`;
    }
    renderBoard(body.referrers ?? []);
  } catch {
    setStatus(boardStatus, 'The list isn’t available just now.');
    if (boardList) boardList.hidden = true;
  }
}

function renderBoard(entries: BoardEntry[]): void {
  if (!(boardList instanceof HTMLOListElement)) return;
  if (!entries.length) {
    boardList.hidden = true;
    boardList.replaceChildren();
    setStatus(
      boardStatus,
      'No one has joined the Top Norfolk Referrers list yet. When a few families opt in, they’ll show up here.',
    );
    return;
  }
  if (boardStatus) boardStatus.hidden = true;
  boardList.hidden = false;
  boardList.replaceChildren();
  entries.forEach((entry, index) => {
    const item = document.createElement('li');
    const who = document.createElement('span');
    who.className = 'board__who';
    const rank = document.createElement('span');
    rank.className = 'board__rank';
    rank.textContent = String(index + 1);
    who.append(rank);
    const safeLink = entry.link ? sanitiseHttpUrl(entry.link) : '';
    const name = document.createElement(safeLink ? 'a' : 'span');
    name.textContent = entry.name || 'A Norfolk family';
    if (name instanceof HTMLAnchorElement && safeLink) {
      name.href = safeLink;
      name.target = '_blank';
      name.rel = 'noopener noreferrer';
    }
    who.append(name);
    if (entry.town) {
      const town = document.createElement('span');
      town.className = 'board__town';
      town.textContent = entry.town;
      who.append(town);
    }
    const count = document.createElement('span');
    count.className = 'board__count';
    const total = entry.count ?? 0;
    const label = total === 1 ? 'referral' : 'referrals';
    count.textContent = `${total} ${label}`;
    item.append(who, count);
    boardList.append(item);
  });
}

async function copyText(value: string): Promise<void> {
  const status = document.getElementById('copy-status');
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  if (!status) return;
  status.hidden = false;
  status.textContent = 'Copied. Paste it into a message.';
}

function setStatus(element: HTMLElement | null, message: string): void {
  if (!element) return;
  element.hidden = false;
  element.textContent = message;
}

interface StatusBody {
  demo?: boolean;
  error?: string;
  count?: number;
  firstName?: string;
  leaderboardOptIn?: boolean;
  leaderboardDisplayName?: string;
  leaderboardTown?: string;
  leaderboardLink?: string;
}

interface BoardEntry {
  name?: string;
  count?: number;
  town?: string;
  link?: string;
}

interface BoardBody {
  demo?: boolean;
  threshold?: number;
  referrers?: BoardEntry[];
}
