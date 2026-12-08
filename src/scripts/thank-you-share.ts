import { codeFromInput, personalShare } from '../lib/referral';

const params = new URLSearchParams(window.location.search);
const code = codeFromInput(params.get('code') ?? params.get('ref') ?? '');
if (code) personalise(code);

function personalise(referralCode: string): void {
  const share = personalShare(referralCode, 'thank-you');
  const heading = document.getElementById('share-heading');
  if (heading) heading.textContent = 'You’re in. Know another family who’d like this?';

  const intro = document.getElementById('share-intro');
  if (intro) {
    intro.textContent =
      'Little Weekender is a free email of things to do with children aged 0–10 in Norfolk, every Thursday evening. If someone you know would find it useful, send them your personal link.';
  }

  const line = document.getElementById('personal-link-line');
  const link = document.getElementById('personal-link');
  if (line) line.hidden = false;
  if (link instanceof HTMLAnchorElement) {
    link.href = share.url;
    link.textContent = share.url;
  }

  const whatsapp = document.getElementById('share-whatsapp');
  if (whatsapp instanceof HTMLAnchorElement) {
    whatsapp.href = share.whatsapp;
    whatsapp.textContent = 'WhatsApp this to a friend';
  }

  const email = document.getElementById('share-email');
  if (email instanceof HTMLAnchorElement) {
    email.href = share.email;
    email.textContent = 'Email a friend';
  }

  const copy = document.getElementById('share-copy');
  if (copy instanceof HTMLButtonElement) {
    copy.hidden = false;
    copy.addEventListener('click', () => {
      void copyText(share.url, document.getElementById('share-copied'));
    });
  }

  show('personal-rewards');
  show('personal-self');
  const pending = document.getElementById('share-pending');
  if (pending) pending.hidden = true;

  const progress = document.getElementById('refer-progress');
  if (progress instanceof HTMLAnchorElement) {
    progress.href = `/refer/?code=${encodeURIComponent(referralCode)}`;
  }
}

function show(id: string): void {
  const element = document.getElementById(id);
  if (element) element.hidden = false;
}

async function copyText(value: string, status: HTMLElement | null): Promise<void> {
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
